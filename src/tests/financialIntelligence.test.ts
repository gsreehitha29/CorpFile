import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateFinancialIntelligence } from '../services/financialIntelligenceService.ts';
import type {
  FinancialSummaryOutput,
  FinancialSummaryRecord,
} from '../types/financial.types.ts';
import type { DataQualityReport, QualityIssue } from '../types/quality.types.ts';
import { detectFinancialAnomalies } from '../utils/financialAnomalyUtils.ts';
import {
  calculateProfitGrowth,
  calculateProfitMargins,
  calculateRevenueGrowth,
  classifyProfitMargin,
  classifyProfitMovement,
  DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
} from '../utils/financialMetrics.ts';

function makeSummaryRecord(
  fy: string,
  filingId: string,
  revenueLakhs: number | null,
  profitLakhs: number | null,
  overrides: Partial<FinancialSummaryRecord> = {},
): FinancialSummaryRecord {
  return {
    financialYear: fy,
    sourceFilingId: filingId,
    filedDate: '2024-10-30',
    originalFiledDate: '2024-10-30',
    revenueLakhs,
    profitLakhs,
    normalizedUnit: 'lakhs',
    originalFinancialUnit: 'lakhs',
    originalRevenue: revenueLakhs,
    originalProfit: profitLakhs,
    revisionStatus: 'single',
    supersededFilingIds: [],
    validationStatus: 'valid',
    issueIds: [],
    isLossYear: profitLakhs === null ? null : profitLakhs < 0,
    ...overrides,
  };
}

function makeIssue(
  issueId: string,
  category: QualityIssue['category'],
  fy: string | null,
  filingIds: string[],
): QualityIssue {
  return {
    issueId,
    category,
    severity: 'Warning',
    resolutionStatus: 'unresolved',
    affectedFilingIds: filingIds,
    financialYear: fy,
    description: `Synthetic unresolved issue ${issueId}.`,
    originalValue: null,
    handlingMethod: 'Retained as declared.',
    affectsFinancialCalculations: true,
  };
}

function makeMinimalInput(
  records: FinancialSummaryRecord[],
  expectedYears: string[],
  unresolvedIssues: QualityIssue[] = [],
): { financialSummary: FinancialSummaryOutput; qualityReport: DataQualityReport } {
  const presentYears = records.map((r) => r.financialYear);
  const missingYears = expectedYears.filter((y) => !presentYears.includes(y));

  return {
    financialSummary: {
      metadata: {
        company: 'Synthetic Co',
        sourceFile: 'synthetic.json',
        normalizedUnit: 'lakhs',
        totalPrimaryYears: records.length,
        totalMissingYears: missingYears.length,
      },
      coverage: {
        expectedYears,
        presentYears,
        missingYears,
        annualReturnPresentYears: [],
        annualReturnMissingYears: [],
      },
      summary: records,
    },
    qualityReport: {
      metadata: {
        company: 'Synthetic Co',
        sourceFile: 'synthetic.json',
        sourceNote: null,
        pipelineVersion: '1.0.0-m1',
      },
      statistics: {
        totalRawRecords: records.length,
        uniqueFilingIds: records.length,
        duplicateRecordsDetected: 0,
        exactDuplicateGroups: 0,
        conflictingDuplicateGroups: 0,
        revisedFilingGroups: 0,
        ambiguousRevisionGroups: 0,
        selectedPrimaryAccountsCount: records.length,
        missingFinancialYearsCount: missingYears.length,
        invalidDatesCount: 0,
        missingFinancialValuesCount: 0,
        unitInconsistenciesCount: 0,
        chronologyAnomaliesCount: 0,
        validationErrorsCount: 0,
        warningsCount: unresolvedIssues.length,
        informationalCount: 0,
        resolvedIssuesCount: 0,
        unresolvedIssuesCount: unresolvedIssues.length,
        notedIssuesCount: 0,
      },
      duplicates: { exactDuplicates: [], conflictingDuplicateIds: [] },
      revisions: { groups: [], selectedPrimaryAccounts: [] },
      missingFinancialYears: missingYears,
      invalidDates: [],
      missingFinancialValues: [],
      unitInconsistencies: [],
      chronologyAnomalies: [],
      issues: {
        critical: [],
        warnings: unresolvedIssues,
        informational: [],
        all: unresolvedIssues,
      },
      issueBreakdownByStatus: {
        resolved: [],
        unresolved: unresolvedIssues,
        noted: [],
      },
      processingSummary: {
        status: 'completed_with_warnings',
        canonicalRecordsProduced: records.length,
        financialYearsCovered: presentYears,
        missingFinancialYears: missingYears,
        allOriginalRecordsPreserved: true,
        noValuesFabricated: true,
        noDatesSilentlyModified: true,
      },
    },
  };
}

