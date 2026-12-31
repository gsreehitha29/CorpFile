import type {
  NormalizedFilingRecord,
  NormalizedFilingsOutput,
  NormalizedFinancialFiling,
  NormalizedNonFinancialFiling,
  RawFilingRecord,
  RawFilingsDataset,
} from '../types/filing.types.ts';
import type {
  FinancialSummaryOutput,
  FinancialSummaryRecord,
  RevisionInfo,
} from '../types/financial.types.ts';
import type { DataQualityReport } from '../types/quality.types.ts';
import {
  normalizeFinancialMetrics,
  parseFinancialUnit,
  TARGET_FINANCIAL_UNIT,
} from '../utils/currencyUtils.ts';
import { compareIsoDates, normalizeDate } from '../utils/dateUtils.ts';
import {
  cloneRawRecord,
  extractNonFinancialEventDetails,
  extractNoteString,
  hasExplicitRevisionIndicator,
  isAccountsFiling,
} from '../utils/filingUtils.ts';
import { detectDuplicates } from './deduplicationService.ts';
import { resolveRevisions } from './revisionService.ts';
import { validateFilingsAndBuildReport } from './validationService.ts';

export interface PipelineOutput {
  normalizedFilings: NormalizedFilingsOutput;
  financialSummary: FinancialSummaryOutput;
  qualityReport: DataQualityReport;
}

function defaultRevisionInfo(note: string | null): RevisionInfo {
  const explicit = hasExplicitRevisionIndicator(note);
  return {
    status: 'single',
    isPrimaryForYear: false,
    hasExplicitRevisionIndicator: explicit,
    revisionIndicatorText: explicit ? note : null,
    supersededByFilingId: null,
    supersedesFilingIds: [],
    selectionReason: 'Archived exact duplicate record; not eligible for primary year selection.',
  };
}

function transformRawRecord(
  raw: RawFilingRecord,
  rawRecordIndex: number,
  sourceFile: string,
  isCanonicalDuplicate: boolean,
  duplicateOfIndex: number | null,
  mergedSourceIndices: number[],
): NormalizedFilingRecord {
  const originalFilingId =
    typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : null;
  const filingCategory =
    typeof raw.form === 'string' && raw.form.trim() !== '' ? raw.form.trim() : null;
  const originalFiledDate =
    raw.filed === null || raw.filed === undefined
      ? null
      : typeof raw.filed === 'string'
        ? raw.filed
        : String(raw.filed);
  const dateValidation = normalizeDate(raw.filed);
  const financialYear =
    typeof raw.financial_year === 'string' && raw.financial_year.trim() !== ''
      ? raw.financial_year.trim()
      : null;
  const note = extractNoteString(raw);

  const base = {
    originalFilingId,
    filingCategory,
    originalFiledDate,
    normalizedFiledDate: dateValidation.normalizedIsoDate,
    dateValidation,
    financialYear,
    note,
    validationStatus: 'valid' as const,
    issueIds: [] as string[],
    traceability: {
      rawRecordIndex,
      sourceFile,
      duplicateOfIndex,
      isCanonicalDuplicate,
      mergedSourceIndices,
      originalRecord: cloneRawRecord(raw),
    },
  };

  if (isAccountsFiling(raw)) {
    const originalFinancialUnit =
      raw.unit === null || raw.unit === undefined
        ? null
        : typeof raw.unit === 'string'
          ? raw.unit
          : String(raw.unit);
    const parsedUnit = parseFinancialUnit(raw.unit);
    const rawRev =
      raw.revenue === null || raw.revenue === undefined
        ? null
        : typeof raw.revenue === 'number' || typeof raw.revenue === 'string'
          ? raw.revenue
          : String(raw.revenue);
    const rawProf =
      raw.profit === null || raw.profit === undefined
        ? null
        : typeof raw.profit === 'number' || typeof raw.profit === 'string'
          ? raw.profit
          : String(raw.profit);

    const financialRecord: NormalizedFinancialFiling = {
      ...base,
      recordType: 'financial',
      filingCategory: 'Accounts',
      originalFinancialUnit,
      parsedFinancialUnit: parsedUnit.unit,
      originalFinancialValues: {
        revenue: rawRev,
        profit: rawProf,
      },
      normalizedFinancials: normalizeFinancialMetrics(raw.revenue, raw.profit, raw.unit),
      revision: defaultRevisionInfo(note),
    };
    return financialRecord;
  }

  const nonFinancialRecord: NormalizedNonFinancialFiling = {
    ...base,
    recordType: 'non_financial',
    eventDetails: extractNonFinancialEventDetails(raw),
  };
  return nonFinancialRecord;
}

