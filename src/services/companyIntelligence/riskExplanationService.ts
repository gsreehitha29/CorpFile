import type { FinancialRiskAssessmentOutput } from '../../types/financialRisk.types.ts';
import type {
  DistressIndicatorExplanation,
  RiskCategoryExplanation,
} from './companyIntelligence.types.ts';
import type { EvidenceRegistry } from './evidenceTraceabilityService.ts';

const CATEGORY_DEFINITIONS: Record<RiskCategoryExplanation['category'], string> = {
  profitability:
    'Evaluates whether reported earnings show persistent losses, negative margins, deterioration, volatility, or inconsistent profitability across available reporting years.',
  revenue_stability:
    'Evaluates consistency and direction of valid consecutive-year revenue movements, separating reliable comparisons from periods affected by missing data or unresolved unit anomalies.',
  performance_deterioration:
    'Captures distinct historical periods of declining revenue, declining profit, profit-to-loss transitions, consecutive losses, or substantial margin compression across valid comparisons.',
  financial_distress:
    'Summarizes observable historical warning indicators (e.g., repeated losses or earnings swings). Indicators are NOT proof of insolvency, default, or business failure.',
  data_reliability:
    'Measures trustworthiness and completeness of the underlying filing dataset, drawing strictly from M1 validation and quality-report issues.',
  reporting_disclosure:
    'Identifies observed data inconsistencies and potential reporting gaps in available filings without claiming intentional concealment, regulatory breach, or fraud.',
};

/**
 * Explain every M3 risk classification and distress indicator using existing M3 outputs.
 * Strictly NEVER recalculates risk scores, weights, or category classifications.
 */
export function buildRiskNarrative(
  riskAssessment: FinancialRiskAssessmentOutput,
  registry: EvidenceRegistry,
): {
  overallRiskClassification: FinancialRiskAssessmentOutput['overallRiskAssessment']['overallRiskClassification'];
  compositeScoreFromM3: number | null;
  overallExplanationFromM3: string;
  aggregationMethodologyFromM3: string;
  categories: RiskCategoryExplanation[];
  distressIndicators: DistressIndicatorExplanation[];
} {
  const contribByCategory = new Map(
    riskAssessment.overallRiskAssessment.contributingCategories.map((c) => [c.category, c]),
  );

  const orderedCategories: Array<RiskCategoryExplanation['category']> = [
    'profitability',
    'revenue_stability',
    'performance_deterioration',
    'financial_distress',
    'data_reliability',
    'reporting_disclosure',
  ];

  const categories: RiskCategoryExplanation[] = orderedCategories.map((categoryKey) => {
    const assessment = riskAssessment.riskAssessments[categoryKey];
    const contrib = contribByCategory.get(categoryKey);
    const supportingEvidenceIds = [
      ...new Set(
        assessment.sourceFilingIds.flatMap((fid) =>
          registry
            .findIdsByFiling(fid)
            .filter((eid) => {
              const ref = registry.references.find((r) => r.evidenceId === eid);
              return ref !== undefined && (ref.isPrimaryRecord || categoryKey === 'reporting_disclosure' || categoryKey === 'data_reliability');
            }),
        ),
      ),
    ];

    return {
      category: categoryKey,
      categoryDefinition: CATEGORY_DEFINITIONS[categoryKey],
      classification: assessment.riskLevel,
      ordinalScoreFromM3: contrib?.ordinalScore ?? null,
      effectiveWeightFromM3: contrib?.effectiveWeight ?? null,
      weightedContributionFromM3: contrib?.weightedContribution ?? null,
      whyAssigned: assessment.summary,
      contributingObservations: [...assessment.supportingEvidence],
      supportingEvidenceIds,
      supportingFilingIds: [...assessment.sourceFilingIds],
      m1IssueReferences: [...assessment.m1IssueReferences],
      affectedByDataQuality:
        assessment.m1IssueReferences.some((id) =>
          assessment.limitations.some((lim) => lim.includes(id)),
        ) || assessment.limitations.some((lim) => /unresolved|missing/i.test(lim)),
      limitations: [...assessment.limitations],
    };
  });

  const distressIndicators: DistressIndicatorExplanation[] =
    riskAssessment.riskIndicators.map((ind) => {
      const supportingEvidenceIds = [
        ...new Set(
          ind.sourceFilingIds.flatMap((fid) =>
            registry.findIdsByFilingAndMetric(fid, ['revenue', 'profit', 'netProfitMarginPercent']),
          ),
        ),
      ];
      return {
        indicatorId: ind.indicatorId,
        indicatorName: ind.indicatorName,
        severity: ind.severity,
        explanation: `${ind.description} Supporting evidence: ${ind.evidence}.`,
        financialYears: [...ind.relatedFinancialYears],
        supportingFilingIds: [...ind.sourceFilingIds],
        supportingEvidenceIds,
        m1IssueReferences: [...ind.relatedM1IssueIds],
        caveat:
          ind.dataLimitations.length > 0
            ? ind.dataLimitations.join(' ')
            : 'Observable warning indicator only; not proof of insolvency, default, or future distress.',
      };
    });

  return {
    overallRiskClassification:
      riskAssessment.overallRiskAssessment.overallRiskClassification,
    compositeScoreFromM3: riskAssessment.overallRiskAssessment.compositeScore,
    overallExplanationFromM3: riskAssessment.overallRiskAssessment.explanation,
    aggregationMethodologyFromM3:
      riskAssessment.overallRiskAssessment.aggregationMethodology,
    categories,
    distressIndicators,
  };
}
