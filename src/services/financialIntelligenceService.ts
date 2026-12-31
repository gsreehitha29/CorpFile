import type {
  DataLimitation,
  FinancialAnomaly,
  FinancialIntelligenceConfig,
  FinancialIntelligenceInput,
  FinancialIntelligenceOutput,
  FinancialIntelligenceSummary,
  FinancialMetricEntry,
  FinancialTrendAnalysis,
  LossRecoveryEvent,
  ProfitGrowthRecord,
  ProfitMarginRecord,
  RevenueGrowthRecord,
} from '../types/financialIntelligence.types.ts';
import type { QualityIssue } from '../types/quality.types.ts';
import { detectFinancialAnomalies } from '../utils/financialAnomalyUtils.ts';
import {
  areConsecutiveFinancialYears,
  buildFinancialMetrics,
  calculateProfitGrowth,
  calculateProfitMargins,
  calculateRevenueGrowth,
  resolveConfig,
} from '../utils/financialMetrics.ts';
import {
  analyzeFinancialTrends,
  detectLossRecoveryEvents,
} from '../utils/financialTrendUtils.ts';

export const ANALYSIS_VERSION = '1.0.0-m2';

export interface GenerateFinancialIntelligenceOptions {
  configOverrides?: Parameters<typeof resolveConfig>[0];
  financialSummaryPath?: string;
  qualityReportPath?: string;
}

function buildDataLimitations(
  input: FinancialIntelligenceInput,
  config: FinancialIntelligenceConfig,
  unresolvedFinancialIssues: readonly QualityIssue[],
): DataLimitation[] {
  const limitations: DataLimitation[] = [];
  let counter = 1;
  const nextId = () => `DL-${String(counter++).padStart(3, '0')}`;

  const { coverage, summary } = input.financialSummary;

  if (coverage.missingYears.length > 0) {
    limitations.push({
      limitationId: nextId(),
      type: 'missing_financial_year',
      affectedYears: [...coverage.missingYears],
      affectedFilingIds: [],
      relatedM1IssueId:
        unresolvedFinancialIssues.find((i) => i.category === 'missing_financial_year')
          ?.issueId ?? null,
      description: `Missing Accounts reporting period(s): ${coverage.missingYears.join(', ')}. Consecutive YoY growth and trend sequences are broken across missing years; no values were fabricated or treated as zero.`,
    });
  }

  for (const issue of unresolvedFinancialIssues) {
    if (issue.category === 'missing_financial_year') {
      continue;
    }
    limitations.push({
      limitationId: nextId(),
      type: 'unresolved_m1_issue',
      affectedYears: issue.financialYear ? [issue.financialYear] : [],
      affectedFilingIds: [...issue.affectedFilingIds],
      relatedM1IssueId: issue.issueId,
      description: `Unresolved M1 issue ${issue.issueId} (${issue.category}): ${issue.description}`,
    });
  }

  for (const rec of summary) {
    if (rec.supersededFilingIds.length > 0) {
      limitations.push({
        limitationId: nextId(),
        type: 'revised_filing_note',
        affectedYears: [rec.financialYear],
        affectedFilingIds: [rec.sourceFilingId ?? '', ...rec.supersededFilingIds].filter(
          Boolean,
        ),
        relatedM1IssueId: null,
        description: `FY ${rec.financialYear} uses revised primary filing ${rec.sourceFilingId}; superseded filing(s) (${rec.supersededFilingIds.join(', ')}) are excluded from all M2 calculations to prevent double-counting.`,
      });
    }
  }

  // Note non-consecutive loss-to-profit transitions across missing reporting periods
  const sortedSummary = [...summary].sort((a, b) =>
    a.financialYear.localeCompare(b.financialYear),
  );
  for (let i = 1; i < sortedSummary.length; i += 1) {
    const prev = sortedSummary[i - 1];
    const curr = sortedSummary[i];
    if (
      !areConsecutiveFinancialYears(prev.financialYear, curr.financialYear) &&
      prev.profitLakhs !== null &&
      curr.profitLakhs !== null &&
      prev.profitLakhs < 0 &&
      curr.profitLakhs > 0
    ) {
      limitations.push({
        limitationId: nextId(),
        type: 'non_consecutive_gap_note',
        affectedYears: [prev.financialYear, curr.financialYear],
        affectedFilingIds: [prev.sourceFilingId, curr.sourceFilingId].filter(
          (id): id is string => id !== null,
        ),
        relatedM1IssueId: null,
        description: `FY ${prev.financialYear} recorded a net loss (${prev.profitLakhs} lakhs) and FY ${curr.financialYear} recorded a net profit (${curr.profitLakhs} lakhs), separated by missing reporting year(s). Because intervening performance is unknown, this is not recorded as a consecutive YoY loss-to-profit recovery.`,
      });
    }
  }

  limitations.push({
    limitationId: nextId(),
    type: 'analytical_threshold_default',
    affectedYears: [],
    affectedFilingIds: [],
    relatedM1IssueId: null,
    description: `Net profit margin bands (negative < 0%, low 0%–<${config.marginThresholds.lowUpperExclusive}%, moderate ${config.marginThresholds.lowUpperExclusive}%–<${config.marginThresholds.moderateUpperExclusive}%, high >= ${config.marginThresholds.moderateUpperExclusive}%) and anomaly thresholds are configurable analytical defaults, not statutory or universal standards.`,
  });

  return limitations;
}

