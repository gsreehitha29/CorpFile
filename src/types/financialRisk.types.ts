import type { FinancialSummaryOutput } from './financial.types.ts';
import type { FinancialIntelligenceOutput } from './financialIntelligence.types.ts';
import type { DataQualityReport } from './quality.types.ts';

/** Standard severity/risk level used across risk categories and overall assessment. */
export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical' | 'insufficient_data';

/** Specific classifications for revenue stability assessment. */
export type RevenueStabilityLevel =
  | 'stable'
  | 'moderately_volatile'
  | 'highly_volatile'
  | 'declining'
  | 'insufficient_data';

/** Specific classifications for data reliability assessment. */
export type DataReliabilityLevel =
  | 'high_reliability'
  | 'moderate_reliability'
  | 'low_reliability'
  | 'insufficient_data';

/** High-level cautious company financial health classification. */
export type FinancialHealthClassification =
  | 'strong'
  | 'moderate'
  | 'mixed_with_concerns'
  | 'weak'
  | 'insufficient_data';

/** Confidence / reliability label for individual events and evidence items. */
export type EvidenceReliability = 'high' | 'moderate' | 'low';

/** Distinguishes factual observations from inconsistencies and potential concerns. */
export type ReportingFindingNature =
  | 'confirmed_fact'
  | 'observed_data_inconsistency'
  | 'potential_reporting_concern';

/** Input contract for the M3 Financial Risk Intelligence Engine. */
export interface FinancialRiskInput {
  financialSummary: FinancialSummaryOutput;
  qualityReport: DataQualityReport;
  financialIntelligence: FinancialIntelligenceOutput;
}

/** Configurable risk weights and scoring thresholds (analytical defaults, not credit models). */
export interface RiskAggregationConfig {
  weights: {
    profitability: number;
    revenue_stability: number;
    performance_deterioration: number;
    financial_distress: number;
    data_reliability: number;
    reporting_disclosure: number;
  };
  levelScores: {
    low: number;
    moderate: number;
    high: number;
    critical: number;
  };
  overallBands: {
    lowUpperExclusive: number;
    moderateUpperExclusive: number;
    highUpperExclusive: number;
  };
}

/** Traceable reference linking a conclusion to filings, FYs, M2 metrics, and M1 issues. */
export interface EvidenceReference {
  referenceId: string;
  statement: string;
  financialYears: string[];
  filingIds: string[];
  m2MetricRefs: string[];
  m1IssueIds: string[];
  anomalyIds: string[];
  reliability: EvidenceReliability;
}

/** Generic structured risk assessment for a single risk category. */
export interface CategoryRiskAssessment<TLevel extends string = RiskLevel> {
  category:
    | 'profitability'
    | 'revenue_stability'
    | 'performance_deterioration'
    | 'financial_distress'
    | 'data_reliability'
    | 'reporting_disclosure';
  riskLevel: TLevel;
  summary: string;
  supportingEvidence: string[];
  relatedFinancialYears: string[];
  sourceFilingIds: string[];
  anomalyReferences: string[];
  m1IssueReferences: string[];
  limitations: string[];
  distinctions?: Array<{
    nature: ReportingFindingNature;
    statement: string;
    m1IssueIds: string[];
    filingIds: string[];
  }>;
}

/** Structured financial deterioration or recovery event derived from valid M2 comparisons. */
export interface DeteriorationEvent {
  eventId: string;
  financialYear: string;
  eventType:
    | 'revenue_decline'
    | 'profit_decline'
    | 'profit_to_loss_transition'
    | 'consecutive_loss'
    | 'margin_deterioration'
    | 'loss_to_profit_recovery';
  severity: Exclude<RiskLevel, 'insufficient_data'>;
  description: string;
  supportingFinancialMetrics: Record<string, number | string | null>;
  sourceFilingIds: string[];
  relatedAnomalyIds: string[];
  relatedM1IssueIds: string[];
  evidenceReliability: EvidenceReliability;
  /** Key used during aggregation to prevent double-counting overlapping conditions. */
  dedupKey: string;
}

