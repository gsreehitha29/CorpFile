import { sendJsonSuccess } from '../middleware/response.helper.ts';
import { validateSafeIdentifier } from '../validators/query.validator.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { ReportApiService } from '../../services/api/reportApiService.ts';

export function createReportController(reportService: ReportApiService) {
  return {
    getCompleteReport: async ({ res }: RouteContext) => {
      const data = await reportService.getCompleteReport();
      sendJsonSuccess(res, data);
    },

    getSectionById: async ({ res, params }: RouteContext) => {
      const sectionId = validateSafeIdentifier(params.sectionId ?? '', 'sectionId');
      const data = await reportService.getSectionById(sectionId);
      sendJsonSuccess(res, data);
    },
  };
}
