import type {
  FinancialUnit,
  NormalizedFinancialMetrics,
  RevisionInfo,
} from './financial.types.ts';
import type { RecordValidationStatus } from './quality.types.ts';

/** Supported source date formats recognized during normalization. */
export type DetectedDateFormat = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'UNKNOWN' | 'MISSING';

/** Structured output of parsing and validating a filing date. */
export interface DateNormalizationResult {
  originalValue: string | null;
  normalizedIsoDate: string | null;
  detectedFormat: DetectedDateFormat;
  isValid: boolean;
  error: string | null;
}

/** Known filing form categories present in the corporate filings schema. */
export type KnownFilingCategory =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director left'
  | 'Director joined';

export type FilingCategory = KnownFilingCategory | (string & {});

/** Common fields shared by all raw filing records. */
export interface BaseRawFiling {
  id?: string | null;
  form?: string | null;
  filed?: string | null;
  financial_year?: string | null;
  note?: string | null;
  [extraKey: string]: unknown;
}

export interface RawAccountsFiling extends BaseRawFiling {
  form: 'Accounts';
  unit?: string | null;
  revenue?: number | string | null;
  profit?: number | string | null;
}

export interface RawAnnualReturnFiling extends BaseRawFiling {
  form: 'Annual return';
  shareholders?: number | null;
}

export interface RawIncorporationFiling extends BaseRawFiling {
  form: 'Incorporation';
  directors?: string[] | null;
  capital_inr?: number | null;
}

export interface RawShareAllotmentFiling extends BaseRawFiling {
  form: 'Share allotment';
  shares?: number | null;
  raised_inr?: number | null;
}

export interface RawLoanFiling extends BaseRawFiling {
  form: 'Loan registered' | 'Loan repaid';
  lender?: string | null;
  amount_inr?: number | null;
}

export interface RawDirectorChangeFiling extends BaseRawFiling {
  form: 'Director left' | 'Director joined';
  name?: string | null;
}

export type RawFilingRecord =
  | RawAccountsFiling
  | RawAnnualReturnFiling
  | RawIncorporationFiling
  | RawShareAllotmentFiling
  | RawLoanFiling
  | RawDirectorChangeFiling
  | BaseRawFiling;

/** Root structure of the raw filings.json dataset. */
export interface RawFilingsDataset {
  note?: string;
  company: string;
  filings: RawFilingRecord[];
}

/** Source traceability metadata retained on every normalized filing. */
export interface SourceTraceability {
  rawRecordIndex: number;
  sourceFile: string;
  duplicateOfIndex: number | null;
  isCanonicalDuplicate: boolean;
  mergedSourceIndices: number[];
  originalRecord: RawFilingRecord;
}

/** Base fields on every normalized filing record. */
export interface NormalizedFilingBase {
  originalFilingId: string | null;
  filingCategory: FilingCategory | null;
  recordType: 'financial' | 'non_financial';
  originalFiledDate: string | null;
  normalizedFiledDate: string | null;
  dateValidation: DateNormalizationResult;
  financialYear: string | null;
  note: string | null;
  validationStatus: RecordValidationStatus;
  issueIds: string[];
  traceability: SourceTraceability;
}

/** Normalized financial statement filing (Accounts). */
export interface NormalizedFinancialFiling extends NormalizedFilingBase {
  recordType: 'financial';
  filingCategory: 'Accounts';
  originalFinancialUnit: string | null;
  parsedFinancialUnit: FinancialUnit | null;
  originalFinancialValues: {
    revenue: number | string | null;
    profit: number | string | null;
  };
  normalizedFinancials: NormalizedFinancialMetrics;
  revision: RevisionInfo;
}

/** Event-specific preserved attributes for non-financial filings. */
export interface NonFinancialEventDetails {
  directors?: string[] | null;
  capital_inr?: number | null;
  shareholders?: number | null;
  shares?: number | null;
  raised_inr?: number | null;
  lender?: string | null;
  amount_inr?: number | null;
  name?: string | null;
}

/** Normalized non-financial corporate filing record. */
export interface NormalizedNonFinancialFiling extends NormalizedFilingBase {
  recordType: 'non_financial';
  eventDetails: NonFinancialEventDetails;
}

export type NormalizedFilingRecord =
  | NormalizedFinancialFiling
  | NormalizedNonFinancialFiling;

/** Root output written to src/data/processed/normalized-filings.json. */
export interface NormalizedFilingsOutput {
  metadata: {
    company: string;
    sourceNote: string | null;
    sourceFile: string;
    totalRawRecords: number;
    uniqueFilingIds: number;
    canonicalRecordCount: number;
    duplicateRecordsRemovedFromCanonical: number;
    archivedExactDuplicateCount: number;
    financialRecordCount: number;
    nonFinancialRecordCount: number;
    normalizedUnit: 'lakhs';
    dateFormat: 'ISO-8601 (YYYY-MM-DD)';
  };
  /** Canonical normalized records (one per exact-duplicate group; all conflicts retained). */
  filings: NormalizedFilingRecord[];
  /** Original non-canonical exact duplicate records retained verbatim for full auditability. */
  archivedExactDuplicates: NormalizedFilingRecord[];
}