describe('M2 financialIntelligence - Revenue growth', () => {
  const emptyIssues = new Map<string, QualityIssue>();

  it('1. calculates positive revenue growth with filing traceability', () => {
    const records = [
      makeSummaryRecord('2021-22', 'F1', 100, 10),
      makeSummaryRecord('2022-23', 'F2', 150, 20),
    ];
    const [first, second] = calculateRevenueGrowth(records, ['2021-22', '2022-23'], emptyIssues);
    expect(first.calculationStatus).toBe('not_comparable');
    expect(second).toMatchObject({
      previousFinancialYear: '2021-22',
      previousFilingId: 'F1',
      currentFilingId: 'F2',
      absoluteChangeLakhs: 50,
      growthPercentage: 50,
      classification: 'growth',
      calculationStatus: 'calculated',
    });
  });

  it('2. calculates negative revenue growth accurately', () => {
    const records = [
      makeSummaryRecord('2021-22', 'F1', 200, 20),
      makeSummaryRecord('2022-23', 'F2', 150, 10),
    ];
    const result = calculateRevenueGrowth(records, ['2021-22', '2022-23'], emptyIssues);
    expect(result[1].growthPercentage).toBe(-25);
    expect(result[1].classification).toBe('decline');
  });

  it('3. returns null percentage when previous-year revenue is zero', () => {
    const records = [
      makeSummaryRecord('2021-22', 'F1', 0, 0),
      makeSummaryRecord('2022-23', 'F2', 50, 5),
    ];
    const result = calculateRevenueGrowth(records, ['2021-22', '2022-23'], emptyIssues);
    expect(result[1].growthPercentage).toBeNull();
    expect(result[1].classification).toBe('not_comparable');
    expect(result[1].calculationStatus).toBe('not_comparable');
  });

  it('4. returns null when previous-year revenue is missing', () => {
    const records = [
      makeSummaryRecord('2021-22', 'F1', null, 5),
      makeSummaryRecord('2022-23', 'F2', 50, 5),
    ];
    const result = calculateRevenueGrowth(records, ['2021-22', '2022-23'], emptyIssues);
    expect(result[1].growthPercentage).toBeNull();
    expect(result[1].calculationStatus).toBe('not_available');
  });

  it('5. refuses YoY revenue growth across a missing financial-year gap', () => {
    const records = [
      makeSummaryRecord('2019-20', 'F1', 198.3, -22.6),
      makeSummaryRecord('2021-22', 'F2', 412.9, 29.8),
    ];
    const result = calculateRevenueGrowth(
      records,
      ['2019-20', '2020-21', '2021-22'],
      emptyIssues,
    );
    expect(result[1]).toMatchObject({
      financialYear: '2020-21',
      calculationStatus: 'not_available',
      growthPercentage: null,
    });
    expect(result[2]).toMatchObject({
      financialYear: '2021-22',
      previousFinancialYear: '2020-21',
      growthPercentage: null,
      classification: 'not_comparable',
      calculationStatus: 'not_available',
    });
  });

  it('6. detects sudden revenue anomaly across adjacent years', () => {
    const records = [
      makeSummaryRecord('2021-22', 'F1', 500, 50),
      makeSummaryRecord('2022-23', 'F2', 100, 10),
      makeSummaryRecord('2023-24', 'F3', 600, 60),
    ];
    const years = ['2021-22', '2022-23', '2023-24'];
    const rg = calculateRevenueGrowth(records, years, emptyIssues);
    const pg = calculateProfitGrowth(records, years, emptyIssues);
    const pm = calculateProfitMargins(records, years, emptyIssues);
    const anomalies = detectFinancialAnomalies(records, years, rg, pg, pm, emptyIssues);
    expect(anomalies.some((a) => a.anomalyType === 'sudden_revenue_decline')).toBe(true);
    expect(anomalies.some((a) => a.anomalyType === 'unusual_revenue_fluctuation')).toBe(true);
  });
});

