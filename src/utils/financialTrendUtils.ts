import type { FinancialSummaryRecord } from '../types/financial.types.ts';
import type {
  FinancialIntelligenceConfig,
  FinancialMetricEntry,
  FinancialTrendAnalysis,
  LossRecoveryEvent,
  MarginTrendDirection,
  OverallTrendClassification,
  PeriodDirection,
  ProfitGrowthRecord,
  ProfitMarginRecord,
  RevenueGrowthRecord,
  YearValueHighlight,
} from '../types/financialIntelligence.types.ts';
import type { QualityIssue } from '../types/quality.types.ts';
import {
  areConsecutiveFinancialYears,
  buildOrderedTimelineYears,
  DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
  formatIssueWarning,
  getUnresolvedFinancialIssuesForRecord,
} from './financialMetrics.ts';

function createEventFactory() {
  let counter = 1;
  return (event: Omit<LossRecoveryEvent, 'eventId'>): LossRecoveryEvent => {
    const eventId = `LR-${String(counter).padStart(3, '0')}`;
    counter += 1;
    return { eventId, ...event };
  };
}

/**
 * Detect loss periods, consecutive losses, transitions, recoveries, and repeated deterioration.
 * Missing financial years strictly break consecutive-year sequences and are never treated as zero.
 */
