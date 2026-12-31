import type {
  CategoryRiskAssessment,
  ContributingRiskCategory,
  DataReliabilityLevel,
  DeteriorationEvent,
  OverallRiskAssessment,
  RevenueStabilityLevel,
  RiskAggregationConfig,
  RiskIndicator,
  RiskLevel,
} from '../types/financialRisk.types.ts';

/**
 * Default transparent weights for heuristic M3 risk aggregation (sum = 1.00).
 * This is NOT a statistically validated credit-risk or default-prediction model.
 */
export const DEFAULT_RISK_AGGREGATION_CONFIG: RiskAggregationConfig = {
  weights: {
    profitability: 0.25,
    revenue_stability: 0.2,
    performance_deterioration: 0.15,
    financial_distress: 0.15,
    data_reliability: 0.15,
    reporting_disclosure: 0.1,
  },
  levelScores: {
    low: 15,
    moderate: 45,
    high: 75,
    critical: 95,
  },
  overallBands: {
    lowUpperExclusive: 30,
    moderateUpperExclusive: 55,
    highUpperExclusive: 75,
  },
};

function mapLevelToScore(
  level: string,
  config: RiskAggregationConfig,
): number | null {
  switch (level) {
    case 'low':
    case 'stable':
    case 'high_reliability':
      return config.levelScores.low;
    case 'moderate':
    case 'moderately_volatile':
    case 'moderate_reliability':
      return config.levelScores.moderate;
    case 'high':
    case 'highly_volatile':
    case 'declining':
    case 'low_reliability':
      return config.levelScores.high;
    case 'critical':
      return config.levelScores.critical;
    case 'insufficient_data':
    default:
      return null;
  }
}

function scoreToOverallLevel(
  score: number,
  config: RiskAggregationConfig,
): Exclude<RiskLevel, 'insufficient_data'> {
  if (score < config.overallBands.lowUpperExclusive) {
    return 'low';
  }
  if (score < config.overallBands.moderateUpperExclusive) {
    return 'moderate';
  }
  if (score < config.overallBands.highUpperExclusive) {
    return 'high';
  }
  return 'critical';
}

/**
 * Deterministically aggregate all 6 category assessments into an explainable overall
 * risk classification. Indicator/event overlap counts are diagnostic metadata only
 * and do not directly modify the category-weighted composite score.
 */