describe('M2 financialIntelligence - Profit growth & transitions', () => {
  const emptyIssues = new Map<string, QualityIssue>();

  it('7-13. classifies all profit/loss movements and suppresses misleading percentages', () => {
    expect(classifyProfitMovement(20, 30)).toBe('profit_increased');
    expect(classifyProfitMovement(30, 20)).toBe('profit_decreased');
    expect(classifyProfitMovement(-22.6, 29.8)).toBe('loss_to_profit_recovery');
    expect(classifyProfitMovement(20, -10)).toBe('profit_to_loss_transition');
    expect(classifyProfitMovement(-10, -20)).toBe('loss_increased');
    expect(classifyProfitMovement(-20, -10)).toBe('loss_reduced');
    expect(classifyProfitMovement(10, 10)).toBe('no_change');
    expect(classifyProfitMovement(0, 0)).toBe('no_change');
    expect(classifyProfitMovement(0, 15)).toBe('profit_increased');
    expect(classifyProfitMovement(0, -5)).toBe('loss_increased');
    expect(classifyProfitMovement(-5, 0)).toBe('loss_reduced');

    const records = [
      makeSummaryRecord('2019-20', 'F1', 100, -10),
      makeSummaryRecord('2020-21', 'F2', 110, -20),
      makeSummaryRecord('2021-22', 'F3', 120, -5),
      makeSummaryRecord('2022-23', 'F4', 130, 0),
      makeSummaryRecord('2023-24', 'F5', 140, 20),
      makeSummaryRecord('2024-25', 'F6', 150, 30),
    ];
    const years = records.map((r) => r.financialYear);
    const pg = calculateProfitGrowth(records, years, emptyIssues);

    // Increasing loss (negative prev -> null pct)
    expect(pg[1]).toMatchObject({
      classification: 'loss_increased',
      absoluteChangeLakhs: -10,
      growthPercentage: null,
    });
    // Reducing loss (negative prev -> null pct)
    expect(pg[2]).toMatchObject({
      classification: 'loss_reduced',
      absoluteChangeLakhs: 15,
      growthPercentage: null,
    });
    // Zero current profit
    expect(pg[3]).toMatchObject({
      classification: 'loss_reduced',
      absoluteChangeLakhs: 5,
      growthPercentage: null,
    });
    // Zero previous profit -> null pct
    expect(pg[4]).toMatchObject({
      classification: 'profit_increased',
      absoluteChangeLakhs: 20,
      growthPercentage: null,
    });
    // Positive previous profit -> valid pct
    expect(pg[5]).toMatchObject({
      classification: 'profit_increased',
      absoluteChangeLakhs: 10,
      growthPercentage: 50,
    });
  });
});

describe('M2 financialIntelligence - Net profit margin', () => {
  const emptyIssues = new Map<string, QualityIssue>();

  it('14-18. computes positive/negative margins, handles zero/missing revenue, and checks boundaries', () => {
    expect(classifyProfitMargin(-0.01)).toBe('negative_margin');
    expect(classifyProfitMargin(0)).toBe('low_margin');
    expect(classifyProfitMargin(4.99)).toBe('low_margin');
    expect(classifyProfitMargin(5)).toBe('moderate_margin');
    expect(classifyProfitMargin(14.99)).toBe('moderate_margin');
    expect(classifyProfitMargin(15)).toBe('high_margin');
    expect(classifyProfitMargin(null)).toBe('not_available');

    const records = [
      makeSummaryRecord('2020-21', 'F1', 100, 12),
      makeSummaryRecord('2021-22', 'F2', 200, -10),
      makeSummaryRecord('2022-23', 'F3', 0, 5),
      makeSummaryRecord('2023-24', 'F4', null, 5),
    ];
    const pm = calculateProfitMargins(
      records,
      records.map((r) => r.financialYear),
      emptyIssues,
      DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
    );
    expect(pm[0]).toMatchObject({
      netProfitMarginPercent: 12,
      classification: 'moderate_margin',
      calculationStatus: 'calculated',
    });
    expect(pm[1]).toMatchObject({
      netProfitMarginPercent: -5,
      classification: 'negative_margin',
      calculationStatus: 'calculated',
    });
    expect(pm[2]).toMatchObject({
      netProfitMarginPercent: null,
      classification: 'not_available',
      calculationStatus: 'not_comparable',
    });
    expect(pm[3]).toMatchObject({
      netProfitMarginPercent: null,
      classification: 'not_available',
      calculationStatus: 'not_available',
    });
  });
});

