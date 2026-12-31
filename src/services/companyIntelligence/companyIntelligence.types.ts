import type { NormalizedFilingsOutput } from '../../types/filing.types.ts';
import type { FinancialSummaryOutput } from '../../types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type {
  EvidenceReliability,
  FinancialHealthClassification,
  FinancialRiskAssessmentOutput,
  RiskLevel,
} from '../../types/financialRisk.types.ts';
import type { DataQualityReport } from '../../types/quality.types.ts';

/** Input contract consuming validated M1, M2, and M3 outputs without modifying them. */
export interface CompanyIntelligenceInput {
  normalizedFilings: NormalizedFilingsOutput;
  financialSummary: FinancialSummaryOutput;
  qualityReport: DataQualityReport;
  financialIntelligence: FinancialIntelligenceOutput;
  riskAssessment: FinancialRiskAssessmentOutput;
}

/** Role an evidence record plays relative to a finding or narrative observation. */
export type EvidenceRole = 'supporting' | 'contradicting' | 'quality_flagged' | 'contextual';

/** Distinguishes directly source-reported filing values from M2-derived metrics. */
export type EvidenceValueOrigin = 'source_reported' | 'derived_from_m2' | 'missing';

/** Precision level of a citation — never fabricates page numbers or filing excerpts. */
export type CitationPrecision = 'normalized_filing_record' | 'missing_record';

/** Actual filing-level evidence reference derived solely from M1/M2/M3 outputs. */
export interface FilingEvidenceReference {
  evidenceId: string;
  filingId: string | null;
  financialYear: string | null;
  filingType: string | null;
  metricOrFieldName: string;
  valueOrigin: EvidenceValueOrigin;
  reportedValue: number | string | null;
  derivedValue: number | string | null;
  unit: string | null;
  normalizedValueLakhs: number | null;
  sourceRecordReference: string;
  citationPrecision: CitationPrecision;
  isPrimaryRecord: boolean;
  relatedObservationIds: string[];
  evidenceRole: EvidenceRole;
  note: string | null;
}

/** Structured, evidence-backed narrative observation with explicit qualifications. */
export interface NarrativeObservation {
  observationId: string;
  topic:
    | 'revenue_trend'
    | 'profit_movement'
    | 'margin_analysis'
    | 'recovery_or_deterioration'
    | 'missing_year_effect'
    | 'yoy_change';
  title: string;
  observation: string;
  explanation: string;
  financialYears: string[];
  metrics: Record<string, number | string | null>;
  supportingFilingIds: string[];
  evidenceIds: string[];
  reliabilityQualification: EvidenceReliability;
  reliabilityNote: string;
  dataQualityLimitations: string[];
}

/** Structured risk-category explanation reusing M3 classifications verbatim. */
export interface RiskCategoryExplanation {
  category:
    | 'profitability'
    | 'revenue_stability'
    | 'performance_deterioration'
    | 'financial_distress'
    | 'data_reliability'
    | 'reporting_disclosure';
  categoryDefinition: string;
  classification: string;
  ordinalScoreFromM3: number | null;
  effectiveWeightFromM3: number | null;
  weightedContributionFromM3: number | null;
  whyAssigned: string;
  contributingObservations: string[];
  supportingEvidenceIds: string[];
  supportingFilingIds: string[];
  m1IssueReferences: string[];
  affectedByDataQuality: boolean;
  limitations: string[];
}

/** Explanation of an observable M3 distress indicator (non-predictive). */
export interface DistressIndicatorExplanation {
  indicatorId: string;
  indicatorName: string;
  severity: string;
  explanation: string;
  financialYears: string[];
  supportingFilingIds: string[];
  supportingEvidenceIds: string[];
  m1IssueReferences: string[];
  caveat: string;
}

