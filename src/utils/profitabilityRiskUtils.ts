import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type { CategoryRiskAssessment, RiskLevel } from '../types/financialRisk.types.ts';

/**
 * Assess profitability-related risks strictly by consuming M2 metrics, margins,
 * profit movements, and loss/recovery events. Never treats a single loss year
 * in isolation as financial distress.
 */
export function assessProfitabilityRisk(
  intelligence: FinancialIntelligenceOutput,
): CategoryRiskAssessment<RiskLevel> {
  const presentMetrics = intelligence.financialMetrics.filter(
    (m) => !m.isMissingPeriod && m.profitLakhs !== null,
  );

  if (presentMetrics.length === 0) {
    return {
      category: 'profitability',
      riskLevel: 'insufficient_data',
      summary: 'No valid profit records are available to assess profitability risk.',
      supportingEvidence: [],
      relatedFinancialYears: [],
      sourceFilingIds: [],
      anomalyReferences: [],
      m1IssueReferences: [],
      limitations: ['Insufficient financial years with reported profit figures.'],
    };
  }

  const lossMetrics = presentMetrics.filter((m) => m.isLossYear === true);
  const profitableMetrics = presentMetrics.filter((m) => m.profitLakhs! > 0);
  const negativeMargins = intelligence.profitMargins.filter(
    (m) => m.classification === 'negative_margin',
  );
  const lowMargins = intelligence.profitMargins.filter(
    (m) => m.classification === 'low_margin',
  );
  const consecutiveLossStreaks = intelligence.financialTrends.profitTrend.consecutiveLossStreaks;
  const maxLossStreak = consecutiveLossStreaks.reduce(
    (max, streak) => Math.max(max, streak.length),
    0,
  );

  const lossRatio = lossMetrics.length / presentMetrics.length;
  const reliableProfitMoves = intelligence.profitGrowth.filter(
    (g) =>
      g.calculationStatus === 'calculated' &&
      g.previousFinancialYear !== null &&
      g.absoluteChangeLakhs !== null,
  );
  const deteriorationMoves = reliableProfitMoves.filter(
    (g) =>
      g.classification === 'profit_to_loss_transition' ||
      g.classification === 'loss_increased' ||
      g.classification === 'profit_decreased',
  );
  const recoveryEvents = intelligence.lossRecoveryEvents.filter(
    (e) =>
      e.eventType === 'loss_to_profit_recovery' ||
      e.eventType === 'recovery_after_consecutive_losses',
  );

  const suspectMetrics = presentMetrics.filter((m) => m.relatedIssueIds.length > 0);
  const profitAnomalies = intelligence.financialAnomalies.filter(
    (a) =>
      a.anomalyType === 'sharp_profit_deterioration' ||
      a.anomalyType === 'sudden_profit_increase' ||
      a.anomalyType === 'unexpected_loss' ||
      a.anomalyType === 'unusual_margin_change',
  );

  // Determine profitability risk level deterministically
  let riskLevel: RiskLevel;
  if (maxLossStreak >= 3 || (lossRatio >= 0.75 && presentMetrics.length >= 2)) {
    riskLevel = 'critical';
  } else if (
    maxLossStreak >= 2 ||
    (lossRatio >= 0.5 && presentMetrics.length >= 2) ||
    (lossMetrics.length >= 2 && profitableMetrics.length === 0)
  ) {
    riskLevel = 'high';
  } else if (
    lossMetrics.length >= 1 ||
    deteriorationMoves.length >= 1 ||
    (presentMetrics.length >= 2 && lowMargins.length === presentMetrics.length)
  ) {
    riskLevel = 'moderate';
  } else {
    riskLevel = 'low';
  }

  const supportingEvidence: string[] = [
    `Profitable years: ${profitableMetrics.length}/${presentMetrics.length} (${profitableMetrics.map((m) => m.financialYear).join(', ') || 'None'}).`,
    `Loss-making years (valid net losses): ${lossMetrics.length}/${presentMetrics.length} (${lossMetrics.map((m) => `${m.financialYear}: ${m.profitLakhs} lakhs`).join(', ') || 'None'}).`,
  ];

  if (negativeMargins.length > 0) {
    supportingEvidence.push(
      `Negative net profit margin year(s): ${negativeMargins.map((m) => `${m.financialYear} (${m.netProfitMarginPercent?.toFixed(2)}%)`).join(', ')}.`,
    );
  }
  if (consecutiveLossStreaks.length > 0) {
    supportingEvidence.push(
      `Consecutive loss streak(s): ${consecutiveLossStreaks.map((s) => s.join('–')).join(', ')}.`,
    );
  } else if (lossMetrics.length > 0) {
    supportingEvidence.push(
      'No consecutive multi-year loss streaks were observed across contiguous reporting periods.',
    );
  }
  if (recoveryEvents.length > 0) {
    supportingEvidence.push(
      `Observed consecutive-year recovery event(s): ${recoveryEvents.map((e) => `${e.financialYear} (${e.eventType})`).join(', ')}.`,
    );
  }
  if (deteriorationMoves.length > 0) {
    supportingEvidence.push(
      `Reliable profit deterioration period(s): ${deteriorationMoves.map((d) => `${d.financialYear} (${d.classification})`).join(', ')}.`,
    );
  }
  if (suspectMetrics.length > 0) {
    supportingEvidence.push(
      `Period(s) carrying unresolved data-quality warnings affecting profit interpretation: ${suspectMetrics.map((m) => `${m.financialYear} (${m.sourceFilingId}: ${m.relatedIssueIds.join(', ')})`).join(', ')}.`,
    );
  }

  const limitations: string[] = [];
  if (intelligence.metadata.coverage.missingYears.length > 0) {
    limitations.push(
      `Missing reporting year(s) (${intelligence.metadata.coverage.missingYears.join(', ')}) break consecutive profitability streaks and are not treated as zero or loss.`,
    );
  }
  for (const sm of suspectMetrics) {
    limitations.push(
      `FY ${sm.financialYear} (${sm.sourceFilingId}) carries unresolved M1 issue(s) (${sm.relatedIssueIds.join(', ')}); profit level and YoY comparisons involving this year require source verification.`,
    );
  }
  if (presentMetrics.length === 1) {
    limitations.push(
      'Only a single financial year is available; profitability consistency cannot be evaluated over time.',
    );
  }

  const summary =
    riskLevel === 'low'
      ? `Low profitability risk: positive profit reported across all ${presentMetrics.length} available financial year(s) with no loss streaks or deterioration trends.`
      : riskLevel === 'moderate'
        ? `Moderate profitability risk: ${profitableMetrics.length} of ${presentMetrics.length} available year(s) are profitable, but ${lossMetrics.length} valid loss year(s) and historical profitability swings indicate inconsistent earnings stability rather than persistent distress.`
        : riskLevel === 'high'
          ? `High profitability risk: repeated or consecutive losses (${lossMetrics.length}/${presentMetrics.length} available years; max streak ${maxLossStreak}) indicate elevated earnings pressure.`
          : `Critical profitability risk: persistent multi-year losses (${lossMetrics.length}/${presentMetrics.length} available years; max streak ${maxLossStreak}) dominate the reporting history.`;

  return {
    category: 'profitability',
    riskLevel,
    summary,
    supportingEvidence,
    relatedFinancialYears: presentMetrics.map((m) => m.financialYear),
    sourceFilingIds: [
      ...new Set(
        presentMetrics
          .map((m) => m.sourceFilingId)
          .filter((id): id is string => id !== null),
      ),
    ],
    anomalyReferences: profitAnomalies.map((a) => a.anomalyId),
    m1IssueReferences: [...new Set(suspectMetrics.flatMap((m) => m.relatedIssueIds))],
    limitations,
  };
}