export function detectLossRecoveryEvents(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  profitGrowth: readonly ProfitGrowthRecord[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
): LossRecoveryEvent[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);
  const createEvent = createEventFactory();
  const events: LossRecoveryEvent[] = [];

  let currentConsecutiveLossYears: string[] = [];
  let consecutiveDeteriorationStreak: string[] = [];

  for (let i = 0; i < timeline.length; i += 1) {
    const fy = timeline[i];
    const record = byYear.get(fy);

    if (!record || record.profitLakhs === null) {
      // Missing year breaks all consecutive sequences.
      currentConsecutiveLossYears = [];
      consecutiveDeteriorationStreak = [];
      continue;
    }

    const currIssues = getUnresolvedFinancialIssuesForRecord(record, unresolvedIssueById);
    const currWarning = formatIssueWarning(currIssues);
    const currId = record.sourceFilingId ?? `(unknown:${fy})`;

    const prevFy = i > 0 ? timeline[i - 1] : null;
    const prevRecord =
      prevFy !== null && areConsecutiveFinancialYears(prevFy, fy)
        ? byYear.get(prevFy)
        : undefined;
    const prevIssues = getUnresolvedFinancialIssuesForRecord(prevRecord, unresolvedIssueById);
    const combinedWarning = formatIssueWarning(
      [...prevIssues, ...currIssues].filter(
        (issue, idx, arr) => arr.findIndex((x) => x.issueId === issue.issueId) === idx,
      ),
    );
    const pairSourceIds = prevRecord?.sourceFilingId
      ? [prevRecord.sourceFilingId, currId]
      : [currId];

    // 1. Flag individual valid loss years
    if (record.profitLakhs < 0) {
      events.push(
        createEvent({
          financialYear: fy,
          previousFinancialYear: prevRecord ? prevRecord.financialYear : null,
          previousProfitLakhs: prevRecord?.profitLakhs ?? null,
          currentProfitLakhs: record.profitLakhs,
          eventType: 'loss_year',
          isConsecutiveComparison: false,
          explanation: `FY ${fy} recorded a valid net loss of ${record.profitLakhs} INR lakhs. Negative profit is valid financial data, not a validation error.`,
          sourceFilingIds: [currId],
          reliabilityWarning: currWarning,
        }),
      );

      if (currentConsecutiveLossYears.length === 0) {
        currentConsecutiveLossYears = [fy];
      } else {
        currentConsecutiveLossYears.push(fy);
        events.push(
          createEvent({
            financialYear: fy,
            previousFinancialYear: prevRecord?.financialYear ?? null,
            previousProfitLakhs: prevRecord?.profitLakhs ?? null,
            currentProfitLakhs: record.profitLakhs,
            eventType: 'consecutive_loss_period',
            isConsecutiveComparison: true,
            explanation: `Consecutive net loss sequence spanning ${currentConsecutiveLossYears.length} financial years: ${currentConsecutiveLossYears.join(', ')}.`,
            sourceFilingIds: currentConsecutiveLossYears
              .map((y) => byYear.get(y)?.sourceFilingId)
              .filter((id): id is string => id !== null && id !== undefined),
            reliabilityWarning: combinedWarning,
          }),
        );
      }
    }

    // 2. Evaluate consecutive YoY transitions from profitGrowth
    const growth = profitGrowth.find(
      (g) => g.financialYear === fy && g.calculationStatus !== 'not_available' && g.previousFinancialYear !== null,
    );

    if (growth && prevRecord && prevRecord.profitLakhs !== null) {
      if (growth.classification === 'profit_to_loss_transition') {
        events.push(
          createEvent({
            financialYear: fy,
            previousFinancialYear: growth.previousFinancialYear,
            previousProfitLakhs: growth.previousProfitLakhs,
            currentProfitLakhs: growth.currentProfitLakhs,
            eventType: 'profit_to_loss_transition',
            isConsecutiveComparison: true,
            explanation: `Profitability shifted from net profit (${growth.previousProfitLakhs} lakhs in FY ${growth.previousFinancialYear}) to net loss (${growth.currentProfitLakhs} lakhs in FY ${fy}).`,
            sourceFilingIds: pairSourceIds,
            reliabilityWarning: combinedWarning,
          }),
        );
      } else if (growth.classification === 'loss_to_profit_recovery') {
        events.push(
          createEvent({
            financialYear: fy,
            previousFinancialYear: growth.previousFinancialYear,
            previousProfitLakhs: growth.previousProfitLakhs,
            currentProfitLakhs: growth.currentProfitLakhs,
            eventType: 'loss_to_profit_recovery',
            isConsecutiveComparison: true,
            explanation: `Moved from net loss (${growth.previousProfitLakhs} lakhs in FY ${growth.previousFinancialYear}) to net profit (${growth.currentProfitLakhs} lakhs in FY ${fy}). A single profitable year alone does not establish sustainable long-term recovery.`,
            sourceFilingIds: pairSourceIds,
            reliabilityWarning: combinedWarning,
          }),
        );
        if (currentConsecutiveLossYears.length >= 2) {
          events.push(
            createEvent({
              financialYear: fy,
              previousFinancialYear: growth.previousFinancialYear,
              previousProfitLakhs: growth.previousProfitLakhs,
              currentProfitLakhs: growth.currentProfitLakhs,
              eventType: 'recovery_after_consecutive_losses',
              isConsecutiveComparison: true,
              explanation: `Returned to profitability in FY ${fy} immediately after ${currentConsecutiveLossYears.length} consecutive loss years (${currentConsecutiveLossYears.join(', ')}). Continued monitoring is required to confirm sustainability.`,
              sourceFilingIds: [
                ...currentConsecutiveLossYears
                  .map((y) => byYear.get(y)?.sourceFilingId)
                  .filter((id): id is string => id !== null && id !== undefined),
                currId,
              ],
              reliabilityWarning: combinedWarning,
            }),
          );
        }
      } else if (growth.classification === 'loss_increased') {
        events.push(
          createEvent({
            financialYear: fy,
            previousFinancialYear: growth.previousFinancialYear,
            previousProfitLakhs: growth.previousProfitLakhs,
            currentProfitLakhs: growth.currentProfitLakhs,
            eventType: 'loss_increased',
            isConsecutiveComparison: true,
            explanation: `Net loss widened from ${growth.previousProfitLakhs} lakhs in FY ${growth.previousFinancialYear} to ${growth.currentProfitLakhs} lakhs in FY ${fy}.`,
            sourceFilingIds: pairSourceIds,
            reliabilityWarning: combinedWarning,
          }),
        );
      } else if (growth.classification === 'loss_reduced') {
        events.push(
          createEvent({
            financialYear: fy,
            previousFinancialYear: growth.previousFinancialYear,
            previousProfitLakhs: growth.previousProfitLakhs,
            currentProfitLakhs: growth.currentProfitLakhs,
            eventType: 'loss_reduced',
            isConsecutiveComparison: true,
            explanation: `Net loss narrowed from ${growth.previousProfitLakhs} lakhs in FY ${growth.previousFinancialYear} to ${growth.currentProfitLakhs} lakhs in FY ${fy}.`,
            sourceFilingIds: pairSourceIds,
            reliabilityWarning: combinedWarning,
          }),
        );
      }

      // Track repeated profitability deterioration (2+ consecutive declining years)
      if (
        growth.absoluteChangeLakhs !== null &&
        growth.absoluteChangeLakhs < 0
      ) {
        if (consecutiveDeteriorationStreak.length === 0) {
          consecutiveDeteriorationStreak = [growth.previousFinancialYear!, fy];
        } else {
          consecutiveDeteriorationStreak.push(fy);
        }
        if (consecutiveDeteriorationStreak.length >= 3) {
          events.push(
            createEvent({
              financialYear: fy,
              previousFinancialYear: growth.previousFinancialYear,
              previousProfitLakhs: growth.previousProfitLakhs,
              currentProfitLakhs: growth.currentProfitLakhs,
              eventType: 'repeated_profitability_deterioration',
              isConsecutiveComparison: true,
              explanation: `Profitability deteriorated across consecutive reporting periods: ${consecutiveDeteriorationStreak.join(' -> ')}.`,
              sourceFilingIds: consecutiveDeteriorationStreak
                .map((y) => byYear.get(y)?.sourceFilingId)
                .filter((id): id is string => id !== null && id !== undefined),
              reliabilityWarning: combinedWarning,
            }),
          );
        }
      } else {
        consecutiveDeteriorationStreak = [];
      }
    } else {
      consecutiveDeteriorationStreak = [];
    }

    // Reset loss streak when current year is profitable or break-even
    if (record.profitLakhs >= 0) {
      currentConsecutiveLossYears = [];
    }
  }

  return events;
}

