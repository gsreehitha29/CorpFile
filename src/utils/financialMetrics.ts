import type { FinancialSummaryRecord } from '../types/financial.types.ts';
import type {
  CalculationStatus,
  FinancialIntelligenceConfig,
  FinancialMetricEntry,
  MarginClassification,
  ProfitGrowthClassification,
  ProfitGrowthRecord,
  ProfitMarginRecord,
  RevenueGrowthClassification,
  RevenueGrowthRecord,
} from '../types/financialIntelligence.types.ts';
import type { QualityIssue } from '../types/quality.types.ts';
import { expandFinancialYearRange, parseFinancialYearStart } from './dateUtils.ts';

/**
 * Default analytical thresholds for CorpFile M2.
 * These are configurable analytical defaults, not statutory or universal standards.
 */
export const DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG: FinancialIntelligenceConfig = {
  marginThresholds: {
    lowUpperExclusive: 5,
    moderateUpperExclusive: 15,
  },
  stabilityTolerancePercent: 5,
  overallTrendThresholds: {
    strongGrowthPercent: 50,
    moderateGrowthPercent: 10,
    decliningPercent: -10,
    volatilityDirectionChangeRatio: 0.5,
  },
  anomalyThresholds: {
    revenueDeclinePercent: -30,
    revenueIncreasePercent: 150,
    profitDeclinePercent: -40,
    profitIncreasePercent: 150,
    marginShiftPercentagePoints: 10,
  },
};

/** Merge partial threshold overrides cleanly onto the default configuration. */
export function resolveConfig(
  overrides?: Partial<{
    marginThresholds: Partial<FinancialIntelligenceConfig['marginThresholds']>;
    stabilityTolerancePercent: number;
    overallTrendThresholds: Partial<FinancialIntelligenceConfig['overallTrendThresholds']>;
    anomalyThresholds: Partial<FinancialIntelligenceConfig['anomalyThresholds']>;
  }>,
): FinancialIntelligenceConfig {
  if (!overrides) {
    return DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG;
  }
  return {
    marginThresholds: {
      ...DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG.marginThresholds,
      ...overrides.marginThresholds,
    },
    stabilityTolerancePercent:
      overrides.stabilityTolerancePercent ??
      DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG.stabilityTolerancePercent,
    overallTrendThresholds: {
      ...DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG.overallTrendThresholds,
      ...overrides.overallTrendThresholds,
    },
    anomalyThresholds: {
      ...DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG.anomalyThresholds,
      ...overrides.anomalyThresholds,
    },
  };
}

/** Determine whether two Indian FY strings are immediately consecutive (e.g. 2021-22 and 2022-23). */
export function areConsecutiveFinancialYears(prevFy: string, currFy: string): boolean {
  const prevStart = parseFinancialYearStart(prevFy);
  const currStart = parseFinancialYearStart(currFy);
  if (prevStart === null || currStart === null) {
    return false;
  }
  return currStart - prevStart === 1;
}

/** Return unresolved M1 issues affecting financial calculations for a specific summary record. */
export function getUnresolvedFinancialIssuesForRecord(
  record: FinancialSummaryRecord | undefined,
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
): QualityIssue[] {
  if (!record) {
    return [];
  }
  return record.issueIds
    .map((id) => unresolvedIssueById.get(id))
    .filter((issue): issue is QualityIssue => issue !== undefined && issue.affectsFinancialCalculations);
}

/** Build a concise human-readable warning string from unresolved M1 quality issues. */
export function formatIssueWarning(issues: readonly QualityIssue[]): string | null {
  if (issues.length === 0) {
    return null;
  }
  return issues
    .map((issue) => `${issue.issueId} (${issue.category}): ${issue.description}`)
    .join(' | ');
}

/** Build the ordered contiguous sequence of FYs spanning available and declared missing years. */
export function buildOrderedTimelineYears(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
): string[] {
  if (expectedYears.length > 0) {
    return [...expectedYears].sort();
  }
  return expandFinancialYearRange(records.map((r) => r.financialYear));
}

/** Classify a net profit margin value using configurable analytical thresholds. */
export function classifyProfitMargin(
  marginPercent: number | null,
  config: FinancialIntelligenceConfig = DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
): MarginClassification {
  if (marginPercent === null) {
    return 'not_available';
  }
  if (marginPercent < 0) {
    return 'negative_margin';
  }
  if (marginPercent < config.marginThresholds.lowUpperExclusive) {
    return 'low_margin';
  }
  if (marginPercent < config.marginThresholds.moderateUpperExclusive) {
    return 'moderate_margin';
  }
  return 'high_margin';
}

