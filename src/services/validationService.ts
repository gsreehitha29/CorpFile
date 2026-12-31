import type {
  NormalizedFilingRecord,
  NormalizedFinancialFiling,
} from '../types/filing.types.ts';
import type { FinancialYearCoverage } from '../types/financial.types.ts';
import type {
  DataQualityReport,
  QualityIssue,
  RecordValidationStatus,
} from '../types/quality.types.ts';
import {
  expandFinancialYearRange,
  isValidFinancialYearFormat,
  parseFinancialYearStart,
} from '../utils/dateUtils.ts';
import { parseFilingIdNumber } from '../utils/filingUtils.ts';
import type { DeduplicationResult } from './deduplicationService.ts';
import type { RevisionAnalysisResult } from './revisionService.ts';

const PIPELINE_VERSION = '1.0.0-m1';

export interface ValidationInput {
  company: string;
  sourceNote: string | null;
  sourceFile: string;
  canonicalFilings: NormalizedFilingRecord[];
  archivedExactDuplicates: NormalizedFilingRecord[];
  deduplication: DeduplicationResult;
  revisions: RevisionAnalysisResult;
}

export interface ValidationResult {
  coverage: FinancialYearCoverage;
  report: DataQualityReport;
}

function createIssueFactory() {
  let counter = 1;
  return (params: Omit<QualityIssue, 'issueId'>): QualityIssue => {
    const issueId = `CF-${String(counter).padStart(3, '0')}`;
    counter += 1;
    return { issueId, ...params };
  };
}

function attachIssueToRecord(
  record: NormalizedFilingRecord,
  issueId: string,
): void {
  if (!record.issueIds.includes(issueId)) {
    record.issueIds.push(issueId);
  }
}

function monthDifference(fyEndYear: number, isoDate: string): number {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  // FY ends March 31 of fyEndYear (month 3)
  return (year - fyEndYear) * 12 + (month - 3);
}

/**
 * Run all data quality checks across normalized records, duplicates, and revisions.
 * Mutates `issueIds` and `validationStatus` on the passed normalized records and
 * returns explicit FY coverage metadata plus the structured DataQualityReport.
 */
