import type {
  NormalizedFilingRecord,
  NormalizedFilingsOutput,
} from '../../types/filing.types.ts';
import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type { DataQualityReport } from '../../types/quality.types.ts';
import type {
  EvidenceRole,
  FilingEvidenceReference,
} from './companyIntelligence.types.ts';

export interface EvidenceRegistry {
  references: FilingEvidenceReference[];
  findIdsByFilingAndMetric: (
    filingId: string | null,
    metricNames?: readonly string[],
  ) => string[];
  findIdsByFiling: (filingId: string) => string[];
  findIdsByYear: (fy: string) => string[];
  linkObservation: (evidenceIds: readonly string[], observationId: string) => void;
}

function getSourceReference(record: NormalizedFilingRecord, isArchived: boolean): string {
  const collection = isArchived ? 'archivedExactDuplicates' : 'filings';
  return `normalized-filings.json:${collection}[rawRecordIndex=${record.traceability.rawRecordIndex}]`;
}

/**
 * Build a deterministic, filing-level evidence registry solely from actual M1/M2 records.
 * Never fabricates page numbers, filing sections, or missing document citations.
 * Superseded filings (e.g. S1166) are kept strictly as contextual non-primary references.
 */
export function buildEvidenceRegistry(
  normalizedFilings: NormalizedFilingsOutput,
  financialIntelligence: FinancialIntelligenceOutput,
  qualityReport: DataQualityReport,
): EvidenceRegistry {
  const references: FilingEvidenceReference[] = [];
  let counter = 1;
  const nextId = () => `EVD-${String(counter++).padStart(3, '0')}`;

  const canonicalById = new Map<string, NormalizedFilingRecord>();
  for (const rec of normalizedFilings.filings) {
    if (rec.originalFilingId !== null) {
      canonicalById.set(rec.originalFilingId, rec);
    }
  }

  const metricByYear = new Map(
    financialIntelligence.financialMetrics.map((m) => [m.financialYear, m]),
  );

  // Track which Accounts filings are primary for their FY
  const primaryFilingIds = new Set(
    financialIntelligence.financialMetrics
      .map((m) => m.sourceFilingId)
      .filter((id): id is string => id !== null),
  );

  // 1. Primary Accounts evidence (revenue, profit, netProfitMarginPercent) + missing FY placeholders
  for (const metric of financialIntelligence.financialMetrics) {
    const fy = metric.financialYear;

    if (metric.isMissingPeriod || metric.sourceFilingId === null) {
      const missingIssue = qualityReport.issues.all.find(
        (i) => i.category === 'missing_financial_year' && i.financialYear === fy,
      );
      references.push({
        evidenceId: nextId(),
        filingId: null,
        financialYear: fy,
        filingType: 'Accounts',
        metricOrFieldName: 'financial_year',
        valueOrigin: 'missing',
        reportedValue: null,
        derivedValue: null,
        unit: null,
        normalizedValueLakhs: null,
        sourceRecordReference: 'financial-summary.json:coverage.missingYears',
        citationPrecision: 'missing_record',
        isPrimaryRecord: false,
        relatedObservationIds: [],
        evidenceRole: 'contextual',
        note: `No Accounts filing exists for FY ${fy}${missingIssue ? ` (${missingIssue.issueId})` : ''}; values are missing, not zero.`,
      });
      continue;
    }

    const canonical = canonicalById.get(metric.sourceFilingId);
    if (!canonical || canonical.recordType !== 'financial') {
      continue;
    }

    const isSuspect = metric.relatedIssueIds.length > 0;
    const revRole: EvidenceRole = isSuspect ? 'quality_flagged' : 'supporting';
    const sourceRef = getSourceReference(canonical, false);

    // Revenue evidence (preserves original reported value + unit verbatim)
    references.push({
      evidenceId: nextId(),
      filingId: canonical.originalFilingId,
      financialYear: fy,
      filingType: canonical.filingCategory,
      metricOrFieldName: 'revenue',
      valueOrigin: 'source_reported',
      reportedValue: canonical.originalFinancialValues.revenue,
      derivedValue: null,
      unit: canonical.originalFinancialUnit,
      normalizedValueLakhs: canonical.normalizedFinancials.revenue.normalizedValue,
      sourceRecordReference: sourceRef,
      citationPrecision: 'normalized_filing_record',
      isPrimaryRecord: primaryFilingIds.has(canonical.originalFilingId ?? ''),
      relatedObservationIds: [],
      evidenceRole: revRole,
      note: isSuspect
        ? `Quality-flagged canonical filing subject to unresolved M1 issue(s): ${metric.relatedIssueIds.join(', ')}. Original reported value retained verbatim; requires source verification.`
        : 'Source-reported value from normalized filing record; no page-level citation available.',
    });

    // Profit evidence
    references.push({
      evidenceId: nextId(),
      filingId: canonical.originalFilingId,
      financialYear: fy,
      filingType: canonical.filingCategory,
      metricOrFieldName: 'profit',
      valueOrigin: 'source_reported',
      reportedValue: canonical.originalFinancialValues.profit,
      derivedValue: null,
      unit: canonical.originalFinancialUnit,
      normalizedValueLakhs: canonical.normalizedFinancials.profit.normalizedValue,
      sourceRecordReference: sourceRef,
      citationPrecision: 'normalized_filing_record',
      isPrimaryRecord: primaryFilingIds.has(canonical.originalFilingId ?? ''),
      relatedObservationIds: [],
      evidenceRole: revRole,
      note: isSuspect
        ? `Quality-flagged canonical filing subject to unresolved M1 issue(s): ${metric.relatedIssueIds.join(', ')}. Original reported value retained verbatim; requires source verification.`
        : canonical.normalizedFinancials.profit.normalizedValue !== null &&
            canonical.normalizedFinancials.profit.normalizedValue < 0
          ? 'Source-reported negative profit retained as valid net loss. Evidence based on normalized filing record.'
          : 'Source-reported value from normalized filing record; no page-level citation available.',
    });

    // Margin reference (explicitly marked derived_from_m2, never stored in reportedValue)
    if (metric.netProfitMarginPercent !== null) {
      references.push({
        evidenceId: nextId(),
        filingId: canonical.originalFilingId,
        financialYear: fy,
        filingType: canonical.filingCategory,
        metricOrFieldName: 'netProfitMarginPercent',
        valueOrigin: 'derived_from_m2',
        reportedValue: null,
        derivedValue: metric.netProfitMarginPercent,
        unit: 'percent',
        normalizedValueLakhs: null,
        sourceRecordReference: `financial-intelligence.json:profitMargins[${fy}] -> ${sourceRef}`,
        citationPrecision: 'normalized_filing_record',
        isPrimaryRecord: primaryFilingIds.has(canonical.originalFilingId ?? ''),
        relatedObservationIds: [],
        evidenceRole: revRole,
        note: isSuspect
          ? `Derived M2 metric (not directly reported by filing) sourced from quality-flagged canonical record carrying unresolved M1 issue(s): ${metric.relatedIssueIds.join(', ')}. Requires source verification.`
          : 'Derived M2 metric (not directly reported by filing) calculated from canonical normalized filing record; no page-level citation available.',
      });
    }
  }

  // 2. Contextual reference for superseded Accounts filings (NEVER marked primary!)
  for (const rec of normalizedFilings.filings) {
    if (
      rec.recordType === 'financial' &&
      rec.revision.status === 'superseded_by_revision'
    ) {
      references.push({
        evidenceId: nextId(),
        filingId: rec.originalFilingId,
        financialYear: rec.financialYear,
        filingType: rec.filingCategory,
        metricOrFieldName: 'revision_status',
        valueOrigin: 'source_reported',
        reportedValue: `superseded_by_${rec.revision.supersededByFilingId}`,
        derivedValue: null,
        unit: rec.originalFinancialUnit,
        normalizedValueLakhs: rec.normalizedFinancials.revenue.normalizedValue,
        sourceRecordReference: getSourceReference(rec, false),
        citationPrecision: 'normalized_filing_record',
        isPrimaryRecord: false,
        relatedObservationIds: [],
        evidenceRole: 'contextual',
        note: `Historical original filing preserved for auditability (revenue: ${rec.originalFinancialValues.revenue}, profit: ${rec.originalFinancialValues.profit} ${rec.originalFinancialUnit ?? ''}). Excluded from M2/M3 financial calculations.`,
      });
    }
  }

  // 3. Contextual reference for chronology anomaly filings (e.g., S1102 & S1190 for CF-012)
  for (const anomaly of qualityReport.chronologyAnomalies) {
    for (const fid of anomaly.affectedFilingIds) {
      const rec = canonicalById.get(fid);
      if (!rec) continue;
      references.push({
        evidenceId: nextId(),
        filingId: rec.originalFilingId,
        financialYear: rec.financialYear,
        filingType: rec.filingCategory,
        metricOrFieldName: 'filed',
        valueOrigin: 'source_reported',
        reportedValue: rec.originalFiledDate,
        derivedValue: null,
        unit: 'date',
        normalizedValueLakhs: null,
        sourceRecordReference: getSourceReference(rec, false),
        citationPrecision: 'normalized_filing_record',
        isPrimaryRecord: true,
        relatedObservationIds: [],
        evidenceRole: 'contextual',
        note: `Referenced in M1 chronology anomaly ${anomaly.issueId}. Filing date may not represent actual transaction date.`,
      });
    }
  }

  // 4. Contextual reference for archived exact duplicate records (e.g., S1081 index 6)
  for (const dup of normalizedFilings.archivedExactDuplicates) {
    references.push({
      evidenceId: nextId(),
      filingId: dup.originalFilingId,
      financialYear: dup.financialYear,
      filingType: dup.filingCategory,
      metricOrFieldName: 'filed',
      valueOrigin: 'source_reported',
      reportedValue: dup.originalFiledDate,
      derivedValue: null,
      unit: 'date',
      normalizedValueLakhs: null,
      sourceRecordReference: getSourceReference(dup, true),
      citationPrecision: 'normalized_filing_record',
      isPrimaryRecord: false,
      relatedObservationIds: [],
      evidenceRole: 'contextual',
      note: 'Archived exact duplicate record retained verbatim for auditability; excluded from financial aggregation.',
    });
  }

  void metricByYear;

  const findIdsByFilingAndMetric = (
    filingId: string | null,
    metricNames?: readonly string[],
  ): string[] =>
    references
      .filter((r) => {
        if (r.filingId !== filingId) return false;
        if (!r.isPrimaryRecord && r.filingId !== null && r.metricOrFieldName !== 'filed' && r.metricOrFieldName !== 'revision_status') {
          return false;
        }
        if (metricNames && !metricNames.includes(r.metricOrFieldName)) return false;
        return true;
      })
      .map((r) => r.evidenceId);

  const findIdsByFiling = (filingId: string): string[] =>
    references
      .filter((r) => r.filingId === filingId)
      .map((r) => r.evidenceId);

  const findIdsByYear = (fy: string): string[] =>
    references
      .filter((r) => r.financialYear === fy && (r.isPrimaryRecord || r.citationPrecision === 'missing_record'))
      .map((r) => r.evidenceId);

  const linkObservation = (
    evidenceIds: readonly string[],
    observationId: string,
  ): void => {
    const idSet = new Set(evidenceIds);
    for (const ref of references) {
      if (idSet.has(ref.evidenceId) && !ref.relatedObservationIds.includes(observationId)) {
        ref.relatedObservationIds.push(observationId);
      }
    }
  };

  return {
    references,
    findIdsByFilingAndMetric,
    findIdsByFiling,
    findIdsByYear,
    linkObservation,
  };
}