function buildHighlights(
  metrics: readonly FinancialMetricEntry[],
  selector: (entry: FinancialMetricEntry) => number | null,
): { highest: YearValueHighlight | null; lowest: YearValueHighlight | null } {
  const valid = metrics
    .map((m) => ({ entry: m, val: selector(m) }))
    .filter((item): item is { entry: FinancialMetricEntry; val: number } => item.val !== null);

  if (valid.length === 0) {
    return { highest: null, lowest: null };
  }

  let highestItem = valid[0];
  let lowestItem = valid[0];
  for (const item of valid) {
    if (item.val > highestItem.val) highestItem = item;
    if (item.val < lowestItem.val) lowestItem = item;
  }

  return {
    highest: {
      financialYear: highestItem.entry.financialYear,
      value: highestItem.val,
      sourceFilingId: highestItem.entry.sourceFilingId,
      hasReliabilityWarning: highestItem.entry.relatedIssueIds.length > 0,
    },
    lowest: {
      financialYear: lowestItem.entry.financialYear,
      value: lowestItem.val,
      sourceFilingId: lowestItem.entry.sourceFilingId,
      hasReliabilityWarning: lowestItem.entry.relatedIssueIds.length > 0,
    },
  };
}

function computeDirectionFromChanges(
  signs: readonly number[],
  stabilityToleranceCount = 0,
  volatilityRatio = 0.5,
): PeriodDirection {
  const nonZero = signs.filter((s) => s !== 0);
  if (signs.length === 0) {
    return 'insufficient_data';
  }
  if (nonZero.length <= stabilityToleranceCount) {
    return 'stable';
  }

  let directionChanges = 0;
  for (let i = 1; i < nonZero.length; i += 1) {
    if (nonZero[i] !== nonZero[i - 1]) {
      directionChanges += 1;
    }
  }

  if (nonZero.length >= 2 && directionChanges / (nonZero.length - 1) >= volatilityRatio) {
    return 'volatile';
  }

  const posCount = nonZero.filter((s) => s > 0).length;
  const negCount = nonZero.filter((s) => s < 0).length;

  if (posCount > negCount) return 'increasing';
  if (negCount > posCount) return 'declining';
  return 'volatile';
}