export function validateFilingsAndBuildReport(
  input: ValidationInput,
): ValidationResult {
  const {
    company,
    sourceNote,
    sourceFile,
    canonicalFilings,
    archivedExactDuplicates,
    deduplication,
    revisions,
  } = input;

  const allRecordsByFilingId = new Map<string, NormalizedFilingRecord[]>();
  const allRecords = [...canonicalFilings, ...archivedExactDuplicates];
  for (const record of allRecords) {
    if (record.originalFilingId !== null) {
      const existing = allRecordsByFilingId.get(record.originalFilingId);
      if (existing) {
        existing.push(record);
      } else {
        allRecordsByFilingId.set(record.originalFilingId, [record]);
      }
    }
  }

  const createIssue = createIssueFactory();
  const issues: QualityIssue[] = [];

  const invalidDates: DataQualityReport['invalidDates'] = [];
  const missingFinancialValues: DataQualityReport['missingFinancialValues'] = [];
  const unitInconsistencies: DataQualityReport['unitInconsistencies'] = [];
  const chronologyAnomalies: DataQualityReport['chronologyAnomalies'] = [];

  // 1. Record exact duplicates
  for (const dup of deduplication.exactDuplicates) {
    const issue = createIssue({
      category: 'duplicate_exact',
      severity: 'Warning',
      resolutionStatus: 'resolved',
      affectedFilingIds: [dup.filingId],
      financialYear:
        allRecordsByFilingId.get(dup.filingId)?.[0]?.financialYear ?? null,
      description: dup.reason,
      originalValue: dup.rawRecordIndices.map((idx) => {
        const match = allRecords.find((r) => r.traceability.rawRecordIndex === idx);
        return match?.traceability.originalRecord ?? null;
      }),
      handlingMethod:
        'Retained one canonical record in the active normalized stream and archived all other original duplicate record(s) with full source index traceability to prevent double-counting.',
      affectsFinancialCalculations: false,
    });
    issues.push(issue);
    for (const record of allRecordsByFilingId.get(dup.filingId) ?? []) {
      attachIssueToRecord(record, issue.issueId);
    }
  }

  // 2. Record conflicting duplicates
  for (const conflict of deduplication.conflictingDuplicates) {
    const issue = createIssue({
      category: 'duplicate_conflict',
      severity: 'Critical',
      resolutionStatus: 'unresolved',
      affectedFilingIds: [conflict.filingId],
      financialYear: null,
      description: conflict.reason,
      originalValue: conflict.differingFields,
      handlingMethod:
        'All conflicting records were preserved in the normalized output without silent deletion. Manual adjudication is required.',
      affectsFinancialCalculations: true,
    });
    issues.push(issue);
    for (const record of allRecordsByFilingId.get(conflict.filingId) ?? []) {
      attachIssueToRecord(record, issue.issueId);
    }
  }

  // 3. Per-record field, date, type, and financial validations (canonical + archived)
  const sortedRecordsForChecks = [...allRecords].sort(
    (a, b) => a.traceability.rawRecordIndex - b.traceability.rawRecordIndex,
  );

  for (const record of sortedRecordsForChecks) {
    const idLabel = record.originalFilingId ?? `(row ${record.traceability.rawRecordIndex})`;
    const affectedIds = record.originalFilingId !== null ? [record.originalFilingId] : [idLabel];

    // Missing filing ID
    if (record.originalFilingId === null || record.originalFilingId.trim() === '') {
      const issue = createIssue({
        category: 'missing_field',
        severity: 'Critical',
        resolutionStatus: 'unresolved',
        affectedFilingIds: [idLabel],
        financialYear: record.financialYear,
        description: `Raw record at index ${record.traceability.rawRecordIndex} is missing a filing ID.`,
        originalValue: record.traceability.originalRecord.id ?? null,
        handlingMethod: 'Preserved record with originalFilingId set to null; excluded from ID-based deduplication.',
        affectsFinancialCalculations: record.recordType === 'financial',
      });
      issues.push(issue);
      attachIssueToRecord(record, issue.issueId);
    }

    // Missing or invalid filing date
    if (!record.dateValidation.isValid) {
      const isMissing = record.dateValidation.detectedFormat === 'MISSING';
      const issue = createIssue({
        category: isMissing ? 'missing_field' : 'invalid_date',
        severity: 'Critical',
        resolutionStatus: 'unresolved',
        affectedFilingIds: affectedIds,
        financialYear: record.financialYear,
        description: `Filing ${idLabel} has ${isMissing ? 'a missing' : 'an invalid'} filing date: ${record.dateValidation.error}`,
        originalValue: record.originalFiledDate,
        handlingMethod:
          'Preserved original date value verbatim and set normalizedFiledDate to null without silently correcting.',
        affectsFinancialCalculations: false,
      });
      issues.push(issue);
      attachIssueToRecord(record, issue.issueId);
      invalidDates.push({
        filingId: record.originalFilingId,
        rawRecordIndex: record.traceability.rawRecordIndex,
        originalValue: record.originalFiledDate,
        error: record.dateValidation.error,
      });
    } else if (record.dateValidation.detectedFormat === 'DD/MM/YYYY') {
      const issue = createIssue({
        category: 'date_format_normalized',
        severity: 'Informational',
        resolutionStatus: 'resolved',
        affectedFilingIds: affectedIds,
        financialYear: record.financialYear,
        description: `Filing ${idLabel} (raw index ${record.traceability.rawRecordIndex}) used DD/MM/YYYY date format ("${record.originalFiledDate}") and was normalized to ISO-8601 ("${record.normalizedFiledDate}").`,
        originalValue: record.originalFiledDate,
        handlingMethod: 'Parsed DD/MM/YYYY with strict calendar validation and converted to YYYY-MM-DD while retaining original value.',
        affectsFinancialCalculations: false,
      });
      issues.push(issue);
      attachIssueToRecord(record, issue.issueId);
    }

    // Validate financial year format when required or provided
    if (record.financialYear !== null) {
      if (!isValidFinancialYearFormat(record.financialYear)) {
        const issue = createIssue({
          category: 'invalid_financial_year_format',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Filing ${idLabel} has an invalid financial year format: "${record.financialYear}". Expected "YYYY-YY" with consecutive years.`,
          originalValue: record.financialYear,
          handlingMethod: 'Preserved original financial_year string without altering it.',
          affectsFinancialCalculations: record.recordType === 'financial',
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      }
    } else if (
      record.recordType === 'financial' ||
      record.filingCategory === 'Annual return'
    ) {
      const issue = createIssue({
        category: 'missing_field',
        severity: 'Critical',
        resolutionStatus: 'unresolved',
        affectedFilingIds: affectedIds,
        financialYear: null,
        description: `${record.filingCategory} filing ${idLabel} is missing a financial_year value.`,
        originalValue: null,
        handlingMethod: 'Preserved as null without inferring or fabricating a financial year.',
        affectsFinancialCalculations: record.recordType === 'financial',
      });
      issues.push(issue);
      attachIssueToRecord(record, issue.issueId);
    }

    // Financial-record-specific checks (only canonical records for aggregate notes to avoid double-reporting archived duplicates)
    if (record.recordType === 'financial' && record.traceability.isCanonicalDuplicate) {
      const missingFields: string[] = [];
      const rev = record.normalizedFinancials.revenue;
      const prof = record.normalizedFinancials.profit;

      if (record.originalFinancialUnit === null || record.originalFinancialUnit.trim() === '') {
        missingFields.push('unit');
        const issue = createIssue({
          category: 'missing_unit',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) is missing a financial unit.`,
          originalValue: record.originalFinancialUnit,
          handlingMethod: 'Unit not guessed; normalized revenue and profit values remain null.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
        unitInconsistencies.push({
          filingId: record.originalFilingId,
          financialYear: record.financialYear,
          originalUnit: record.originalFinancialUnit,
          reason: 'Financial unit is missing.',
        });
      } else if (record.parsedFinancialUnit === null) {
        const issue = createIssue({
          category: 'invalid_value',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) uses unsupported financial unit "${record.originalFinancialUnit}".`,
          originalValue: record.originalFinancialUnit,
          handlingMethod: 'Unit not guessed; normalized revenue and profit values remain null.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
        unitInconsistencies.push({
          filingId: record.originalFilingId,
          financialYear: record.financialYear,
          originalUnit: record.originalFinancialUnit,
          reason: `Unsupported financial unit "${record.originalFinancialUnit}".`,
        });
      } else if (record.parsedFinancialUnit !== 'lakhs') {
        const factorDesc =
          record.parsedFinancialUnit === 'rupees'
            ? 'divided by 100,000'
            : 'multiplied by 100';
        const issue = createIssue({
          category: 'unit_normalized',
          severity: 'Informational',
          resolutionStatus: 'resolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) reported values in "${record.parsedFinancialUnit}" and was normalized to INR lakhs (${factorDesc}) without intermediate rounding.`,
          originalValue: {
            unit: record.originalFinancialUnit,
            revenue: record.originalFinancialValues.revenue,
            profit: record.originalFinancialValues.profit,
          },
          handlingMethod: 'Converted numeric revenue and profit into INR lakhs while preserving original values and unit.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      }

      // Revenue check
      if (record.originalFinancialValues.revenue === null) {
        missingFields.push('revenue');
        const issue = createIssue({
          category: 'missing_field',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) is missing revenue.`,
          originalValue: null,
          handlingMethod: 'Left normalized revenue as null; never defaulted to zero.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      } else if (
        typeof record.originalFinancialValues.revenue !== 'number' ||
        !Number.isFinite(record.originalFinancialValues.revenue)
      ) {
        const isWrongType = typeof record.originalFinancialValues.revenue !== 'number';
        const issue = createIssue({
          category: isWrongType ? 'invalid_type' : 'invalid_value',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) has invalid revenue: ${rev.error}`,
          originalValue: record.originalFinancialValues.revenue,
          handlingMethod: 'Preserved original value and left normalized revenue as null.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      }

      // Profit check (negative profit is VALID!)
      if (record.originalFinancialValues.profit === null) {
        missingFields.push('profit');
        const issue = createIssue({
          category: 'missing_field',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) is missing profit.`,
          originalValue: null,
          handlingMethod: 'Left normalized profit as null; never defaulted to zero.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      } else if (
        typeof record.originalFinancialValues.profit !== 'number' ||
        !Number.isFinite(record.originalFinancialValues.profit)
      ) {
        const isWrongType = typeof record.originalFinancialValues.profit !== 'number';
        const issue = createIssue({
          category: isWrongType ? 'invalid_type' : 'invalid_value',
          severity: 'Critical',
          resolutionStatus: 'unresolved',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) has invalid profit: ${prof.error}`,
          originalValue: record.originalFinancialValues.profit,
          handlingMethod: 'Preserved original value and left normalized profit as null.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      } else if (prof.isValid && prof.normalizedValue !== null && prof.normalizedValue < 0) {
        const issue = createIssue({
          category: 'negative_profit_loss',
          severity: 'Informational',
          resolutionStatus: 'noted',
          affectedFilingIds: affectedIds,
          financialYear: record.financialYear,
          description: `Accounts filing ${idLabel} (FY ${record.financialYear ?? 'unknown'}) reports a net loss of ${prof.normalizedValue} INR lakhs (original: ${record.originalFinancialValues.profit} ${record.originalFinancialUnit ?? 'unknown unit'}). Negative profit is valid financial data.`,
          originalValue: record.originalFinancialValues.profit,
          handlingMethod: 'Retained negative profit as a valid loss; not classified as an error.',
          affectsFinancialCalculations: false,
        });
        issues.push(issue);
        attachIssueToRecord(record, issue.issueId);
      }

      if (missingFields.length > 0) {
        missingFinancialValues.push({
          filingId: record.originalFilingId,
          financialYear: record.financialYear,
          missingFields,
        });
      }

      // Check Accounts filing date relative to FY end
      if (record.financialYear && isValidFinancialYearFormat(record.financialYear) && record.normalizedFiledDate) {
        const fyStart = parseFinancialYearStart(record.financialYear);
        if (fyStart !== null) {
          const fyEndYear = fyStart + 1;
          const fyEndDate = `${fyEndYear}-03-31`;
          if (record.normalizedFiledDate < fyEndDate) {
            const issue = createIssue({
              category: 'chronology_anomaly',
              severity: 'Warning',
              resolutionStatus: 'unresolved',
              affectedFilingIds: affectedIds,
              financialYear: record.financialYear,
              description: `Accounts filing ${idLabel} for FY ${record.financialYear} is dated ${record.normalizedFiledDate}, before the financial year end (${fyEndDate}).`,
              originalValue: record.originalFiledDate,
              handlingMethod: 'Original filing date preserved without modification and flagged for review.',
              affectsFinancialCalculations: false,
            });
            issues.push(issue);
            attachIssueToRecord(record, issue.issueId);
            chronologyAnomalies.push({
              issueId: issue.issueId,
              affectedFilingIds: affectedIds,
              description: issue.description,
            });
          } else {
            const monthsAfterFyEnd = monthDifference(fyEndYear, record.normalizedFiledDate);
            if (monthsAfterFyEnd >= 9 && record.revision.status !== 'revised_primary') {
              const issue = createIssue({
                category: 'delayed_filing',
                severity: 'Informational',
                resolutionStatus: 'noted',
                affectedFilingIds: affectedIds,
                financialYear: record.financialYear,
                description: `Accounts filing ${idLabel} for FY ${record.financialYear} was filed on ${record.normalizedFiledDate} (~${monthsAfterFyEnd} months after FY end ${fyEndDate}, later than the typical Oct–Nov filing window).`,
                originalValue: record.originalFiledDate,
                handlingMethod: 'No change made; noted as a timeline observation.',
                affectsFinancialCalculations: false,
              });
              issues.push(issue);
              attachIssueToRecord(record, issue.issueId);
            }
          }
        }
      }
    }
  }

  // 4. Revision resolution issues
  for (const revGroup of revisions.groups) {
    if (revGroup.isAmbiguous) {
      const issue = createIssue({
        category: 'ambiguous_revision',
        severity: 'Warning',
        resolutionStatus: 'unresolved',
        affectedFilingIds: revGroup.filingIds,
        financialYear: revGroup.financialYear,
        description: revGroup.reason,
        originalValue: revGroup.filingIds,
        handlingMethod: 'All filings preserved; no primary record auto-selected until ambiguity is resolved.',
        affectsFinancialCalculations: true,
      });
      issues.push(issue);
      for (const fid of revGroup.filingIds) {
        for (const rec of allRecordsByFilingId.get(fid) ?? []) {
          attachIssueToRecord(rec, issue.issueId);
        }
      }
    } else {
      const primaryRec = revGroup.primaryFilingId
        ? (allRecordsByFilingId.get(revGroup.primaryFilingId)?.find(
            (r) => r.traceability.isCanonicalDuplicate,
          ) as NormalizedFinancialFiling | undefined)
        : undefined;
      const supersededDetails = revGroup.supersededFilingIds.map((fid) => {
        const rec = allRecordsByFilingId
          .get(fid)
          ?.find((r) => r.traceability.isCanonicalDuplicate) as
          | NormalizedFinancialFiling
          | undefined;
        return {
          filingId: fid,
          revenueLakhs: rec?.normalizedFinancials.revenue.normalizedValue ?? null,
          profitLakhs: rec?.normalizedFinancials.profit.normalizedValue ?? null,
        };
      });

      const issue = createIssue({
        category: 'revised_filing',
        severity: 'Informational',
        resolutionStatus: 'resolved',
        affectedFilingIds: revGroup.filingIds,
        financialYear: revGroup.financialYear,
        description: revGroup.reason,
        originalValue: supersededDetails,
        handlingMethod:
          'Selected the explicitly revised filing as the primary FY record in financial-summary.json while preserving original filing record(s) for auditability.',
        affectsFinancialCalculations: true,
      });
      issues.push(issue);
      for (const fid of revGroup.filingIds) {
        for (const rec of allRecordsByFilingId.get(fid) ?? []) {
          attachIssueToRecord(rec, issue.issueId);
        }
      }
      void primaryRec;
    }
  }

  // 5. Missing financial years (reporting period gaps)
  const validAccountsYears = [
    ...new Set(
      canonicalFilings
        .filter(
          (f): f is NormalizedFinancialFiling =>
            f.recordType === 'financial' &&
            f.financialYear !== null &&
            isValidFinancialYearFormat(f.financialYear),
        )
        .map((f) => f.financialYear as string),
    ),
  ].sort();

  const expectedYears = expandFinancialYearRange(validAccountsYears);
  const presentYearSet = new Set(validAccountsYears);
  const missingFinancialYears = expectedYears.filter((y) => !presentYearSet.has(y));

  for (const missingYear of missingFinancialYears) {
    const issue = createIssue({
      category: 'missing_financial_year',
      severity: 'Warning',
      resolutionStatus: 'unresolved',
      affectedFilingIds: [],
      financialYear: missingYear,
      description: `No Accounts filing is present for financial year ${missingYear} within the company's reporting range (${expectedYears[0]} to ${expectedYears[expectedYears.length - 1]}). A missing reporting year does not imply zero revenue or profit.`,
      originalValue: null,
      handlingMethod:
        'Explicitly recorded in reporting coverage metadata as a missing period. No revenue or profit values were fabricated or interpolated.',
      affectsFinancialCalculations: true,
    });
    issues.push(issue);
  }

  // Annual return coverage (informational)
  const annualReturnPresentYears = [
    ...new Set(
      canonicalFilings
        .filter(
          (f) =>
            f.filingCategory === 'Annual return' &&
            f.financialYear !== null &&
            isValidFinancialYearFormat(f.financialYear),
        )
        .map((f) => f.financialYear as string),
    ),
  ].sort();
  const annualReturnPresentSet = new Set(annualReturnPresentYears);
  const annualReturnMissingYears = expectedYears.filter(
    (y) => !annualReturnPresentSet.has(y),
  );

  if (annualReturnMissingYears.length > 0) {
    const issue = createIssue({
      category: 'missing_annual_return',
      severity: 'Informational',
      resolutionStatus: 'noted',
      affectedFilingIds: [],
      financialYear: null,
      description: `Annual return filings are absent for ${annualReturnMissingYears.length} financial year(s) within ${expectedYears[0]}–${expectedYears[expectedYears.length - 1]}: ${annualReturnMissingYears.join(', ')}.`,
      originalValue: annualReturnMissingYears,
      handlingMethod: 'Documented in financial year coverage metadata without inventing records.',
      affectsFinancialCalculations: false,
    });
    issues.push(issue);
  }

  // 6. Cross-year scale / suspected unit mislabeling check (data-driven, no hardcoded IDs)
  const primarySeries = [...revisions.primaryByFinancialYear.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, filing]) => filing);

  for (let i = 1; i < primarySeries.length - 1; i += 1) {
    const prev = primarySeries[i - 1];
    const curr = primarySeries[i];
    const next = primarySeries[i + 1];

    const prevRev = prev.normalizedFinancials.revenue.normalizedValue;
    const currRev = curr.normalizedFinancials.revenue.normalizedValue;
    const nextRev = next.normalizedFinancials.revenue.normalizedValue;

    if (
      curr.parsedFinancialUnit === 'lakhs' &&
      prevRev !== null &&
      currRev !== null &&
      nextRev !== null &&
      prevRev > 0 &&
      currRev > 0 &&
      nextRev > 0
    ) {
      const scaledIfCrores = currRev * 100;
      const isSharpDropBothSides = currRev < prevRev * 0.1 && currRev < nextRev * 0.1;
      const fitsIfCrores =
        scaledIfCrores >= Math.min(prevRev, nextRev) * 0.5 &&
        scaledIfCrores <= Math.max(prevRev, nextRev) * 2.0;

      if (isSharpDropBothSides && fitsIfCrores) {
        const idLabel = curr.originalFilingId ?? `(row ${curr.traceability.rawRecordIndex})`;
        const currProfit = curr.normalizedFinancials.profit.normalizedValue;
        const profitNote =
          currProfit !== null
            ? ` Profit shows the same ~100× scale shift (${currProfit} lakhs stated vs ${currProfit * 100} lakhs if denominated in crores, between ${prev.normalizedFinancials.profit.normalizedValue} and ${next.normalizedFinancials.profit.normalizedValue} lakhs).`
            : '';
        const issue = createIssue({
          category: 'unit_anomaly',
          severity: 'Warning',
          resolutionStatus: 'unresolved',
          affectedFilingIds: [idLabel],
          financialYear: curr.financialYear,
          description: `Suspected unit mislabeling in ${idLabel} (FY ${curr.financialYear}): stated unit is "lakhs" with revenue ${currRev} lakhs, which is <10% of both prior FY ${prev.financialYear} (${prevRev} lakhs) and following FY ${next.financialYear} (${nextRev} lakhs). If the underlying unit were crores, revenue would be ${scaledIfCrores} lakhs, fitting smoothly between adjacent years.${profitNote}`,
          originalValue: {
            unit: curr.originalFinancialUnit,
            revenue: curr.originalFinancialValues.revenue,
            profit: curr.originalFinancialValues.profit,
          },
          handlingMethod:
            'Normalized strictly using the declared source unit ("lakhs") with no silent correction. Flagged as a suspected unit anomaly requiring source verification.',
          affectsFinancialCalculations: true,
        });
        issues.push(issue);
        attachIssueToRecord(curr, issue.issueId);
        unitInconsistencies.push({
          filingId: curr.originalFilingId,
          financialYear: curr.financialYear,
          originalUnit: curr.originalFinancialUnit,
          reason: issue.description,
        });
      }
    }
  }

  // 7. Loan chronology anomaly detection (data-driven pairing on lender + amount_inr)
  const loanRegistrations = canonicalFilings.filter(
    (f) => f.filingCategory === 'Loan registered',
  );
  const loanRepayments = canonicalFilings.filter(
    (f) => f.filingCategory === 'Loan repaid',
  );

  for (const reg of loanRegistrations) {
    if (reg.recordType !== 'non_financial') continue;
    const regLender = (reg.eventDetails.lender ?? '').trim().toLowerCase();
    const regAmount = reg.eventDetails.amount_inr ?? null;

    for (const rep of loanRepayments) {
      if (rep.recordType !== 'non_financial') continue;
      const repLender = (rep.eventDetails.lender ?? '').trim().toLowerCase();
      const repAmount = rep.eventDetails.amount_inr ?? null;

      if (regLender !== '' && regLender === repLender && regAmount !== null && regAmount === repAmount) {
        if (
          reg.normalizedFiledDate !== null &&
          rep.normalizedFiledDate !== null &&
          rep.normalizedFiledDate < reg.normalizedFiledDate
        ) {
          const regId = reg.originalFilingId ?? `(row ${reg.traceability.rawRecordIndex})`;
          const repId = rep.originalFilingId ?? `(row ${rep.traceability.rawRecordIndex})`;
          const regNum = parseFilingIdNumber(reg.originalFilingId);
          const repNum = parseFilingIdNumber(rep.originalFilingId);
          const idSequenceNote =
            regNum !== null && repNum !== null && repNum > regNum
              ? ` Notably, filing ID ${repId} is numerically later than ${regId}, further suggesting the repayment date may be erroneous or back-dated in the source.`
              : '';

          const issue = createIssue({
            category: 'chronology_anomaly',
            severity: 'Warning',
            resolutionStatus: 'unresolved',
            affectedFilingIds: [regId, repId],
            financialYear: null,
            description: `Loan repaid (${repId}, filed ${rep.originalFiledDate}) precedes Loan registered (${regId}, filed ${reg.originalFiledDate}) for lender "${reg.eventDetails.lender}" and amount ${regAmount} INR.${idSequenceNote}`,
            originalValue: {
              loanRegistered: { id: regId, filed: reg.originalFiledDate },
              loanRepaid: { id: repId, filed: rep.originalFiledDate },
              lender: reg.eventDetails.lender,
              amount_inr: regAmount,
            },
            handlingMethod:
              'Preserved both original filing dates without modification. Flagged as a chronology anomaly for source document review.',
            affectsFinancialCalculations: false,
          });
          issues.push(issue);
          attachIssueToRecord(reg, issue.issueId);
          attachIssueToRecord(rep, issue.issueId);
          chronologyAnomalies.push({
            issueId: issue.issueId,
            affectedFilingIds: [regId, repId],
            description: issue.description,
          });
        }
      }
    }
  }

  // 8. Compute per-record validationStatus from linked issue severities
  const issueById = new Map<string, QualityIssue>();
  for (const issue of issues) {
    issueById.set(issue.issueId, issue);
  }

  for (const record of allRecords) {
    const linked = record.issueIds
      .map((id) => issueById.get(id))
      .filter((i): i is QualityIssue => i !== undefined);

    let status: RecordValidationStatus = 'valid';
    if (linked.some((i) => i.severity === 'Critical')) {
      status = 'invalid';
    } else if (linked.some((i) => i.severity === 'Warning')) {
      status = 'valid_with_warnings';
    }
    record.validationStatus = status;
  }

  const critical = issues.filter((i) => i.severity === 'Critical');
  const warnings = issues.filter((i) => i.severity === 'Warning');
  const informational = issues.filter((i) => i.severity === 'Informational');

  const resolved = issues.filter((i) => i.resolutionStatus === 'resolved');
  const unresolved = issues.filter((i) => i.resolutionStatus === 'unresolved');
  const noted = issues.filter((i) => i.resolutionStatus === 'noted');

  const selectedPrimaryAccounts = [...revisions.primaryByFinancialYear.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([fy, f]) => ({
      financialYear: fy,
      filingId: f.originalFilingId,
      revenueLakhs: f.normalizedFinancials.revenue.normalizedValue,
      profitLakhs: f.normalizedFinancials.profit.normalizedValue,
      revisionStatus: f.revision.status,
    }));

  const duplicateRecordsDetected =
    deduplication.exactDuplicates.reduce(
      (sum, d) => sum + d.duplicateRawRecordIndices.length,
      0,
    ) +
    deduplication.conflictingDuplicates.reduce(
      (sum, c) => sum + (c.rawRecordIndices.length - 1),
      0,
    );

  const report: DataQualityReport = {
    metadata: {
      company,
      sourceFile,
      sourceNote,
      pipelineVersion: PIPELINE_VERSION,
    },
    statistics: {
      totalRawRecords: deduplication.totalRawRecords,
      uniqueFilingIds: deduplication.uniqueFilingIds,
      duplicateRecordsDetected,
      exactDuplicateGroups: deduplication.exactDuplicates.length,
      conflictingDuplicateGroups: deduplication.conflictingDuplicates.length,
      revisedFilingGroups: revisions.groups.filter((g) => !g.isAmbiguous).length,
      ambiguousRevisionGroups: revisions.groups.filter((g) => g.isAmbiguous).length,
      selectedPrimaryAccountsCount: selectedPrimaryAccounts.length,
      missingFinancialYearsCount: missingFinancialYears.length,
      invalidDatesCount: invalidDates.length,
      missingFinancialValuesCount: missingFinancialValues.length,
      unitInconsistenciesCount: unitInconsistencies.length,
      chronologyAnomaliesCount: chronologyAnomalies.length,
      validationErrorsCount: critical.length,
      warningsCount: warnings.length,
      informationalCount: informational.length,
      resolvedIssuesCount: resolved.length,
      unresolvedIssuesCount: unresolved.length,
      notedIssuesCount: noted.length,
    },
    duplicates: {
      exactDuplicates: deduplication.exactDuplicates,
      conflictingDuplicateIds: deduplication.conflictingDuplicates,
    },
    revisions: {
      groups: revisions.groups,
      selectedPrimaryAccounts,
    },
    missingFinancialYears,
    invalidDates,
    missingFinancialValues,
    unitInconsistencies,
    chronologyAnomalies,
    issues: {
      critical,
      warnings,
      informational,
      all: issues,
    },
    issueBreakdownByStatus: {
      resolved,
      unresolved,
      noted,
    },
    processingSummary: {
      status:
        critical.length > 0
          ? 'completed_with_errors'
          : warnings.length > 0
            ? 'completed_with_warnings'
            : 'completed_clean',
      canonicalRecordsProduced: canonicalFilings.length,
      financialYearsCovered: validAccountsYears,
      missingFinancialYears,
      allOriginalRecordsPreserved: true,
      noValuesFabricated: true,
      noDatesSilentlyModified: true,
    },
  };

  return {
    coverage: {
      expectedYears,
      presentYears: validAccountsYears,
      missingYears: missingFinancialYears,
      annualReturnPresentYears,
      annualReturnMissingYears,
    },
    report,
  };
}
