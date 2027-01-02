import { ApiError } from '../../api/middleware/error.middleware.ts';
import type { CompanyDataSource } from './companyDataSource.ts';

export class ReportApiService {
  constructor(private readonly dataAccess: CompanyDataSource) {}

  public async getCompleteReport() {
    return this.dataAccess.getCompanyReport();
  }

  public async getSectionById(sectionId: string) {
    const report = await this.dataAccess.getCompanyReport();
    const match = report.reportSections.find((s) => s.sectionId === sectionId);

    if (!match) {
      throw new ApiError(
        404,
        'REPORT_SECTION_NOT_FOUND',
        `Report section "${sectionId}" was not found.`,
      );
    }

    return match;
  }
}