/** Calculate per-FY net profit margins using normalized INR lakhs values. */
export function calculateProfitMargins(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
  config: FinancialIntelligenceConfig = DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
): ProfitMarginRecord[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);

  return timeline.map((fy) => {
    const record = byYear.get(fy);
    if (!record) {
      return {
        financialYear: fy,
        revenueLakhs: null,
        profitLakhs: null,
        netProfitMarginPercent: null,
        unit: 'percent',
        classification: 'not_available',
        sourceFilingId: null,
        calculationStatus: 'not_available',
        relatedIssueIds: [],
        reliabilityWarning: null,
        skipReason: `No Accounts filing is available for FY ${fy}; margin cannot be calculated.`,
      };
    }

    const unresolvedIssues = getUnresolvedFinancialIssuesForRecord(record, unresolvedIssueById);
    const issueIds = unresolvedIssues.map((i) => i.issueId);
    const warning = formatIssueWarning(unresolvedIssues);

    if (record.revenueLakhs === null || record.profitLakhs === null) {
      return {
        financialYear: fy,
        revenueLakhs: record.revenueLakhs,
        profitLakhs: record.profitLakhs,
        netProfitMarginPercent: null,
        unit: 'percent',
        classification: 'not_available',
        sourceFilingId: record.sourceFilingId,
        calculationStatus: 'not_available',
        relatedIssueIds: issueIds,
        reliabilityWarning: warning,
        skipReason: `Revenue or profit is missing for FY ${fy}; margin cannot be calculated.`,
      };
    }

    if (record.revenueLakhs === 0) {
      return {
        financialYear: fy,
        revenueLakhs: record.revenueLakhs,
        profitLakhs: record.profitLakhs,
        netProfitMarginPercent: null,
        unit: 'percent',
        classification: 'not_available',
        sourceFilingId: record.sourceFilingId,
        calculationStatus: 'not_comparable',
        relatedIssueIds: issueIds,
        reliabilityWarning: warning,
        skipReason: `Revenue is zero for FY ${fy}; division by zero is undefined.`,
      };
    }

    const marginPercent = (record.profitLakhs / record.revenueLakhs) * 100;
    const status: CalculationStatus =
      unresolvedIssues.length > 0 ? 'affected_by_data_quality_issue' : 'calculated';

    return {
      financialYear: fy,
      revenueLakhs: record.revenueLakhs,
      profitLakhs: record.profitLakhs,
      netProfitMarginPercent: marginPercent,
      unit: 'percent',
      classification: classifyProfitMargin(marginPercent, config),
      sourceFilingId: record.sourceFilingId,
      calculationStatus: status,
      relatedIssueIds: issueIds,
      reliabilityWarning: warning,
      skipReason: null,
    };
  });
}

