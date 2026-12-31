import { describe, expect, it } from 'vitest';
import { generateFinancialIntelligence } from '../services/financialIntelligenceService.ts';
import { generateFinancialRiskAssessment } from '../services/financialRiskService.ts';
import type {
  FinancialSummaryOutput,
  FinancialSummaryRecord,
} from '../types/financial.types.ts';
import type { FinancialRiskInput } from '../types/financialRisk.types.ts';
import type { DataQualityReport, QualityIssue } from '../types/quality.types.ts';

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
  affectsFinancialCalculations = true,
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
    handlingMethod: 'Retained verbatim.',
    affectsFinancialCalculations,
  };
}

function makeRiskInput(
  records: FinancialSummaryRecord[],
  expectedYears: string[],
  unresolvedIssues: QualityIssue[] = [],
): FinancialRiskInput {
  const presentYears = records.map((r) => r.financialYear);
  const missingYears = expectedYears.filter((y) => !presentYears.includes(y));

  const financialSummary: FinancialSummaryOutput = {
    metadata: {
      company: 'Synthetic Risk Co',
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
  };

  const qualityReport: DataQualityReport = {
    metadata: {
      company: 'Synthetic Risk Co',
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
  };

  const financialIntelligence = generateFinancialIntelligence({
    financialSummary,
    qualityReport,
  });

  return { financialSummary, qualityReport, financialIntelligence };
}

describe('M3 financialRiskService - Unit tests', () => {
  it('1. persistent consecutive losses elevate profitability risk to critical/high', () => {
    const input = makeRiskInput(
      [
        makeSummaryRecord('2020-21', 'F1', 100, -10),
        makeSummaryRecord('2021-22', 'F2', 90, -15),
        makeSummaryRecord('2022-23', 'F3', 80, -20),
      ],
      ['2020-21', '2021-22', '2022-23'],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(['high', 'critical']).toContain(out.riskAssessments.profitability.riskLevel);
    expect(
      out.deteriorationEvents.some((e) => e.eventType === 'consecutive_loss'),
    ).toBe(true);
  });

  it('2. consistent positive profitability is classified low risk with no loss indicators', () => {
    const input = makeRiskInput(
      [
        makeSummaryRecord('2021-22', 'F1', 100, 12),
        makeSummaryRecord('2022-23', 'F2', 130, 18),
        makeSummaryRecord('2023-24', 'F3', 165, 25),
      ],
      ['2021-22', '2022-23', '2023-24'],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(out.riskAssessments.profitability.riskLevel).toBe('low');
    expect(out.riskAssessments.revenue_stability.riskLevel).toBe('stable');
    expect(out.riskAssessments.financial_distress.riskLevel).toBe('low');
    expect(out.overallRiskAssessment.overallRiskClassification).toBe('low');
    expect(out.riskIndicators).toHaveLength(0);
  });

  it('3 & 4. missing FY does not become zero and does not create cross-gap deterioration events', () => {
    const missingIssue = makeIssue('CF-009', 'missing_financial_year', '2020-21', []);
    const input = makeRiskInput(
      [
        makeSummaryRecord('2019-20', 'F1', 300, 40),
        makeSummaryRecord('2021-22', 'F2', 100, -10),
      ],
      ['2019-20', '2020-21', '2021-22'],
      [missingIssue],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(
      out.deteriorationEvents.some(
        (e) => e.financialYear === '2021-22' && e.eventType === 'revenue_decline',
      ),
    ).toBe(false);
    expect(
      out.deteriorationEvents.some(
        (e) => e.financialYear === '2021-22' && e.eventType === 'profit_to_loss_transition',
      ),
    ).toBe(false);
    expect(
      out.limitations.some(
        (l) => l.category === 'missing_financial_year' && l.affectedFinancialYears.includes('2020-21'),
      ),
    ).toBe(true);
  });

  it('5 & 6. unresolved unit anomaly propagates warnings without automatically declaring business failure', () => {
    const unitIssue = makeIssue('CF-011', 'unit_anomaly', '2023-24', ['X2']);
    const input = makeRiskInput(
      [
        makeSummaryRecord('2021-22', 'X0', 400, 30),
        makeSummaryRecord('2022-23', 'X1', 600, 50),
        makeSummaryRecord('2023-24', 'X2', 8.91, 0.77, { issueIds: ['CF-011'] }),
        makeSummaryRecord('2024-25', 'X3', 1100, 100),
      ],
      ['2021-22', '2022-23', '2023-24', '2024-25'],
      [unitIssue],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });

    // Propagated into reliability, revenue stability, profitability, deterioration
    expect(out.riskAssessments.data_reliability.m1IssueReferences).toContain('CF-011');
    expect(out.riskAssessments.revenue_stability.m1IssueReferences).toContain('CF-011');
    expect(out.riskAssessments.profitability.m1IssueReferences).toContain('CF-011');
    // Must NOT declare critical financial distress or weak business failure solely from CF-011
    expect(out.riskAssessments.financial_distress.riskLevel).toBe('low');
    expect(out.overallRiskAssessment.overallRiskClassification).not.toBe('critical');
    expect(out.companyFinancialHealth.financialHealthClassification).not.toBe('weak');
  });

  it('9 & 10. revenue volatility separates reliable comparisons from unreliable ones', () => {
    const unitIssue = makeIssue('CF-011', 'unit_anomaly', '2023-24', ['X3']);
    const input = makeRiskInput(
      [
        makeSummaryRecord('2021-22', 'X1', 200, 20),
        makeSummaryRecord('2022-23', 'X2', 260, 28),
        makeSummaryRecord('2023-24', 'X3', 3, 0.3, { issueIds: ['CF-011'] }),
        makeSummaryRecord('2024-25', 'X4', 400, 42),
      ],
      ['2021-22', '2022-23', '2023-24', '2024-25'],
      [unitIssue],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    // Only reliable YoY comparison is 2022-23 (+30%), so not classified highly_volatile
    expect(out.riskAssessments.revenue_stability.riskLevel).toBe('stable');
    expect(
      out.riskAssessments.revenue_stability.supportingEvidence.some((e) =>
        e.includes('Unreliable comparisons flagged separately'),
      ),
    ).toBe(true);
  });

  it('FIX 1: counts direction reversal across adjacent comparisons but NOT across a missing-year gap', () => {
    // Case A: Adjacent comparisons (+20% -> -10% -> +20%) = 2 reversals -> highly_volatile
    const adjacentInput = makeRiskInput(
      [
        makeSummaryRecord('2019-20', 'A1', 100, 10),
        makeSummaryRecord('2020-21', 'A2', 120, 12),
        makeSummaryRecord('2021-22', 'A3', 108, 11),
        makeSummaryRecord('2022-23', 'A4', 130, 13),
      ],
      ['2019-20', '2020-21', '2021-22', '2022-23'],
    );
    const adjacentOut = generateFinancialRiskAssessment(adjacentInput, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(adjacentOut.riskAssessments.revenue_stability.riskLevel).toBe('highly_volatile');
    expect(
      adjacentOut.riskAssessments.revenue_stability.supportingEvidence.some((e) =>
        e.includes('Reliable direction reversals: 2'),
      ),
    ).toBe(true);

    // Case B: Missing-year gap separates -10% and +50% -> only 1 adjacent reversal -> moderately_volatile
    const gappedInput = makeRiskInput(
      [
        makeSummaryRecord('2016-17', 'G1', 100, 10),
        makeSummaryRecord('2017-18', 'G2', 150, 15),
        makeSummaryRecord('2018-19', 'G3', 200, 20),
        makeSummaryRecord('2019-20', 'G4', 180, 18),
        makeSummaryRecord('2021-22', 'G5', 300, 30),
        makeSummaryRecord('2022-23', 'G6', 450, 45),
      ],
      ['2016-17', '2017-18', '2018-19', '2019-20', '2020-21', '2021-22', '2022-23'],
    );
    const gappedOut = generateFinancialRiskAssessment(gappedInput, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(gappedOut.riskAssessments.revenue_stability.riskLevel).toBe('moderately_volatile');
    expect(
      gappedOut.riskAssessments.revenue_stability.supportingEvidence.some((e) =>
        e.includes('Reliable direction reversals: 1'),
      ),
    ).toBe(true);
  });

  it('FIX 1: treats movements within ±5% as neutral without counting false reversals', () => {
    const neutralInput = makeRiskInput(
      [
        makeSummaryRecord('2020-21', 'N1', 100, 10),
        makeSummaryRecord('2021-22', 'N2', 104, 11), // +4% (neutral)
        makeSummaryRecord('2022-23', 'N3', 101, 10.5), // -2.88% (neutral)
        makeSummaryRecord('2023-24', 'N4', 115, 12), // +13.86% (growth)
      ],
      ['2020-21', '2021-22', '2022-23', '2023-24'],
    );
    const out = generateFinancialRiskAssessment(neutralInput, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(
      out.riskAssessments.revenue_stability.supportingEvidence.some((e) =>
        e.includes('Reliable direction reversals: 0'),
      ),
    ).toBe(true);
  });

  it('FIX 2: documents diagnostic overlap metadata separately from category-level composite score', () => {
    const unitIssue = makeIssue('CF-011', 'unit_anomaly', '2023-24', ['X2']);
    const input = makeRiskInput(
      [
        makeSummaryRecord('2021-22', 'X0', 400, 40),
        makeSummaryRecord('2022-23', 'X1', 500, 50),
        makeSummaryRecord('2023-24', 'X2', 8, 0.8, { issueIds: ['CF-011'] }),
        makeSummaryRecord('2024-25', 'X3', 900, 90),
      ],
      ['2021-22', '2022-23', '2023-24', '2024-25'],
      [unitIssue],
    );
    const out = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(out.overallRiskAssessment.overlappingIndicatorsExcluded).toBeGreaterThan(0);
    expect(out.overallRiskAssessment.explanation).toMatch(/diagnostic|informational only/i);
    expect(out.overallRiskAssessment.explanation).toMatch(/do not directly modify/i);
    const sumContributions = out.overallRiskAssessment.contributingCategories.reduce(
      (sum, c) => sum + (c.weightedContribution ?? 0),
      0,
    );
    expect(out.overallRiskAssessment.compositeScore).toBeCloseTo(sumContributions, 6);
  });

  it('13 & 17. handles empty or single-year incomplete inputs cleanly without crashing', () => {
    const emptyInput = makeRiskInput([], []);
    const emptyOut = generateFinancialRiskAssessment(emptyInput, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(emptyOut.overallRiskAssessment.overallRiskClassification).toBe('insufficient_data');
    expect(emptyOut.companyFinancialHealth.financialHealthClassification).toBe('insufficient_data');

    const singleYearInput = makeRiskInput(
      [makeSummaryRecord('2024-25', 'S1', 100, 10)],
      ['2024-25'],
    );
    const singleOut = generateFinancialRiskAssessment(singleYearInput, {
      generatedAt: '2026-12-31T00:00:00.000Z',
    });
    expect(singleOut.riskAssessments.revenue_stability.riskLevel).toBe('insufficient_data');
    expect(singleOut.riskAssessments.performance_deterioration.riskLevel).toBe('insufficient_data');
  });
});