function buildSummary(
  company: string,
  metrics: readonly FinancialMetricEntry[],
  revenueGrowth: readonly RevenueGrowthRecord[],
  profitGrowth: readonly ProfitGrowthRecord[],
  margins: readonly ProfitMarginRecord[],
  trends: FinancialTrendAnalysis,
  lossRecoveryEvents: readonly LossRecoveryEvent[],
  anomalies: readonly FinancialAnomaly[],
  missingYears: readonly string[],
  unresolvedFinancialIssues: readonly QualityIssue[],
): FinancialIntelligenceSummary {
  const revenueObservations: string[] = [];
  const profitObservations: string[] = [];
  const marginObservations: string[] = [];
  const keyObservations: string[] = [];
  const riskIndicators: string[] = [];
  const dataReliabilityNotes: string[] = [];

  // Revenue observations
  revenueObservations.push(
    `Overall available-period revenue direction is ${trends.revenueTrend.overallAvailablePeriodDirection}; consecutive YoY direction is ${trends.revenueTrend.direction}.`,
  );
  const growthYears = revenueGrowth
    .filter((r) => r.classification === 'growth')
    .map((r) => `${r.financialYear} (+${r.growthPercentage!.toFixed(2)}%)`);
  const declineYears = revenueGrowth
    .filter((r) => r.classification === 'decline')
    .map((r) => `${r.financialYear} (${r.growthPercentage!.toFixed(2)}%)`);
  if (growthYears.length > 0) {
    revenueObservations.push(`Revenue growth periods: ${growthYears.join(', ')}.`);
  }
  if (declineYears.length > 0) {
    revenueObservations.push(`Revenue decline periods: ${declineYears.join(', ')}.`);
  }
  const comparableRev = revenueGrowth.filter((r) => r.growthPercentage !== null);
  if (comparableRev.length > 0) {
    const largestInc = comparableRev.reduce((best, r) =>
      r.growthPercentage! > best.growthPercentage! ? r : best,
    );
    const largestDec = comparableRev.reduce((best, r) =>
      r.growthPercentage! < best.growthPercentage! ? r : best,
    );
    if (largestInc.growthPercentage! > 0) {
      revenueObservations.push(
        `Largest calculated YoY revenue increase: FY ${largestInc.financialYear} (+${largestInc.growthPercentage!.toFixed(2)}%, ${largestInc.previousRevenueLakhs} -> ${largestInc.currentRevenueLakhs} lakhs)${largestInc.relatedIssueIds.length > 0 ? ' [affected by unresolved data-quality warning]' : ''}.`,
      );
    }
    if (largestDec.growthPercentage! < 0) {
      revenueObservations.push(
        `Largest calculated YoY revenue decline: FY ${largestDec.financialYear} (${largestDec.growthPercentage!.toFixed(2)}%, ${largestDec.previousRevenueLakhs} -> ${largestDec.currentRevenueLakhs} lakhs)${largestDec.relatedIssueIds.length > 0 ? ' [affected by unresolved data-quality warning]' : ''}.`,
      );
    }
  }
  if (trends.revenueTrend.highestRevenueYear) {
    const hi = trends.revenueTrend.highestRevenueYear;
    revenueObservations.push(
      `Highest reported revenue year: FY ${hi.financialYear} (${hi.value} INR lakhs, filing ${hi.sourceFilingId}).`,
    );
  }
  if (trends.revenueTrend.lowestRevenueYear) {
    const lo = trends.revenueTrend.lowestRevenueYear;
    revenueObservations.push(
      `Lowest reported revenue year: FY ${lo.financialYear} (${lo.value} INR lakhs, filing ${lo.sourceFilingId})${lo.hasReliabilityWarning ? ' [carries unresolved quality warning]' : ''}.`,
    );
  }

  // Profit observations
  const profitableYears = metrics
    .filter((m) => !m.isMissingPeriod && m.profitLakhs !== null && m.profitLakhs > 0)
    .map((m) => m.financialYear);
  const lossYears = metrics
    .filter((m) => !m.isMissingPeriod && m.profitLakhs !== null && m.profitLakhs < 0)
    .map((m) => m.financialYear);
  profitObservations.push(
    `Profitable years (${profitableYears.length}): ${profitableYears.join(', ') || 'None'}. Loss-making years (${lossYears.length}): ${lossYears.join(', ') || 'None'}.`,
  );
  const recoveryYears = profitGrowth
    .filter((p) => p.classification === 'loss_to_profit_recovery')
    .map((p) => p.financialYear);
  if (recoveryYears.length > 0) {
    profitObservations.push(
      `Consecutive-year loss-to-profit recovery observed in: ${recoveryYears.join(', ')}.`,
    );
  }
  const deteriorationYears = profitGrowth
    .filter(
      (p) =>
        p.classification === 'profit_to_loss_transition' ||
        p.classification === 'loss_increased' ||
        p.classification === 'profit_decreased',
    )
    .map((p) => `${p.financialYear} (${p.classification})`);
  if (deteriorationYears.length > 0) {
    profitObservations.push(
      `Profit deterioration periods: ${deteriorationYears.join(', ')}.`,
    );
  }
  profitObservations.push(
    lossYears.length === 0
      ? 'Profitability was positive across all available reporting years.'
      : `Profitability was inconsistent across available periods, with ${lossYears.length} valid net-loss year(s).`,
  );

  // Margin observations
  if (trends.marginTrend.highestMarginYear) {
    const hm = trends.marginTrend.highestMarginYear;
    marginObservations.push(
      `Highest net profit margin: FY ${hm.financialYear} (${hm.value.toFixed(2)}%, filing ${hm.sourceFilingId}).`,
    );
  }
  if (trends.marginTrend.lowestMarginYear) {
    const lm = trends.marginTrend.lowestMarginYear;
    marginObservations.push(
      `Lowest net profit margin: FY ${lm.financialYear} (${lm.value.toFixed(2)}%, filing ${lm.sourceFilingId}).`,
    );
  }
  marginObservations.push(
    `Overall consecutive net profit margin direction: ${trends.marginTrend.direction}. Negative margin years: ${trends.marginTrend.negativeMarginYears.join(', ') || 'None'}.`,
  );
  const classifiedMargins = margins
    .filter((m) => m.classification !== 'not_available')
    .map((m) => `${m.financialYear}: ${m.classification}`);
  if (classifiedMargins.length > 0) {
    marginObservations.push(`Margin classifications: ${classifiedMargins.join('; ')}.`);
  }

  // Key observations
  keyObservations.push(
    `${company} overall financial trend classification: ${trends.overallClassification}. ${trends.classificationBasis}`,
  );
  if (lossRecoveryEvents.length > 0) {
    keyObservations.push(
      `Detected ${lossRecoveryEvents.length} loss/recovery event(s) across the available reporting timeline.`,
    );
  }
  keyObservations.push(
    `Detected ${anomalies.length} financial anomaly entry/entries (${anomalies.filter((a) => a.category === 'potential_data_quality_issue').length} linked to potential data-quality issues, ${anomalies.filter((a) => a.category === 'mathematical_anomaly').length} mathematical anomalies).`,
  );

  // Risk indicators (strictly analytical, no credit/fraud/investment claims)
  for (const a of anomalies.filter((x) => x.severity === 'high' || x.severity === 'critical')) {
    riskIndicators.push(
      `[${a.severity.toUpperCase()}] ${a.anomalyId} (${a.financialYear}): ${a.anomalyType} — ${a.category}.`,
    );
  }
  if (lossYears.length > 0) {
    riskIndicators.push(
      `Historical net loss year(s) present: ${lossYears.join(', ')}.`,
    );
  }

  // Data reliability notes
  if (missingYears.length > 0) {
    dataReliabilityNotes.push(
      `Missing financial year(s): ${missingYears.join(', ')}. YoY metrics across gaps are marked not_available and never treated as zero.`,
    );
  }
  for (const issue of unresolvedFinancialIssues) {
    dataReliabilityNotes.push(
      `Unresolved M1 issue ${issue.issueId} (${issue.category}) propagates reliability warnings to affected M2 metrics.`,
    );
  }
  if (anomalies.length > 0) {
    dataReliabilityNotes.push(
      'Anomalies represent mathematical outliers or potential data-quality issues requiring source verification; they do not prove fraud, credit risk, or financial misrepresentation.',
    );
  }

  return {
    overallFinancialDirection: trends.overallClassification,
    revenueObservations,
    profitObservations,
    marginObservations,
    keyObservations,
    riskIndicators,
    dataReliabilityNotes,
  };
}