/** Build consolidated per-FY financial metric entries covering present and missing years. */
export function buildFinancialMetrics(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  margins: readonly ProfitMarginRecord[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
): FinancialMetricEntry[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const marginByYear = new Map(margins.map((m) => [m.financialYear, m]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);

  return timeline.map((fy) => {
    const record = byYear.get(fy);
    if (!record) {
      return {
        financialYear: fy,
        revenueLakhs: null,
        profitLakhs: null,
        netProfitMarginPercent: null,
        unit: 'lakhs',
        currency: 'INR',
        calculationStatus: 'not_available',
        sourceFilingId: null,
        isMissingPeriod: true,
        isLossYear: null,
        relatedIssueIds: [],
        reliabilityWarning: `Missing financial year ${fy}: no Accounts filing present; values are not zero.`,
      };
    }

    const unresolvedIssues = getUnresolvedFinancialIssuesForRecord(record, unresolvedIssueById);
    const issueIds = unresolvedIssues.map((i) => i.issueId);
    const warning = formatIssueWarning(unresolvedIssues);
    const margin = marginByYear.get(fy);
    const hasMissingCore = record.revenueLakhs === null || record.profitLakhs === null;
    const status: CalculationStatus = hasMissingCore
      ? 'not_available'
      : unresolvedIssues.length > 0
        ? 'affected_by_data_quality_issue'
        : 'calculated';

    return {
      financialYear: fy,
      revenueLakhs: record.revenueLakhs,
      profitLakhs: record.profitLakhs,
      netProfitMarginPercent: margin?.netProfitMarginPercent ?? null,
      unit: 'lakhs',
      currency: 'INR',
      calculationStatus: status,
      sourceFilingId: record.sourceFilingId,
      isMissingPeriod: false,
      isLossYear: record.profitLakhs === null ? null : record.profitLakhs < 0,
      relatedIssueIds: issueIds,
      reliabilityWarning: warning,
    };
  });
}

/**
 * Calculate consecutive year-over-year revenue growth.
 * Missing financial years strictly break comparisons; values are never interpolated.
 */
export function calculateRevenueGrowth(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
): RevenueGrowthRecord[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);
  const results: RevenueGrowthRecord[] = [];

  for (let i = 0; i < timeline.length; i += 1) {
    const currFy = timeline[i];
    const prevFy = i > 0 ? timeline[i - 1] : null;
    const curr = byYear.get(currFy);
    const prev = prevFy !== null ? byYear.get(prevFy) : undefined;

    if (!curr) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousRevenueLakhs: prev?.revenueLakhs ?? null,
        currentRevenueLakhs: null,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: prev?.sourceFilingId ?? null,
        currentFilingId: null,
        calculationStatus: 'not_available',
        relatedIssueIds: [],
        reliabilityWarning: null,
        skipReason: `No Accounts filing is available for FY ${currFy}.`,
      });
      continue;
    }

    const currIssues = getUnresolvedFinancialIssuesForRecord(curr, unresolvedIssueById);
    const prevIssues = getUnresolvedFinancialIssuesForRecord(prev, unresolvedIssueById);
    const combinedIssues = [...prevIssues, ...currIssues];
    const uniqueIssueIds = [...new Set(combinedIssues.map((issue) => issue.issueId))];
    const warning = formatIssueWarning(
      combinedIssues.filter(
        (issue, idx, arr) => arr.findIndex((x) => x.issueId === issue.issueId) === idx,
      ),
    );

    if (prevFy === null) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: null,
        previousRevenueLakhs: null,
        currentRevenueLakhs: curr.revenueLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: null,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_comparable',
        relatedIssueIds: currIssues.map((issue) => issue.issueId),
        reliabilityWarning: formatIssueWarning(currIssues),
        skipReason: `FY ${currFy} is the earliest available reporting period; no prior year exists.`,
      });
      continue;
    }

    if (!areConsecutiveFinancialYears(prevFy, currFy) || !prev) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousRevenueLakhs: null,
        currentRevenueLakhs: curr.revenueLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: null,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_available',
        relatedIssueIds: currIssues.map((issue) => issue.issueId),
        reliabilityWarning: formatIssueWarning(currIssues),
        skipReason: `Prior financial year ${prevFy} is missing; ordinary YoY revenue growth cannot be calculated across a missing reporting period.`,
      });
      continue;
    }

    if (prev.revenueLakhs === null || curr.revenueLakhs === null) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousRevenueLakhs: prev.revenueLakhs,
        currentRevenueLakhs: curr.revenueLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: prev.sourceFilingId,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_available',
        relatedIssueIds: uniqueIssueIds,
        reliabilityWarning: warning,
        skipReason: `Revenue is unavailable for ${prev.revenueLakhs === null ? prevFy : currFy}; growth cannot be calculated.`,
      });
      continue;
    }

    if (prev.revenueLakhs === 0) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousRevenueLakhs: 0,
        currentRevenueLakhs: curr.revenueLakhs,
        absoluteChangeLakhs: curr.revenueLakhs - 0,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: prev.sourceFilingId,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_comparable',
        relatedIssueIds: uniqueIssueIds,
        reliabilityWarning: warning,
        skipReason: `Previous-year revenue (FY ${prevFy}) is zero; percentage growth is mathematically undefined.`,
      });
      continue;
    }

    const absoluteChange = curr.revenueLakhs - prev.revenueLakhs;
    const growthPercentage = (absoluteChange / prev.revenueLakhs) * 100;

    let classification: RevenueGrowthClassification;
    if (absoluteChange > 0) {
      classification = 'growth';
    } else if (absoluteChange < 0) {
      classification = 'decline';
    } else {
      classification = 'no_change';
    }

    const status: CalculationStatus =
      uniqueIssueIds.length > 0 ? 'affected_by_data_quality_issue' : 'calculated';

    results.push({
      financialYear: currFy,
      previousFinancialYear: prevFy,
      previousRevenueLakhs: prev.revenueLakhs,
      currentRevenueLakhs: curr.revenueLakhs,
      absoluteChangeLakhs: absoluteChange,
      growthPercentage,
      unit: 'lakhs',
      classification,
      previousFilingId: prev.sourceFilingId,
      currentFilingId: curr.sourceFilingId,
      calculationStatus: status,
      relatedIssueIds: uniqueIssueIds,
      reliabilityWarning: warning,
      skipReason: null,
    });
  }

  return results;
}

/** Classify year-over-year profit movement handling all profit/loss transitions. */
export function classifyProfitMovement(
  previousProfit: number,
  currentProfit: number,
): ProfitGrowthClassification {
  if (currentProfit === previousProfit) {
    return 'no_change';
  }
  if (previousProfit < 0 && currentProfit > 0) {
    return 'loss_to_profit_recovery';
  }
  if (previousProfit > 0 && currentProfit < 0) {
    return 'profit_to_loss_transition';
  }
  if (previousProfit < 0 && currentProfit < 0) {
    return currentProfit < previousProfit ? 'loss_increased' : 'loss_reduced';
  }
  if (previousProfit === 0) {
    return currentProfit > 0 ? 'profit_increased' : 'loss_increased';
  }
  if (currentProfit === 0) {
    return previousProfit > 0 ? 'profit_decreased' : 'loss_reduced';
  }
  return currentProfit > previousProfit ? 'profit_increased' : 'profit_decreased';
}

