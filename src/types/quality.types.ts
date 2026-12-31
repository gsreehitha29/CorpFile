/** Severity classification for data quality findings. */
export type IssueSeverity = 'Critical' | 'Warning' | 'Informational';

/** Lifecycle status of a detected data quality issue. */
export type IssueResolutionStatus = 'resolved' | 'unresolved' | 'noted';

/** Categories of data quality issues tracked by CorpFile. */
export type IssueCategory =
  | 'duplicate_exact'
  | 'duplicate_conflict'
  | 'revised_filing'
  | 'ambiguous_revision'
  | 'missing_financial_year'
  | 'missing_field'
  | 'missing_unit'
  | 'invalid_date'
  | 'date_format_normalized'
  | 'unit_normalized'
  | 'unit_anomaly'
  | 'invalid_value'
  | 'invalid_type'
  | 'invalid_financial_year_format'
  | 'chronology_anomaly'
  | 'delayed_filing'
  | 'missing_annual_return'
  | 'negative_profit_loss';

/** Validation status attached to each processed filing record. */
export type RecordValidationStatus = 'valid' | 'valid_with_warnings' | 'invalid';

/** Structured data quality issue entry. */
export interface QualityIssue {
  issueId: string;
  category: IssueCategory;
  severity: IssueSeverity;
  resolutionStatus: IssueResolutionStatus;
  affectedFilingIds: string[];
  financialYear: string | null;
  description: string;
  originalValue: unknown;
  handlingMethod: string;
  affectsFinancialCalculations: boolean;
}

/** Outcome of analyzing a group of records sharing the same filing ID. */
export type DuplicateGroupClassification = 'unique' | 'exact_duplicate' | 'conflicting_duplicate';

/** Traceable resolution record for duplicate filing IDs. */
export interface DuplicateResolution {
  filingId: string;
  classification: Exclude<DuplicateGroupClassification, 'unique'>;
  rawRecordIndices: number[];
  canonicalRawRecordIndex: number | null;
  duplicateRawRecordIndices: number[];
  differingFields: string[];
  reason: string;
  preservedAllRecords: true;
}

/** Traceable resolution record for multiple Accounts filings in the same FY. */
export interface RevisionResolution {
  financialYear: string;
  filingIds: string[];
  primaryFilingId: string | null;
  supersededFilingIds: string[];
  isAmbiguous: boolean;
  reason: string;
}

/** Complete machine-readable data quality report written to reports/data-quality-report.json. */
export interface DataQualityReport {
  metadata: {
    company: string;
    sourceFile: string;
    sourceNote: string | null;
    pipelineVersion: string;
  };
  statistics: {
    totalRawRecords: number;
    uniqueFilingIds: number;
    duplicateRecordsDetected: number;
    exactDuplicateGroups: number;
    conflictingDuplicateGroups: number;
    revisedFilingGroups: number;
    ambiguousRevisionGroups: number;
    selectedPrimaryAccountsCount: number;
    missingFinancialYearsCount: number;
    invalidDatesCount: number;
    missingFinancialValuesCount: number;
    unitInconsistenciesCount: number;
    chronologyAnomaliesCount: number;
    validationErrorsCount: number;
    warningsCount: number;
    informationalCount: number;
    resolvedIssuesCount: number;
    unresolvedIssuesCount: number;
    notedIssuesCount: number;
  };
  duplicates: {
    exactDuplicates: DuplicateResolution[];
    conflictingDuplicateIds: DuplicateResolution[];
  };
  revisions: {
    groups: RevisionResolution[];
    selectedPrimaryAccounts: Array<{
      financialYear: string;
      filingId: string | null;
      revenueLakhs: number | null;
      profitLakhs: number | null;
      revisionStatus: string;
    }>;
  };
  missingFinancialYears: string[];
  invalidDates: Array<{
    filingId: string | null;
    rawRecordIndex: number;
    originalValue: string | null;
    error: string | null;
  }>;
  missingFinancialValues: Array<{
    filingId: string | null;
    financialYear: string | null;
    missingFields: string[];
  }>;
  unitInconsistencies: Array<{
    filingId: string | null;
    financialYear: string | null;
    originalUnit: string | null;
    reason: string;
  }>;
  chronologyAnomalies: Array<{
    issueId: string;
    affectedFilingIds: string[];
    description: string;
  }>;
  issues: {
    critical: QualityIssue[];
    warnings: QualityIssue[];
    informational: QualityIssue[];
    all: QualityIssue[];
  };
  issueBreakdownByStatus: {
    resolved: QualityIssue[];
    unresolved: QualityIssue[];
    noted: QualityIssue[];
  };
  processingSummary: {
    status: 'completed_with_warnings' | 'completed_with_errors' | 'completed_clean';
    canonicalRecordsProduced: number;
    financialYearsCovered: string[];
    missingFinancialYears: string[];
    allOriginalRecordsPreserved: true;
    noValuesFabricated: true;
    noDatesSilentlyModified: true;
  };
}
