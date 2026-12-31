import { sendJsonSuccess } from '../middleware/response.helper.ts';
import {
  validateFilingFilters,
  validateSafeIdentifier,
} from '../validators/query.validator.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { FilingApiService } from '../../services/api/filingApiService.ts';

export function createFilingController(filingService: FilingApiService) {
  return {
    listFilings: async ({ res, url }: RouteContext) => {
      const filters = validateFilingFilters(url.searchParams);
      const data = await filingService.listFilings(filters);
      sendJsonSuccess(res, data);
    },

    getFilingById: async ({ res, params }: RouteContext) => {
      const filingId = validateSafeIdentifier(params.filingId ?? '', 'filingId');
      const data = await filingService.getFilingById(filingId);
      sendJsonSuccess(res, data);
    },
  };
}