function collectStreaks(
  timeline: readonly string[],
  predicate: (fy: string) => boolean,
  minLength = 2,
): string[][] {
  const streaks: string[][] = [];
  let active: string[] = [];

  for (const fy of timeline) {
    if (predicate(fy)) {
      active.push(fy);
    } else {
      if (active.length >= minLength) {
        streaks.push(active);
      }
      active = [];
    }
  }
  if (active.length >= minLength) {
    streaks.push(active);
  }
  return streaks;
}

/**
 * Perform deterministic multi-year trend analysis across revenue, profit, and margins.
 * Respects missing financial years (breaks streaks) and surfaces unresolved data-quality flags.
 */
export function analyzeFinancialTrends(
  metrics: readonly FinancialMetricEntry[],
  revenueGrowth: readonly RevenueGrowthRecord[],
  profitGrowth: readonly ProfitGrowthRecord[],
  margins: readonly ProfitMarginRecord[],
  missingYears: readonly string[],
  lossRecoveryEvents: readonly LossRecoveryEvent[],
  config: FinancialIntelligenceConfig = DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
): FinancialTrendAnalysis {
  const timeline = metrics.map((m) => m.financialYear);
  const availableMetrics = metrics.filter((m) => !m.isMissingPeriod && m.revenueLakhs !== null);
  const availableProfitMetrics = metrics.filter((m) => !m.isMissingPeriod && m.profitLakhs !== null);
  const reliabilityAdjusted = metrics.some(
    (m) => m.calculationStatus === 'affected_by_data_quality_issue',
  );

  // Revenue highlights & streaks
  const revenueHighlights = buildHighlights(metrics, (m) => m.revenueLakhs);
  const validRevChanges = revenueGrowth.filter(
    (g) => g.growthPercentage !== null && g.previousFinancialYear !== null,
  );
  const revSigns = validRevChanges.map((g) => {
    const pct = g.growthPercentage!;
    if (Math.abs(pct) <= config.stabilityTolerancePercent) return 0;
    return pct > 0 ? 1 : -1;
  });

  const revGrowthByYear = new Map(revenueGrowth.map((g) => [g.financialYear, g]));
  const consecutiveGrowthStreaks = collectStreaks(
    timeline,
    (fy) => revGrowthByYear.get(fy)?.classification === 'growth',
  );
  const consecutiveDeclineStreaks = collectStreaks(
    timeline,
    (fy) => revGrowthByYear.get(fy)?.classification === 'decline',
  );

  const revenueDirection = computeDirectionFromChanges(
    revSigns,
    0,
    config.overallTrendThresholds.volatilityDirectionChangeRatio,
  );

  let overallPeriodRevDirection: PeriodDirection = 'insufficient_data';
  if (availableMetrics.length >= 2) {
    const firstRev = availableMetrics[0].revenueLakhs!;
    const lastRev = availableMetrics[availableMetrics.length - 1].revenueLakhs!;
    if (firstRev > 0) {
      const endToEndPct = ((lastRev - firstRev) / firstRev) * 100;
      if (Math.abs(endToEndPct) <= config.stabilityTolerancePercent) {
        overallPeriodRevDirection = 'stable';
      } else {
        overallPeriodRevDirection = endToEndPct > 0 ? 'increasing' : 'declining';
      }
    } else if (lastRev > firstRev) {
      overallPeriodRevDirection = 'increasing';
    } else if (lastRev < firstRev) {
      overallPeriodRevDirection = 'declining';
    } else {
      overallPeriodRevDirection = 'stable';
    }
  }

  // Profit highlights & streaks
  const profitHighlights = buildHighlights(metrics, (m) => m.profitLakhs);
  const validProfitChanges = profitGrowth.filter(
    (g) => g.absoluteChangeLakhs !== null && g.previousFinancialYear !== null,
  );
  const profitSigns = validProfitChanges.map((g) => {
    const diff = g.absoluteChangeLakhs!;
    if (diff === 0) return 0;
    return diff > 0 ? 1 : -1;
  });

  const profitDirection = computeDirectionFromChanges(
    profitSigns,
    0,
    config.overallTrendThresholds.volatilityDirectionChangeRatio,
  );

  let overallPeriodProfitDirection: PeriodDirection = 'insufficient_data';
  if (availableProfitMetrics.length >= 2) {
    const firstProf = availableProfitMetrics[0].profitLakhs!;
    const lastProf = availableProfitMetrics[availableProfitMetrics.length - 1].profitLakhs!;
    if (lastProf > firstProf) {
      overallPeriodProfitDirection = 'increasing';
    } else if (lastProf < firstProf) {
      overallPeriodProfitDirection = 'declining';
    } else {
      overallPeriodProfitDirection = 'stable';
    }
  }

  const metricByYear = new Map(metrics.map((m) => [m.financialYear, m]));
  const consecutiveLossStreaks = collectStreaks(
    timeline,
    (fy) => metricByYear.get(fy)?.isLossYear === true,
  );

  const hasProfitRecovery = lossRecoveryEvents.some(
    (e) => e.eventType === 'loss_to_profit_recovery' || e.eventType === 'recovery_after_consecutive_losses',
  );
  const hasProfitDeterioration = lossRecoveryEvents.some(
    (e) =>
      e.eventType === 'profit_to_loss_transition' ||
      e.eventType === 'loss_increased' ||
      e.eventType === 'repeated_profitability_deterioration',
  );

  // Margin highlights & trend
  const marginHighlights = buildHighlights(metrics, (m) => m.netProfitMarginPercent);
  const negativeMarginYears = margins
    .filter((m) => m.classification === 'negative_margin')
    .map((m) => m.financialYear);

  const marginByYear = new Map(margins.map((m) => [m.financialYear, m]));
  const marginSigns: number[] = [];
  const significantFluctuationYears: string[] = [];

  for (let i = 1; i < timeline.length; i += 1) {
    const prevFy = timeline[i - 1];
    const currFy = timeline[i];
    if (!areConsecutiveFinancialYears(prevFy, currFy)) {
      continue;
    }
    const prevMargin = marginByYear.get(prevFy)?.netProfitMarginPercent ?? null;
    const currMargin = marginByYear.get(currFy)?.netProfitMarginPercent ?? null;
    if (prevMargin === null || currMargin === null) {
      continue;
    }
    const delta = currMargin - prevMargin;
    if (Math.abs(delta) >= config.anomalyThresholds.marginShiftPercentagePoints) {
      significantFluctuationYears.push(currFy);
    }
    if (Math.abs(delta) <= 1) {
      marginSigns.push(0);
    } else {
      marginSigns.push(delta > 0 ? 1 : -1);
    }
  }

  let marginTrendDirection: MarginTrendDirection = 'insufficient_data';
  if (marginSigns.length > 0) {
    const raw = computeDirectionFromChanges(marginSigns, 0, config.overallTrendThresholds.volatilityDirectionChangeRatio);
    marginTrendDirection =
      raw === 'increasing'
        ? 'improving'
        : raw === 'declining'
          ? 'declining'
          : raw === 'volatile'
            ? 'fluctuating'
            : raw;
  }

  // Overall deterministic classification
  let overallClassification: OverallTrendClassification = 'insufficient_data';
  let classificationBasis: string;

  if (availableMetrics.length < 2) {
    overallClassification = 'insufficient_data';
    classificationBasis = `Fewer than 2 available financial years (${availableMetrics.length} present); insufficient data to classify overall trend.`;
  } else {
    const firstRev = availableMetrics[0].revenueLakhs!;
    const lastRev = availableMetrics[availableMetrics.length - 1].revenueLakhs!;
    const endToEndPct = firstRev > 0 ? ((lastRev - firstRev) / firstRev) * 100 : null;
    const hasVolatility = revenueDirection === 'volatile' || profitDirection === 'volatile';
    const hasLargeDataWarning = reliabilityAdjusted;

    if (hasVolatility) {
      overallClassification = 'volatile';
      classificationBasis = `Classified as volatile because consecutive YoY movements change direction frequently (revenue direction: ${revenueDirection}, profit direction: ${profitDirection}).${hasLargeDataWarning ? ' Note: unresolved M1 data-quality warning(s) affect one or more periods and may exaggerate observed volatility.' : ''}`;
    } else if (
      endToEndPct !== null &&
      endToEndPct >= config.overallTrendThresholds.strongGrowthPercent
    ) {
      overallClassification = 'strong_growth';
      classificationBasis = `End-to-end available-period revenue changed by ${endToEndPct.toFixed(2)}% (from FY ${availableMetrics[0].financialYear} to FY ${availableMetrics[availableMetrics.length - 1].financialYear}), exceeding the strong growth threshold (>= ${config.overallTrendThresholds.strongGrowthPercent}%).`;
    } else if (
      endToEndPct !== null &&
      endToEndPct >= config.overallTrendThresholds.moderateGrowthPercent
    ) {
      overallClassification = 'moderate_growth';
      classificationBasis = `End-to-end available-period revenue changed by ${endToEndPct.toFixed(2)}% (>= ${config.overallTrendThresholds.moderateGrowthPercent}% and < ${config.overallTrendThresholds.strongGrowthPercent}%).`;
    } else if (
      endToEndPct !== null &&
      endToEndPct <= config.overallTrendThresholds.decliningPercent
    ) {
      overallClassification = 'declining';
      classificationBasis = `End-to-end available-period revenue changed by ${endToEndPct.toFixed(2)}% (<= ${config.overallTrendThresholds.decliningPercent}%).`;
    } else {
      overallClassification = 'stable';
      classificationBasis =
        endToEndPct !== null
          ? `End-to-end available-period revenue changed by ${endToEndPct.toFixed(2)}%, within the stable band (${config.overallTrendThresholds.decliningPercent}% to ${config.overallTrendThresholds.moderateGrowthPercent}%).`
          : 'Starting revenue is zero or non-positive; consecutive movements are not volatile.';
    }

    if (hasLargeDataWarning && overallClassification !== 'volatile') {
      classificationBasis += ' Caution: one or more periods carry unresolved M1 quality warnings; do not interpret suspicious swings as confirmed business performance.';
    }
  }

  return {
    overallClassification,
    classificationBasis,
    revenueTrend: {
      direction: revenueDirection,
      overallAvailablePeriodDirection: overallPeriodRevDirection,
      highestRevenueYear: revenueHighlights.highest,
      lowestRevenueYear: revenueHighlights.lowest,
      consecutiveGrowthStreaks,
      consecutiveDeclineStreaks,
      note:
        missingYears.length > 0
          ? `Consecutive revenue streaks are broken by missing financial year(s): ${missingYears.join(', ')}.`
          : 'All financial years in the reporting range are contiguous.',
    },
    profitTrend: {
      direction: profitDirection,
      overallAvailablePeriodDirection: overallPeriodProfitDirection,
      highestProfitYear: profitHighlights.highest,
      lowestProfitYear: profitHighlights.lowest,
      consecutiveLossStreaks,
      hasProfitRecovery,
      hasProfitDeterioration,
      note:
        missingYears.length > 0
          ? `Consecutive profit and loss evaluations are broken by missing financial year(s): ${missingYears.join(', ')}.`
          : 'All financial years in the reporting range are contiguous.',
    },
    marginTrend: {
      direction: marginTrendDirection,
      highestMarginYear: marginHighlights.highest,
      lowestMarginYear: marginHighlights.lowest,
      negativeMarginYears,
      significantFluctuationYears,
      note: `Significant margin fluctuation threshold is ${config.anomalyThresholds.marginShiftPercentagePoints} percentage points across consecutive years.`,
    },
    missingYearsBreakingSequences: [...missingYears],
    reliabilityAdjusted,
  };
}