describe('M2 financialIntelligence - Trends', () => {
  it('19. identifies strong increasing revenue trend', () => {
    const input = makeMinimalInput(
      [
        makeSummaryRecord('2021-22', 'F1', 100, 10),
        makeSummaryRecord('2022-23', 'F2', 140, 15),
        makeSummaryRecord('2023-24', 'F3', 200, 25),
      ],
      ['2021-22', '2022-23', '2023-24'],
    );
    const out = generateFinancialIntelligence(input);
    expect(out.financialTrends.overallClassification).toBe('strong_growth');
    expect(out.financialTrends.revenueTrend.direction).toBe('increasing');
    expect(out.financialTrends.revenueTrend.consecutiveGrowthStreaks).toEqual([
      ['2022-23', '2023-24'],
    ]);
  });

  it('20. identifies declining revenue trend', () => {
    const input = makeMinimalInput(
      [
        makeSummaryRecord('2021-22', 'F1', 200, 20),
        makeSummaryRecord('2022-23', 'F2', 150, 12),
        makeSummaryRecord('2023-24', 'F3', 100, 5),
      ],
      ['2021-22', '2022-23', '2023-24'],
    );
    const out = generateFinancialIntelligence(input);
    expect(out.financialTrends.overallClassification).toBe('declining');
    expect(out.financialTrends.revenueTrend.direction).toBe('declining');
  });

  it('21. identifies volatile trend on oscillating performance', () => {
    const input = makeMinimalInput(
      [
        makeSummaryRecord('2020-21', 'F1', 100, 10),
        makeSummaryRecord('2021-22', 'F2', 200, 25),
        makeSummaryRecord('2022-23', 'F3', 80, -5),
        makeSummaryRecord('2023-24', 'F4', 220, 30),
      ],
      ['2020-21', '2021-22', '2022-23', '2023-24'],
    );
    const out = generateFinancialIntelligence(input);
    expect(out.financialTrends.overallClassification).toBe('volatile');
  });

  it('22. breaks consecutive loss/growth streaks across missing years', () => {
    const input = makeMinimalInput(
      [
        makeSummaryRecord('2019-20', 'F1', 100, -10),
        makeSummaryRecord('2021-22', 'F2', 120, -8),
      ],
      ['2019-20', '2020-21', '2021-22'],
    );
    const out = generateFinancialIntelligence(input);
    expect(out.financialTrends.profitTrend.consecutiveLossStreaks).toEqual([]);
    expect(out.financialTrends.missingYearsBreakingSequences).toEqual(['2020-21']);
  });

  it('23. returns insufficient_data with fewer than 2 available years', () => {
    const input = makeMinimalInput(
      [makeSummaryRecord('2023-24', 'F1', 100, 10)],
      ['2023-24'],
    );
    const out = generateFinancialIntelligence(input);
    expect(out.financialTrends.overallClassification).toBe('insufficient_data');
  });
});

describe('M2 financialIntelligence - Anomalies & propagation', () => {
  it('24-28. detects sharp revenue/profit anomalies and propagates unresolved M1 unit issues with traceability', () => {
    const cfUnit = makeIssue('CF-999', 'unit_anomaly', '2023-24', ['X2']);
    const input = makeMinimalInput(
      [
        makeSummaryRecord('2022-23', 'X1', 600, 50),
        makeSummaryRecord('2023-24', 'X2', 8, 1, { issueIds: ['CF-999'] }),
        makeSummaryRecord('2024-25', 'X3', 900, 80),
      ],
      ['2022-23', '2023-24', '2024-25'],
      [cfUnit],
    );
    const out = generateFinancialIntelligence(input);

    expect(out.financialAnomalies.some((a) => a.anomalyType === 'scale_consistency_anomaly' && a.relatedM1IssueId === 'CF-999')).toBe(true);
    expect(out.financialAnomalies.some((a) => a.anomalyType === 'sudden_revenue_decline' && a.affectedFilingIds.includes('X2'))).toBe(true);
    expect(out.financialAnomalies.some((a) => a.anomalyType === 'sudden_revenue_increase' && a.financialYear === '2024-25')).toBe(true);
    expect(out.financialAnomalies.some((a) => a.anomalyType === 'sharp_profit_deterioration' && a.affectedFilingIds.includes('X2'))).toBe(true);
  });
});

