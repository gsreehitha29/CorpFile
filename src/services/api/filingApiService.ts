import { ApiError } from '../../api/middleware/error.middleware.ts';
import { paginate } from '../../api/middleware/response.helper.ts';
import type { FilingFilterParams } from '../../api/types/api.types.ts';
import type { NormalizedFilingRecord } from '../../types/filing.types.ts';
import type { DataAccessService } from './dataAccessService.ts';

function isPrimaryFiling(record: NormalizedFilingRecord): boolean {
  if (record.recordType === 'financial') {
    return record.revision.isPrimaryForYear;
  }
  return record.traceability.isCanonicalDuplicate;
}

function getRevisionStatus(record: NormalizedFilingRecord): string | null {
  return record.recordType === 'financial' ? record.revision.status : null;
}

function matchesSearchQuery(record: NormalizedFilingRecord, normalizedQuery: string): boolean {
  const candidates: string[] = [];
  if (record.originalFilingId) candidates.push(record.originalFilingId);
  if (record.filingCategory) candidates.push(record.filingCategory);
  if (record.financialYear) candidates.push(record.financialYear);
  if (record.note) candidates.push(record.note);
  if (record.normalizedFiledDate) candidates.push(record.normalizedFiledDate);

  if (record.recordType === 'non_financial') {
    const ev = record.eventDetails;
    if (Array.isArray(ev.directors)) {
      for (const dir of ev.directors) {
        if (typeof dir === 'string') candidates.push(dir);
      }
    }
    if (typeof ev.name === 'string') candidates.push(ev.name);
    if (typeof ev.lender === 'string') candidates.push(ev.lender);
  }

  const raw = record.traceability.originalRecord;
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.directors)) {
      for (const dir of raw.directors) {
        if (typeof dir === 'string') candidates.push(dir);
      }
    }
    if (typeof raw.name === 'string') candidates.push(raw.name);
    if (typeof raw.lender === 'string') candidates.push(raw.lender);
    if (typeof raw.form === 'string') candidates.push(raw.form);
  }

  return candidates.some((field) => field.toLowerCase().includes(normalizedQuery));
}

export class FilingApiService {
  constructor(private readonly dataAccess: DataAccessService) {}

  public async listFilings(filters: FilingFilterParams) {
    const normalized = await this.dataAccess.getNormalizedFilings();

    // Deterministic ordering preserved (normalizedFiledDate asc, then rawRecordIndex asc)
    let records = [...normalized.filings].sort((a, b) => {
      const dateA = a.normalizedFiledDate ?? '9999-99-99';
      const dateB = b.normalizedFiledDate ?? '9999-99-99';
      if (dateA !== dateB) return dateA < dateB ? -1 : 1;
      return a.traceability.rawRecordIndex - b.traceability.rawRecordIndex;
    });

    if (filters.q !== undefined && filters.q.trim() !== '') {
      const needle = filters.q.trim().toLowerCase();
      records = records.filter((r) => matchesSearchQuery(r, needle));
    }
    if (filters.financialYear !== undefined) {
      records = records.filter((r) => r.financialYear === filters.financialYear);
    }
    if (filters.filingType !== undefined) {
      const target = filters.filingType.toLowerCase();
      records = records.filter(
        (r) => (r.filingCategory ?? '').toLowerCase() === target,
      );
    }
    if (filters.recordType !== undefined) {
      records = records.filter((r) => r.recordType === filters.recordType);
    }
    if (filters.revisionStatus !== undefined) {
      records = records.filter((r) => getRevisionStatus(r) === filters.revisionStatus);
    }
    if (filters.isPrimary !== undefined) {
      records = records.filter((r) => isPrimaryFiling(r) === filters.isPrimary);
    }

    return paginate(records, filters.page, filters.limit);
  }

  public async getFilingById(filingId: string) {
    const normalized = await this.dataAccess.getNormalizedFilings();
    const target = filingId.trim().toLowerCase();
    const match = normalized.filings.find(
      (r) => (r.originalFilingId ?? '').toLowerCase() === target,
    );

    if (!match) {
      throw new ApiError(
        404,
        'FILING_NOT_FOUND',
        `Filing "${filingId}" was not found.`,
      );
    }

    return match;
  }
}
