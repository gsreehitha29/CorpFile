import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type {
  CategoryRiskAssessment,
  RevenueStabilityLevel,
} from '../types/financialRisk.types.ts';
import { areConsecutiveFinancialYears } from './financialMetrics.ts';

/**
 * Assess revenue stability using valid M2 YoY revenue comparisons.
 * Strictly separates reliable comparisons from comparisons distorted by unresolved
 * M1 unit anomalies (such as CF-011) or missing financial years.
 */
export function assessRevenueStabilityRisk(
  intelligence: FinancialIntelligenceOutput,
): CategoryRiskAssessment<RevenueStabilityLevel> {
  const presentRevenueYears = intelligence.financialMetrics.filter(
    (m) => !m.isMissingPeriod && m.revenueLakhs !== null,
  );
  const reliableComparisons = intelligence.revenueGrowth.filter(
    (g) => g.calculationStatus === 'calculated' && g.growthPercentage !== null,
  );
  const suspectComparisons = intelligence.revenueGrowth.filter(
    (g) => g.calculationStatus === 'affected_by_data_quality_issue',
  );
  const missingGapComparisons = intelligence.revenueGrowth.filter(
    (g) => g.calculationStatus === 'not_available',
  );

  if (presentRevenueYears.length < 2 || reliableComparisons.length === 0) {
    const limitations: string[] = [
      'Fewer than two reliable consecutive revenue comparisons are available.',
    ];
    if (intelligence.metadata.coverage.missingYears.length > 0) {
      limitations.push(
        `Missing financial year(s): ${intelligence.metadata.coverage.missingYears.join(', ')}.`,
      );
    }
    if (suspectComparisons.length > 0) {
      limitations.push(
        `Data-quality-affected comparisons excluded from core stability scoring: ${suspectComparisons.map((c) => c.financialYear).join(', ')}.`,
      );
    }
    return {
      category: 'revenue_stability',
      riskLevel: 'insufficient_data',
      summary:
        'Insufficient reliable consecutive revenue comparisons to classify revenue stability.',
      supportingEvidence: presentRevenueYears.map(
        (m) => `FY ${m.financialYear} reported revenue: ${m.revenueLakhs} INR lakhs (${m.sourceFilingId}).`,
      ),
      relatedFinancialYears: presentRevenueYears.map((m) => m.financialYear),
      sourceFilingIds: [
        ...new Set(
          presentRevenueYears
            .map((m) => m.sourceFilingId)
            .filter((id): id is string => id !== null),
        ),
      ],
      anomalyReferences: [],
      m1IssueReferences: [...new Set(suspectComparisons.flatMap((c) => c.relatedIssueIds))],
      limitations,
    };
  }

  const reliableDeclines = reliableComparisons.filter((g) => g.growthPercentage! < 0);
  const reliableGrowths = reliableComparisons.filter((g) => g.growthPercentage! > 0);
  const reliableSevereDeclines = reliableComparisons.filter(
    (g) => g.growthPercentage! <= -30,
  );

  // Count direction reversals strictly between chronologically adjacent, valid
  // consecutive-year YoY comparisons. Gaps, unavailable periods, and data-quality-affected
  // comparisons break adjacency and reset the previous direction. Movements within ±5%
  // remain neutral and do not trigger or flip direction.
  const orderedGrowth = [...intelligence.revenueGrowth].sort((a, b) =>
    a.financialYear.localeCompare(b.financialYear),
  );
  let reliableDirectionFlips = 0;
  let lastValidDirection: -1 | 1 | null = null;
  let lastValidFy: string | null = null;

  for (const comparison of orderedGrowth) {
    const isReliableConsecutive =
      comparison.calculationStatus === 'calculated' &&
      comparison.growthPercentage !== null &&
      comparison.previousFinancialYear !== null &&
      areConsecutiveFinancialYears(comparison.previousFinancialYear, comparison.financialYear);

    if (!isReliableConsecutive) {
      lastValidDirection = null;
      lastValidFy = null;
      continue;
    }

    if (
      lastValidFy !== null &&
      !areConsecutiveFinancialYears(lastValidFy, comparison.financialYear)
    ) {
      lastValidDirection = null;
    }

    const growthPct = comparison.growthPercentage!;
    if (Math.abs(growthPct) <= 5) {
      // Neutral movement within ±5%: advance lastValidFy without creating a reversal.
      lastValidFy = comparison.financialYear;
      continue;
    }

    const currentDirection: -1 | 1 = growthPct > 0 ? 1 : -1;
    if (lastValidDirection !== null && currentDirection !== lastValidDirection) {
      reliableDirectionFlips += 1;
    }
    lastValidDirection = currentDirection;
    lastValidFy = comparison.financialYear;
  }

  let riskLevel: RevenueStabilityLevel;
  if (
    reliableDeclines.length === reliableComparisons.length ||
    (reliableDeclines.length > reliableGrowths.length && reliableSevereDeclines.length >= 1)
  ) {
    riskLevel = 'declining';
  } else if (reliableSevereDeclines.length >= 1 || reliableDirectionFlips >= 2) {
    riskLevel = 'highly_volatile';
  } else if (reliableDirectionFlips === 1 || reliableDeclines.length >= 1) {
    riskLevel = 'moderately_volatile';
  } else {
    riskLevel = 'stable';
  }

  const revenueAnomalies = intelligence.financialAnomalies.filter(
    (a) =>
      a.anomalyType === 'sudden_revenue_decline' ||
      a.anomalyType === 'sudden_revenue_increase' ||
      a.anomalyType === 'unusual_revenue_fluctuation' ||
      a.anomalyType === 'scale_consistency_anomaly',
  );

  const supportingEvidence: string[] = [
    `Reliable consecutive YoY comparisons (${reliableComparisons.length}): ${reliableComparisons.map((g) => `${g.financialYear}: ${g.growthPercentage! >= 0 ? '+' : ''}${g.growthPercentage!.toFixed(2)}%`).join(', ')}.`,
    `Reliable direction reversals: ${reliableDirectionFlips}; reliable decline years: ${reliableDeclines.length}; reliable severe declines (<= -30%): ${reliableSevereDeclines.length}.`,
  ];

  if (suspectComparisons.length > 0) {
    supportingEvidence.push(
      `Unreliable comparisons flagged separately (NOT treated as confirmed business contraction or recovery): ${suspectComparisons.map((c) => `${c.financialYear} (${c.growthPercentage !== null ? `${c.growthPercentage >= 0 ? '+' : ''}${c.growthPercentage.toFixed(2)}%` : 'null'}, M1 issue: ${c.relatedIssueIds.join(', ')})`).join('; ')}.`,
    );
  }
  if (missingGapComparisons.length > 0) {
    supportingEvidence.push(
      `Unavailable comparison periods due to missing reporting data: ${missingGapComparisons.map((c) => c.financialYear).join(', ')}.`,
    );
  }

  const limitations: string[] = [];
  if (intelligence.metadata.coverage.missingYears.length > 0) {
    limitations.push(
      `Missing FY ${intelligence.metadata.coverage.missingYears.join(', ')} prevents ordinary YoY comparison across the gap; no values were fabricated.`,
    );
  }
  if (suspectComparisons.length > 0) {
    const issueIds = [...new Set(suspectComparisons.flatMap((c) => c.relatedIssueIds))];
    limitations.push(
      `Unresolved M1 issue(s) (${issueIds.join(', ')}) affect ${suspectComparisons.map((c) => c.financialYear).join(', ')}. Apparent sharp decline/rebound movements in those periods cannot be interpreted as confirmed operational deterioration or recovery.`,
    );
  }

  const summary =
    riskLevel === 'stable'
      ? `Stable revenue across ${reliableComparisons.length} reliable consecutive YoY comparison(s) with no declines or reversals.${suspectComparisons.length > 0 ? ' However, unresolved data-quality warnings affect additional period(s) and limit full-period certainty.' : ''}`
      : riskLevel === 'moderately_volatile'
        ? `Moderately volatile revenue based on reliable consecutive YoY comparisons (${reliableComparisons.length} evaluated, ${reliableDirectionFlips} direction reversal, ${reliableDeclines.length} mild decline).${suspectComparisons.length > 0 ? ` Extreme swings in ${suspectComparisons.map((c) => c.financialYear).join(', ')} are excluded from confirmed volatility because they are affected by unresolved M1 quality issue(s).` : ''}`
        : riskLevel === 'highly_volatile'
          ? `Highly volatile revenue across reliable consecutive YoY comparisons (${reliableDirectionFlips} reversals, ${reliableSevereDeclines.length} severe decline(s)).`
          : `Declining revenue trend observed across reliable consecutive YoY comparisons (${reliableDeclines.length}/${reliableComparisons.length} periods declining).`;

  return {
    category: 'revenue_stability',
    riskLevel,
    summary,
    supportingEvidence,
    relatedFinancialYears: [
      ...new Set(
        [...reliableComparisons, ...suspectComparisons].map((c) => c.financialYear),
      ),
    ].sort(),
    sourceFilingIds: [
      ...new Set(
        presentRevenueYears
          .map((m) => m.sourceFilingId)
          .filter((id): id is string => id !== null),
      ),
    ],
    anomalyReferences: revenueAnomalies.map((a) => a.anomalyId),
    m1IssueReferences: [...new Set(suspectComparisons.flatMap((c) => c.relatedIssueIds))],
    limitations,
  };
}
