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
    const match = normalized.filings.find(
      (r) => r.originalFilingId === filingId,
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
