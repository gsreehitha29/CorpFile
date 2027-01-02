import { ApiError } from '../../api/middleware/error.middleware.ts';
import { paginate } from '../../api/middleware/response.helper.ts';
import type { EvidenceFilterParams } from '../../api/types/api.types.ts';
import type { CompanyDataSource } from './companyDataSource.ts';

export class EvidenceApiService {
  constructor(private readonly dataAccess: CompanyDataSource) {}

  public async listEvidence(filters: EvidenceFilterParams) {
    const report = await this.dataAccess.getCompanyReport();

    // Deterministic ordering by evidenceId ascending
    let items = [...report.evidenceReferences].sort((a, b) =>
      a.evidenceId.localeCompare(b.evidenceId),
    );

    if (filters.filingId !== undefined) {
      items = items.filter((e) => e.filingId === filters.filingId);
    }
    if (filters.financialYear !== undefined) {
      items = items.filter((e) => e.financialYear === filters.financialYear);
    }
    if (filters.metric !== undefined) {
      const target = filters.metric.toLowerCase();
      items = items.filter((e) => e.metricOrFieldName.toLowerCase() === target);
    }
    if (filters.evidenceRole !== undefined) {
      items = items.filter((e) => e.evidenceRole === filters.evidenceRole);
    }
    if (filters.valueOrigin !== undefined) {
      items = items.filter((e) => e.valueOrigin === filters.valueOrigin);
    }
    if (filters.isPrimaryRecord !== undefined) {
      items = items.filter((e) => e.isPrimaryRecord === filters.isPrimaryRecord);
    }

    return paginate(items, filters.page, filters.limit);
  }

  public async getEvidenceById(evidenceId: string) {
    const report = await this.dataAccess.getCompanyReport();
    const match = report.evidenceReferences.find((e) => e.evidenceId === evidenceId);

    if (!match) {
      throw new ApiError(
        404,
        'EVIDENCE_NOT_FOUND',
        `Evidence reference "${evidenceId}" was not found.`,
      );
    }

    return match;
  }
}