/** Dedicated narrative covering M1/M2/M3 data reliability and reporting constraints. */
export interface DataReliabilityNarrative {
  overallReliabilityClassification: string;
  summary: string;
  missingFinancialYears: Array<{
    financialYear: string;
    m1IssueId: string | null;
    explanation: string;
  }>;
  unresolvedUnitAnomalies: Array<{
    filingId: string;
    financialYear: string | null;
    m1IssueId: string;
    declaredUnit: string | null;
    declaredRevenue: number | string | null;
    declaredProfit: number | string | null;
    explanation: string;
  }>;
  revisedAndSupersededFilings: Array<{
    financialYear: string;
    primaryFilingId: string | null;
    supersededFilingIds: string[];
    m1IssueId: string | null;
    explanation: string;
  }>;
  exactDuplicatesResolved: Array<{
    filingId: string;
    canonicalRawIndex: number | null;
    archivedRawIndices: number[];
    m1IssueId: string | null;
    explanation: string;
  }>;
  ambiguousFilingGroups: Array<{
    financialYear: string;
    filingIds: string[];
    m1IssueId: string | null;
    explanation: string;
  }>;
  chronologyAnomalies: Array<{
    m1IssueId: string;
    affectedFilingIds: string[];
    explanation: string;
  }>;
  otherQualityObservations: Array<{
    m1IssueId: string;
    category: string;
    severity: string;
    explanation: string;
  }>;
  affectedComparisons: Array<{
    financialYear: string;
    comparisonType: 'revenueGrowth' | 'profitGrowth' | 'profitMargins';
    status: string;
    m1IssueIds: string[];
    reason: string;
  }>;
}

/** Executive summary strictly reusing M3 classifications and composite score. */
export interface ExecutiveSummary {
  companyName: string;
  reportingPeriodCovered: string;
  expectedYearsCount: number;
  availableYearsCount: number;
  missingYears: string[];
  overallFinancialHealthFromM3: FinancialHealthClassification;
  overallRiskClassificationFromM3: RiskLevel;
  compositeScoreFromM3: number | null;
  majorPositiveObservations: string[];
  majorNegativeObservations: string[];
  importantDataReliabilityWarnings: string[];
  keyEvidenceIds: string[];
  summaryText: string;
}

/** High-level factual financial overview section. */
export interface FinancialOverview {
  currency: 'INR';
  normalizedUnit: 'lakhs';
  totalCanonicalFilings: number;
  totalFinancialFilings: number;
  totalNonFinancialFilings: number;
  primaryAccountsYears: string[];
  missingAccountsYears: string[];
  yearlySnapshot: Array<{
    financialYear: string;
    filingId: string | null;
    originalUnit: string | null;
    revenueLakhs: number | null;
    profitLakhs: number | null;
    netProfitMarginPercent: number | null;
    calculationStatus: string;
    m1IssueIds: string[];
  }>;
}

/** Ordered human-readable structured report section. */
export interface ReportSection {
  sectionNumber: number;
  sectionId: string;
  title: string;
  summary: string;
  contentItems: string[];
  relatedObservationIds: string[];
  relatedEvidenceIds: string[];
  limitations: string[];
}

/** Complete primary M4 output written to src/data/processed/company-intelligence-report.json. */
export interface CompanyIntelligenceReport {
  company: {
    name: string;
    sourceNote: string | null;
    reportingPeriod: string;
    currency: 'INR';
    normalizedUnit: 'lakhs';
  };
  reportMetadata: {
    milestone: 'M4';
    reportVersion: string;
    generatedAt: string;
    deterministicEngine: true;
    usesLlm: false;
    sourceOutputs: {
      normalizedFilings: string;
      financialSummary: string;
      qualityReport: string;
      financialIntelligence: string;
      riskAssessment: string;
    };
    citationDisclaimer: string;
  };
  executiveSummary: ExecutiveSummary;
  financialOverview: FinancialOverview;
  performanceNarrative: {
    revenueTrends: NarrativeObservation[];
    profitMovements: NarrativeObservation[];
    profitabilityAndMargins: NarrativeObservation[];
    recoveryAndDeterioration: NarrativeObservation[];
    missingYearEffects: NarrativeObservation[];
    allObservations: NarrativeObservation[];
  };
  riskNarrative: {
    overallRiskClassification: RiskLevel;
    compositeScoreFromM3: number | null;
    overallExplanationFromM3: string;
    aggregationMethodologyFromM3: string;
    categories: RiskCategoryExplanation[];
    distressIndicators: DistressIndicatorExplanation[];
  };
  dataReliability: DataReliabilityNarrative;
  evidenceReferences: FilingEvidenceReference[];
  reportSections: ReportSection[];
  assessmentLimitations: {
    dataLimitations: string[];
    methodologyLimitations: string[];
    scopeRestrictions: string[];
    conclusionDisclaimer: string;
  };
}