/**
 * Calculate consecutive year-over-year profit movement.
 * Percentage growth is returned as `null` whenever previous profit is zero or negative
 * to prevent misleading ratios; absolute movement and classification are always provided.
 */
export function calculateProfitGrowth(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
): ProfitGrowthRecord[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);
  const results: ProfitGrowthRecord[] = [];

  for (let i = 0; i < timeline.length; i += 1) {
    const currFy = timeline[i];
    const prevFy = i > 0 ? timeline[i - 1] : null;
    const curr = byYear.get(currFy);
    const prev = prevFy !== null ? byYear.get(prevFy) : undefined;

    if (!curr) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousProfitLakhs: prev?.profitLakhs ?? null,
        currentProfitLakhs: null,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: prev?.sourceFilingId ?? null,
        currentFilingId: null,
        calculationStatus: 'not_available',
        relatedIssueIds: [],
        reliabilityWarning: null,
        skipReason: `No Accounts filing is available for FY ${currFy}.`,
      });
      continue;
    }

    const currIssues = getUnresolvedFinancialIssuesForRecord(curr, unresolvedIssueById);
    const prevIssues = getUnresolvedFinancialIssuesForRecord(prev, unresolvedIssueById);
    const combinedIssues = [...prevIssues, ...currIssues];
    const uniqueIssueIds = [...new Set(combinedIssues.map((issue) => issue.issueId))];
    const warning = formatIssueWarning(
      combinedIssues.filter(
        (issue, idx, arr) => arr.findIndex((x) => x.issueId === issue.issueId) === idx,
      ),
    );

    if (prevFy === null) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: null,
        previousProfitLakhs: null,
        currentProfitLakhs: curr.profitLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: null,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_comparable',
        relatedIssueIds: currIssues.map((issue) => issue.issueId),
        reliabilityWarning: formatIssueWarning(currIssues),
        skipReason: `FY ${currFy} is the earliest available reporting period; no prior year exists.`,
      });
      continue;
    }

    if (!areConsecutiveFinancialYears(prevFy, currFy) || !prev) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousProfitLakhs: null,
        currentProfitLakhs: curr.profitLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: null,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_available',
        relatedIssueIds: currIssues.map((issue) => issue.issueId),
        reliabilityWarning: formatIssueWarning(currIssues),
        skipReason: `Prior financial year ${prevFy} is missing; ordinary YoY profit growth cannot be calculated across a missing reporting period.`,
      });
      continue;
    }

    if (prev.profitLakhs === null || curr.profitLakhs === null) {
      results.push({
        financialYear: currFy,
        previousFinancialYear: prevFy,
        previousProfitLakhs: prev.profitLakhs,
        currentProfitLakhs: curr.profitLakhs,
        absoluteChangeLakhs: null,
        growthPercentage: null,
        unit: 'lakhs',
        classification: 'not_comparable',
        previousFilingId: prev.sourceFilingId,
        currentFilingId: curr.sourceFilingId,
        calculationStatus: 'not_available',
        relatedIssueIds: uniqueIssueIds,
        reliabilityWarning: warning,
        skipReason: `Profit is unavailable for ${prev.profitLakhs === null ? prevFy : currFy}; movement cannot be calculated.`,
      });
      continue;
    }

    const absoluteChange = curr.profitLakhs - prev.profitLakhs;
    const classification = classifyProfitMovement(prev.profitLakhs, curr.profitLakhs);
    const percentageAllowed = prev.profitLakhs > 0;
    const growthPercentage = percentageAllowed
      ? (absoluteChange / prev.profitLakhs) * 100
      : null;

    const status: CalculationStatus =
      uniqueIssueIds.length > 0 ? 'affected_by_data_quality_issue' : 'calculated';

    results.push({
      financialYear: currFy,
      previousFinancialYear: prevFy,
      previousProfitLakhs: prev.profitLakhs,
      currentProfitLakhs: curr.profitLakhs,
      absoluteChangeLakhs: absoluteChange,
      growthPercentage,
      unit: 'lakhs',
      classification,
      previousFilingId: prev.sourceFilingId,
      currentFilingId: curr.sourceFilingId,
      calculationStatus: status,
      relatedIssueIds: uniqueIssueIds,
      reliabilityWarning: warning,
      skipReason: percentageAllowed
        ? null
        : `Percentage growth suppressed because FY ${prevFy} profit is ${prev.profitLakhs === 0 ? 'zero' : 'negative'} (${prev.profitLakhs} lakhs); see absoluteChangeLakhs and classification.`,
    });
  }

  return results;
}
