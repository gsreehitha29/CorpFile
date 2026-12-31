import { sendJsonSuccess } from '../middleware/response.helper.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { RiskApiService } from '../../services/api/riskApiService.ts';

export function createRiskController(riskService: RiskApiService) {
  return {
    getAssessment: async ({ res }: RouteContext) => {
      const data = await riskService.getAssessment();
      sendJsonSuccess(res, data);
    },

    getSummary: async ({ res }: RouteContext) => {
      const data = await riskService.getSummary();
      sendJsonSuccess(res, data);
    },

    getCategories: async ({ res }: RouteContext) => {
      const data = await riskService.getCategories();
      sendJsonSuccess(res, data);
    },
  };
}
