import type { NormalizedFilingRecord } from '../../types/filing.types.ts';
import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type {
  FinancialHealthClassification,
  FinancialRiskAssessmentOutput,
  RiskLevel,
} from '../../types/financialRisk.types.ts';
import type {
  CompanyIntelligenceReport,
  ExecutiveSummary,
  FilingEvidenceReference,
  FinancialOverview,
  NarrativeObservation,
  ReportSection,
} from '../../services/companyIntelligence/companyIntelligence.types.ts';
import type {
  DataSourceHealthEntry,
  PaginatedResult,
} from '../../api/types/api.types.ts';

export type DashboardRoute =
  | 'overview'
  | 'financial'
  | 'risk'
  | 'timeline'
  | 'filings'
  | 'evidence'
  | 'report'
  | 'health';

export interface ApiHealthPayload {
  status: string;
  application: string;
  apiVersion: string;
  timestamp: string;
}

export interface DataHealthPayload {
  status: string;
  allHealthy: boolean;
  milestones: {
    M1: boolean;
    M2: boolean;
    M3: boolean;
    M4: boolean;
  };
  sources: DataSourceHealthEntry[];
}

export interface CompanyInfoPayload {
  companyName: string;
  reportingPeriod: string;
  currency: 'INR';
  normalizedUnit: 'lakhs';
  totalCanonicalFilings: number;
  availableFinancialYears: string[];
  missingFinancialYears: string[];
  financialHealthClassification: FinancialHealthClassification;
  overallRiskClassification: RiskLevel;
  compositeScore: number | null;
}

export interface FinancialTrendsPayload {
  revenueTrends: NarrativeObservation[];
  profitMovements: NarrativeObservation[];
  profitabilityAndMargins: NarrativeObservation[];
  recoveryAndDeterioration: NarrativeObservation[];
  missingYearEffects: NarrativeObservation[];
  m2FinancialTrends: FinancialIntelligenceOutput['financialTrends'];
}

export interface FinancialMetricByYearPayload {
  metric: FinancialIntelligenceOutput['financialMetrics'][number];
  revenueGrowth: FinancialIntelligenceOutput['revenueGrowth'][number] | null;
  profitGrowth: FinancialIntelligenceOutput['profitGrowth'][number] | null;
  profitMargin: FinancialIntelligenceOutput['profitMargins'][number] | null;
}

export interface RiskSummaryPayload {
  overallRiskClassification: RiskLevel;
  compositeScore: number | null;
  financialHealthClassification: FinancialHealthClassification;
  mainRiskObservations: string[];
  explanation: string;
  importantLimitations: FinancialRiskAssessmentOutput['limitations'];
}

export interface RiskCategoryItem {
  category: string;
  classification: string;
  ordinalScore: number | null;
  weight: number | null;
  weightedContribution: number | null;
  explanation: string;
  categoryDefinition: string;
  supportingEvidenceIds: string[];
  supportingFilingIds: string[];
  m1IssueReferences: string[];
  limitations: string[];
}

export interface RiskCategoriesPayload {
  overallRiskClassification: RiskLevel;
  compositeScore: number | null;
  categories: RiskCategoryItem[];
}

export interface FilingQueryOptions {
  q?: string;
  financialYear?: string;
  filingType?: string;
  recordType?: 'financial' | 'non_financial';
  revisionStatus?: string;
  isPrimary?: boolean;
  page?: number;
  limit?: number;
}

export interface EvidenceQueryOptions {
  filingId?: string;
  financialYear?: string;
  metric?: string;
  evidenceRole?: 'supporting' | 'contradicting' | 'quality_flagged' | 'contextual';
  valueOrigin?: 'source_reported' | 'derived_from_m2' | 'missing';
  isPrimaryRecord?: boolean;
  page?: number;
  limit?: number;
}

export type {
  CompanyIntelligenceReport,
  ExecutiveSummary,
  FilingEvidenceReference,
  FinancialOverview,
  FinancialRiskAssessmentOutput,
  NormalizedFilingRecord,
  PaginatedResult,
  ReportSection,
};