/**
 * Pure, deterministic M2 Financial Intelligence Engine.
 * Consumes M1 `FinancialSummaryOutput` and `DataQualityReport` without modifying them.
 */
export function generateFinancialIntelligence(
  input: FinancialIntelligenceInput,
  options: GenerateFinancialIntelligenceOptions = {},
): FinancialIntelligenceOutput {
  const config = resolveConfig(options.configOverrides);
  const { financialSummary, qualityReport } = input;
  const records = [...financialSummary.summary].sort((a, b) =>
    a.financialYear.localeCompare(b.financialYear),
  );
  const expectedYears = financialSummary.coverage.expectedYears;
  const missingYears = financialSummary.coverage.missingYears;

  const unresolvedIssueById = new Map<string, QualityIssue>();
  for (const issue of qualityReport.issueBreakdownByStatus.unresolved) {
    unresolvedIssueById.set(issue.issueId, issue);
  }
  const unresolvedFinancialIssues = qualityReport.issueBreakdownByStatus.unresolved.filter(
    (issue) => issue.affectsFinancialCalculations,
  );

  const profitMargins = calculateProfitMargins(
    records,
    expectedYears,
    unresolvedIssueById,
    config,
  );
  const financialMetrics = buildFinancialMetrics(
    records,
    expectedYears,
    profitMargins,
    unresolvedIssueById,
  );
  const revenueGrowth = calculateRevenueGrowth(
    records,
    expectedYears,
    unresolvedIssueById,
  );
  const profitGrowth = calculateProfitGrowth(
    records,
    expectedYears,
    unresolvedIssueById,
  );
  const lossRecoveryEvents = detectLossRecoveryEvents(
    records,
    expectedYears,
    profitGrowth,
    unresolvedIssueById,
  );
  const financialTrends = analyzeFinancialTrends(
    financialMetrics,
    revenueGrowth,
    profitGrowth,
    profitMargins,
    missingYears,
    lossRecoveryEvents,
    config,
  );
  const financialAnomalies = detectFinancialAnomalies(
    records,
    expectedYears,
    revenueGrowth,
    profitGrowth,
    profitMargins,
    unresolvedIssueById,
    config,
  );
  const dataLimitations = buildDataLimitations(
    input,
    config,
    unresolvedFinancialIssues,
  );
  const summary = buildSummary(
    financialSummary.metadata.company,
    financialMetrics,
    revenueGrowth,
    profitGrowth,
    profitMargins,
    financialTrends,
    lossRecoveryEvents,
    financialAnomalies,
    missingYears,
    unresolvedFinancialIssues,
  );

  return {
    metadata: {
      company: financialSummary.metadata.company,
      analysisVersion: ANALYSIS_VERSION,
      sourceFiles: {
        financialSummary:
          options.financialSummaryPath ?? 'src/data/processed/financial-summary.json',
        qualityReport:
          options.qualityReportPath ?? 'reports/data-quality-report.json',
      },
      currency: 'INR',
      unit: 'lakhs',
      coverage: {
        expectedYears: [...financialSummary.coverage.expectedYears],
        presentYears: [...financialSummary.coverage.presentYears],
        missingYears: [...financialSummary.coverage.missingYears],
        annualReturnPresentYears: [...financialSummary.coverage.annualReturnPresentYears],
        annualReturnMissingYears: [...financialSummary.coverage.annualReturnMissingYears],
      },
      thresholdsApplied: config,
    },
    financialMetrics,
    revenueGrowth,
    profitGrowth,
    profitMargins,
    financialTrends,
    lossRecoveryEvents,
    financialAnomalies,
    dataLimitations,
    summary,
  };
}
