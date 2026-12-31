import type { RecordValidationStatus } from './quality.types.ts';

/** Supported source monetary units for Accounts filings. */
export type FinancialUnit = 'rupees' | 'lakhs' | 'crores';

/** Target standardized monetary unit across CorpFile. */
export type NormalizedUnit = 'lakhs';

/** Traceable monetary value retaining original and normalized representations. */
export interface NormalizedMonetaryValue {
  originalValue: number | string | null;
  originalUnit: string | null;
  normalizedValue: number | null;
  normalizedUnit: NormalizedUnit;
  conversionFactor: number | null;
  isValid: boolean;
  error: string | null;
}

/** Combined revenue and profit metrics normalized to INR lakhs. */
export interface NormalizedFinancialMetrics {
  revenue: NormalizedMonetaryValue;
  profit: NormalizedMonetaryValue;
  unit: NormalizedUnit;
}

/** Status of an Accounts filing relative to other filings for the same FY. */
export type RevisionStatus =
  | 'single'
  | 'original'
  | 'revised_primary'
  | 'superseded_by_revision'
  | 'ambiguous';

/** Traceable revision metadata attached to financial filings. */
export interface RevisionInfo {
  status: RevisionStatus;
  isPrimaryForYear: boolean;
  hasExplicitRevisionIndicator: boolean;
  revisionIndicatorText: string | null;
  supersededByFilingId: string | null;
  supersedesFilingIds: string[];
  selectionReason: string;
}

/** One selected primary Accounts record per available financial year. */
export interface FinancialSummaryRecord {
  financialYear: string;
  sourceFilingId: string | null;
  filedDate: string | null;
  originalFiledDate: string | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  normalizedUnit: NormalizedUnit;
  originalFinancialUnit: string | null;
  originalRevenue: number | string | null;
  originalProfit: number | string | null;
  revisionStatus: RevisionStatus;
  supersededFilingIds: string[];
  validationStatus: RecordValidationStatus;
  issueIds: string[];
  isLossYear: boolean | null;
}

/** Explicit representation of reporting coverage across financial years. */
export interface FinancialYearCoverage {
  expectedYears: string[];
  presentYears: string[];
  missingYears: string[];
  annualReturnPresentYears: string[];
  annualReturnMissingYears: string[];
}

/** Root output written to src/data/processed/financial-summary.json. */
export interface FinancialSummaryOutput {
  metadata: {
    company: string;
    sourceFile: string;
    normalizedUnit: NormalizedUnit;
    totalPrimaryYears: number;
    totalMissingYears: number;
  };
  coverage: FinancialYearCoverage;
  summary: FinancialSummaryRecord[];
}