/** Observable financial warning indicator (NOT proof of insolvency, default, or failure). */
export interface RiskIndicator {
  indicatorId: string;
  indicatorName: string;
  description: string;
  financialYear: string | null;
  relatedFinancialYears: string[];
  severity: Exclude<RiskLevel, 'insufficient_data'>;
  evidence: string;
  sourceFilingIds: string[];
  relatedAnomalyIds: string[];
  relatedM1IssueIds: string[];
  dataLimitations: string[];
  /** Key used during aggregation to prevent double-counting overlapping issues. */
  dedupKey: string;
}

/** Objective evidence-backed financial strength or weakness entry. */
export interface AssessmentPoint {
  pointId: string;
  title: string;
  description: string;
  financialYears: string[];
  sourceFilingIds: string[];
  m1IssueIds: string[];
  m2MetricRefs: string[];
  evidenceReliability: EvidenceReliability;
}

/** Contribution entry explaining one category's share in the aggregated risk classification. */
export interface ContributingRiskCategory {
  category:
    | 'profitability'
    | 'revenue_stability'
    | 'performance_deterioration'
    | 'financial_distress'
    | 'data_reliability'
    | 'reporting_disclosure';
  rawLevel: string;
  ordinalScore: number | null;
  configuredWeight: number;
  effectiveWeight: number;
  weightedContribution: number | null;
  includedInScore: boolean;
  rationale: string;
}

/** Transparent deterministic aggregation of the 6 category risk assessments. */
export interface OverallRiskAssessment {
  overallRiskClassification: RiskLevel;
  compositeScore: number | null;
  scoreScale: '0-100 (higher indicates greater observed risk; heuristic analytical scale, not a probability of default)';
  aggregationMethodology: string;
  uniqueEvidenceKeysCounted: number;
  overlappingIndicatorsExcluded: number;
  contributingCategories: ContributingRiskCategory[];
  explanation: string;
  limitations: string[];
}

/** Cautious, evidence-based company-level financial health assessment. */
export interface CompanyFinancialHealth {
  financialHealthClassification: FinancialHealthClassification;
  summary: string;
  strengths: AssessmentPoint[];
  weaknesses: AssessmentPoint[];
  majorConcerns: string[];
  supportingEvidence: string[];
  disclaimer: string;
}

/** Explicit data/methodology limitation carried into M3 outputs. */
export interface RiskLimitation {
  limitationId: string;
  category:
    | 'missing_financial_year'
    | 'unit_anomaly'
    | 'chronology_anomaly'
    | 'revised_filing'
    | 'duplicate_filing'
    | 'missing_disclosure'
    | 'methodology_scope';
  affectedFinancialYears: string[];
  affectedFilingIds: string[];
  relatedM1IssueId: string | null;
  description: string;
  impactOnAssessment: string;
}

/** Complete output written to src/data/processed/financial-risk-assessment.json. */
export interface FinancialRiskAssessmentOutput {
  metadata: {
    company: string;
    milestone: 'M3';
    assessmentMethodologyVersion: string;
    generatedAt: string;
    sourceOutputs: {
      financialSummary: string;
      qualityReport: string;
      financialIntelligence: string;
    };
    currency: 'INR';
    unit: 'lakhs';
  };
  riskAssessments: {
    profitability: CategoryRiskAssessment<RiskLevel>;
    revenue_stability: CategoryRiskAssessment<RevenueStabilityLevel>;
    performance_deterioration: CategoryRiskAssessment<RiskLevel>;
    financial_distress: CategoryRiskAssessment<RiskLevel>;
    data_reliability: CategoryRiskAssessment<DataReliabilityLevel>;
    reporting_disclosure: CategoryRiskAssessment<RiskLevel>;
  };
  riskIndicators: RiskIndicator[];
  deteriorationEvents: DeteriorationEvent[];
  financialStrengths: AssessmentPoint[];
  financialWeaknesses: AssessmentPoint[];
  overallRiskAssessment: OverallRiskAssessment;
  companyFinancialHealth: CompanyFinancialHealth;
  evidenceReferences: EvidenceReference[];
  limitations: RiskLimitation[];
}
