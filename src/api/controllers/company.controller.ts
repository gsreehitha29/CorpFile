import { sendJsonSuccess } from '../middleware/response.helper.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { CompanyApiService } from '../../services/api/companyApiService.ts';

export function createCompanyController(companyService: CompanyApiService) {
  return {
    getCompany: async ({ res }: RouteContext) => {
      const data = await companyService.getCompanyInfo();
      sendJsonSuccess(res, data);
    },

    getSummary: async ({ res }: RouteContext) => {
      const data = await companyService.getExecutiveSummary();
      sendJsonSuccess(res, data);
    },
  };
}