describe('M2 financialIntelligence - Integration with actual M1 outputs', () => {
  it('29-34. processes actual Tarangini M1 outputs deterministically with full integrity', async () => {
    const summaryPath = path.resolve(process.cwd(), 'src/data/processed/financial-summary.json');
    const reportPath = path.resolve(process.cwd(), 'reports/data-quality-report.json');
    const [summaryRaw, reportRaw] = await Promise.all([
      readFile(summaryPath, 'utf-8'),
      readFile(reportPath, 'utf-8'),
    ]);

    const financialSummary = JSON.parse(summaryRaw) as FinancialSummaryOutput;
    const qualityReport = JSON.parse(reportRaw) as DataQualityReport;

    const run1 = generateFinancialIntelligence({ financialSummary, qualityReport });
    const run2 = generateFinancialIntelligence({ financialSummary, qualityReport });

    // 33. Deterministic output
    expect(run1).toEqual(run2);

    // 29. Uses all 8 primary M1 years
    expect(run1.metadata.company).toBe('Tarangini Packaging Private Limited');
    expect(run1.metadata.unit).toBe('lakhs');
    expect(run1.financialMetrics).toHaveLength(9); // 8 present + 1 missing (2020-21)

    // 30. Superseded filing S1166 is excluded from all calculations
    const allMetricFilingIds = new Set(
      run1.financialMetrics.map((m) => m.sourceFilingId).filter(Boolean),
    );
    expect(allMetricFilingIds.has('S1171')).toBe(true);
    expect(allMetricFilingIds.has('S1166')).toBe(false);

    // 31. Missing FY 2020-21 handled cleanly without zero/interpolation
    const fy2021 = run1.financialMetrics.find((m) => m.financialYear === '2020-21');
    expect(fy2021).toMatchObject({
      isMissingPeriod: true,
      revenueLakhs: null,
      profitLakhs: null,
      calculationStatus: 'not_available',
    });
    const rev2122 = run1.revenueGrowth.find((r) => r.financialYear === '2021-22');
    expect(rev2122).toMatchObject({
      previousFinancialYear: '2020-21',
      growthPercentage: null,
      classification: 'not_comparable',
      calculationStatus: 'not_available',
    });

    // 32. S1239 retains declared values (8.91 / 0.77) and propagates CF-011
    const s1239Metric = run1.financialMetrics.find((m) => m.financialYear === '2023-24');
    expect(s1239Metric).toMatchObject({
      sourceFilingId: 'S1239',
      revenueLakhs: 8.91,
      profitLakhs: 0.77,
      calculationStatus: 'affected_by_data_quality_issue',
    });
    expect(s1239Metric?.relatedIssueIds).toContain('CF-011');

    const s1239Growth = run1.revenueGrowth.find((r) => r.financialYear === '2023-24');
    expect(s1239Growth?.relatedIssueIds).toContain('CF-011');
    expect(s1239Growth?.growthPercentage).toBeCloseTo(((8.91 - 638) / 638) * 100, 4);

    // 34. Source filing ID integrity across every metric and anomaly
    const validIds = new Set(financialSummary.summary.map((s) => s.sourceFilingId));
    for (const metric of run1.financialMetrics) {
      if (metric.sourceFilingId !== null) {
        expect(validIds.has(metric.sourceFilingId)).toBe(true);
      }
    }
    for (const anomaly of run1.financialAnomalies) {
      for (const fid of anomaly.affectedFilingIds) {
        expect(validIds.has(fid)).toBe(true);
      }
    }
  });
});