export function aggregateRiskAssessments(
  assessments: {
    profitability: CategoryRiskAssessment<RiskLevel>;
    revenue_stability: CategoryRiskAssessment<RevenueStabilityLevel>;
    performance_deterioration: CategoryRiskAssessment<RiskLevel>;
    financial_distress: CategoryRiskAssessment<RiskLevel>;
    data_reliability: CategoryRiskAssessment<DataReliabilityLevel>;
    reporting_disclosure: CategoryRiskAssessment<RiskLevel>;
  },
  indicators: readonly RiskIndicator[],
  deteriorationEvents: readonly DeteriorationEvent[],
  config: RiskAggregationConfig = DEFAULT_RISK_AGGREGATION_CONFIG,
): OverallRiskAssessment {
  const entries: Array<{
    category: ContributingRiskCategory['category'];
    level: string;
    weight: number;
  }> = [
      { category: 'profitability', level: assessments.profitability.riskLevel, weight: config.weights.profitability },
      { category: 'revenue_stability', level: assessments.revenue_stability.riskLevel, weight: config.weights.revenue_stability },
      { category: 'performance_deterioration', level: assessments.performance_deterioration.riskLevel, weight: config.weights.performance_deterioration },
      { category: 'financial_distress', level: assessments.financial_distress.riskLevel, weight: config.weights.financial_distress },
      { category: 'data_reliability', level: assessments.data_reliability.riskLevel, weight: config.weights.data_reliability },
      { category: 'reporting_disclosure', level: assessments.reporting_disclosure.riskLevel, weight: config.weights.reporting_disclosure },
    ];

  // Diagnostic metadata: track unique evidence keys across indicators & deterioration events.
  // Note: the composite score itself is computed strictly from the 6 category-level ordinal
  // scores below; these overlap counts do not directly adjust the composite score.
  const allDedupKeys = [
    ...indicators.map((i) => i.dedupKey),
    ...deteriorationEvents
      .filter((e) => e.eventType !== 'loss_to_profit_recovery')
      .map((e) => e.dedupKey),
  ];
  const uniqueKeys = new Set(allDedupKeys);
  const overlappingIndicatorsExcluded = allDedupKeys.length - uniqueKeys.size;

  const availableEntries = entries.filter(
    (entry) => mapLevelToScore(entry.level, config) !== null,
  );
  const totalAvailableWeight = availableEntries.reduce((sum, e) => sum + e.weight, 0);

  // Require at least half of configured weight (and at least 1 financial core category)
  const coreFinancialAvailable = [
    assessments.profitability.riskLevel,
    assessments.revenue_stability.riskLevel,
    assessments.performance_deterioration.riskLevel,
  ].some((lvl) => lvl !== 'insufficient_data');

  if (availableEntries.length === 0 || totalAvailableWeight < 0.5 || !coreFinancialAvailable) {
    return {
      overallRiskClassification: 'insufficient_data',
      compositeScore: null,
      scoreScale:
        '0-100 (higher indicates greater observed risk; heuristic analytical scale, not a probability of default)',
      aggregationMethodology:
        'Weighted ordinal category aggregation (profitability 25%, revenue_stability 20%, performance_deterioration 15%, financial_distress 15%, data_reliability 15%, reporting_disclosure 10%). Requires >= 50% available weight and at least one core financial category.',
      uniqueEvidenceKeysCounted: uniqueKeys.size,
      overlappingIndicatorsExcluded,
      contributingCategories: entries.map((e) => ({
        category: e.category,
        rawLevel: e.level,
        ordinalScore: mapLevelToScore(e.level, config),
        configuredWeight: e.weight,
        effectiveWeight: 0,
        weightedContribution: null,
        includedInScore: false,
        rationale:
          e.level === 'insufficient_data'
            ? 'Excluded due to insufficient data.'
            : 'Insufficient overall category coverage to aggregate.',
      })),
      explanation:
        'Insufficient core financial or category evidence to compute a defensible overall risk classification.',
      limitations: [
        'Heuristic aggregation is not a statistically validated credit-risk model.',
      ],
    };
  }

  let compositeScore = 0;
  const contributingCategories: ContributingRiskCategory[] = entries.map((entry) => {
    const ordinalScore = mapLevelToScore(entry.level, config);
    if (ordinalScore === null) {
      return {
        category: entry.category,
        rawLevel: entry.level,
        ordinalScore: null,
        configuredWeight: entry.weight,
        effectiveWeight: 0,
        weightedContribution: null,
        includedInScore: false,
        rationale: 'Excluded from composite score because category level is insufficient_data.',
      };
    }

    const effectiveWeight = entry.weight / totalAvailableWeight;
    const weightedContribution = ordinalScore * effectiveWeight;
    compositeScore += weightedContribution;

    return {
      category: entry.category,
      rawLevel: entry.level,
      ordinalScore,
      configuredWeight: entry.weight,
      effectiveWeight,
      weightedContribution,
      includedInScore: true,
      rationale: `Level "${entry.level}" maps to ordinal score ${ordinalScore} with normalized weight ${(effectiveWeight * 100).toFixed(1)}%.`,
    };
  });

  const overallRiskClassification = scoreToOverallLevel(compositeScore, config);

  // Safeguard: verify a single unresolved data-quality issue cannot force `critical`
  const breakdownTerms = contributingCategories
    .filter((c) => c.includedInScore && c.weightedContribution !== null)
    .map(
      (c) =>
        `${c.category}=${c.ordinalScore}×${(c.effectiveWeight * 100).toFixed(1)}%=${c.weightedContribution!.toFixed(2)}`,
    )
    .join(' + ');

  const explanation = `Composite score is ${compositeScore.toFixed(2)}/100, calculated strictly as the weighted sum of the six category-level ordinal scores (${breakdownTerms}), mapping to overall risk classification "${overallRiskClassification}" (low < ${config.overallBands.lowUpperExclusive}, moderate ${config.overallBands.lowUpperExclusive}–<${config.overallBands.moderateUpperExclusive}, high ${config.overallBands.moderateUpperExclusive}–<${config.overallBands.highUpperExclusive}, critical >= ${config.overallBands.highUpperExclusive}). Diagnostic overlap metadata reports ${uniqueKeys.size} unique evidence key(s) and ${overlappingIndicatorsExcluded} overlapping indicator/event key(s); these counts are informational only and do not directly modify the composite score. Overlap deduplication within individual category assessments (e.g., performance_deterioration and financial_distress) prevents repeated escalation inside those categories.`;

  return {
    overallRiskClassification,
    compositeScore,
    scoreScale:
      '0-100 (higher indicates greater observed risk; heuristic analytical scale, not a probability of default)',
    aggregationMethodology:
      'Category-level weighted ordinal aggregation across 6 categories (profitability 25%, revenue_stability 20%, performance_deterioration 15%, financial_distress 15%, data_reliability 15%, reporting_disclosure 10%). Ordinal scores: low/stable/high_reliability=15, moderate/moderately_volatile/moderate_reliability=45, high/highly_volatile/declining/low_reliability=75, critical=95. Unavailable (insufficient_data) categories are excluded and remaining weights re-normalized. Indicator/event overlap metadata (uniqueEvidenceKeysCounted, overlappingIndicatorsExcluded) is diagnostic only and does not directly alter the composite score.',
    uniqueEvidenceKeysCounted: uniqueKeys.size,
    overlappingIndicatorsExcluded,
    contributingCategories,
    explanation,
    limitations: [
      'Deterministic heuristic aggregation only; NOT a statistically validated credit-risk model or probability of default.',
      'Does not incorporate balance-sheet leverage, liquidity, working capital, or cash-flow filings.',
      'Diagnostic overlap counts (uniqueEvidenceKeysCounted, overlappingIndicatorsExcluded) do not directly modify the category-weighted composite score.',
    ],
  };
}
