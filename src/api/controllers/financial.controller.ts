import { sendJsonSuccess } from '../middleware/response.helper.ts';
import { validateFinancialYearParam } from '../validators/query.validator.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { FinancialApiService } from '../../services/api/financialApiService.ts';

export function createFinancialController(financialService: FinancialApiService) {
  return {
    getOverview: async ({ res }: RouteContext) => {
      const data = await financialService.getOverview();
      sendJsonSuccess(res, data);
    },

    getTrends: async ({ res }: RouteContext) => {
      const data = await financialService.getTrends();
      sendJsonSuccess(res, data);
    },

    getMetricsByYear: async ({ res, params }: RouteContext) => {
      const fy = validateFinancialYearParam(params.financialYear ?? '');
      const data = await financialService.getMetricsByYear(fy);
      sendJsonSuccess(res, data);
    },
  };
}