/**
 * Pure, deterministic end-to-end M1 data processing pipeline.
 * Independent of React and filesystem I/O.
 */
export function processFilingsDataset(
  dataset: RawFilingsDataset,
  sourceFile = 'public/data/filings.json',
): PipelineOutput {
  const sourceNote = dataset.note ?? null;
  const deduplication = detectDuplicates(dataset.filings);

  const canonicalFilings: NormalizedFilingRecord[] = [];
  const archivedExactDuplicates: NormalizedFilingRecord[] = [];

  for (let i = 0; i < dataset.filings.length; i += 1) {
    const isCanonical = deduplication.canonicalIndices.has(i);
    const duplicateOf = deduplication.duplicateOfIndexMap.get(i) ?? null;
    const mergedIndices = deduplication.mergedIndicesMap.get(i) ?? [i];

    const normalized = transformRawRecord(
      dataset.filings[i],
      i,
      sourceFile,
      isCanonical,
      duplicateOf,
      mergedIndices,
    );

    if (isCanonical) {
      canonicalFilings.push(normalized);
    } else {
      archivedExactDuplicates.push(normalized);
    }
  }

  // Sort canonical filings deterministically by normalized date (asc), then raw index (asc)
  canonicalFilings.sort((a, b) => {
    const dateCmp = compareIsoDates(a.normalizedFiledDate, b.normalizedFiledDate);
    if (dateCmp !== 0) return dateCmp;
    return a.traceability.rawRecordIndex - b.traceability.rawRecordIndex;
  });

  // Resolve revised Accounts filings across canonical records
  const canonicalFinancialFilings = canonicalFilings.filter(
    (f): f is NormalizedFinancialFiling => f.recordType === 'financial',
  );
  const revisions = resolveRevisions(canonicalFinancialFilings);

  for (const fin of canonicalFinancialFilings) {
    const revInfo = revisions.revisionByRawIndex.get(fin.traceability.rawRecordIndex);
    if (revInfo) {
      fin.revision = revInfo;
    }
  }

  // Validate everything and build the DataQualityReport
  const { coverage, report } = validateFilingsAndBuildReport({
    company: dataset.company,
    sourceNote,
    sourceFile,
    canonicalFilings,
    archivedExactDuplicates,
    deduplication,
    revisions,
  });

  const financialRecordCount = canonicalFilings.filter(
    (f) => f.recordType === 'financial',
  ).length;
  const nonFinancialRecordCount = canonicalFilings.length - financialRecordCount;

  const normalizedFilings: NormalizedFilingsOutput = {
    metadata: {
      company: dataset.company,
      sourceNote,
      sourceFile,
      totalRawRecords: dataset.filings.length,
      uniqueFilingIds: deduplication.uniqueFilingIds,
      canonicalRecordCount: canonicalFilings.length,
      duplicateRecordsRemovedFromCanonical: archivedExactDuplicates.length,
      archivedExactDuplicateCount: archivedExactDuplicates.length,
      financialRecordCount,
      nonFinancialRecordCount,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      dateFormat: 'ISO-8601 (YYYY-MM-DD)',
    },
    filings: canonicalFilings,
    archivedExactDuplicates,
  };

  // Build financial summary with one selected primary record per available FY
  const summary: FinancialSummaryRecord[] = [...revisions.primaryByFinancialYear.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([fy, f]) => {
      const profitLakhs = f.normalizedFinancials.profit.normalizedValue;
      return {
        financialYear: fy,
        sourceFilingId: f.originalFilingId,
        filedDate: f.normalizedFiledDate,
        originalFiledDate: f.originalFiledDate,
        revenueLakhs: f.normalizedFinancials.revenue.normalizedValue,
        profitLakhs,
        normalizedUnit: TARGET_FINANCIAL_UNIT,
        originalFinancialUnit: f.originalFinancialUnit,
        originalRevenue: f.originalFinancialValues.revenue,
        originalProfit: f.originalFinancialValues.profit,
        revisionStatus: f.revision.status,
        supersededFilingIds: f.revision.supersedesFilingIds,
        validationStatus: f.validationStatus,
        issueIds: [...f.issueIds],
        isLossYear: profitLakhs === null ? null : profitLakhs < 0,
      };
    });

  const financialSummary: FinancialSummaryOutput = {
    metadata: {
      company: dataset.company,
      sourceFile,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      totalPrimaryYears: summary.length,
      totalMissingYears: coverage.missingYears.length,
    },
    coverage,
    summary,
  };

  return {
    normalizedFilings,
    financialSummary,
    qualityReport: report,
  };
}
