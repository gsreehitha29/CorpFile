import type { RouteDefinition } from '../types/api.types.ts';
import type { createReportController } from '../controllers/report.controller.ts';

export function createReportRoutes(
  controller: ReturnType<typeof createReportController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/report', handler: controller.getCompleteReport },
    {
      method: 'GET',
      pattern: '/api/v1/report/pdf',
      handler: controller.downloadReportPdf,
    },
    {
      method: 'GET',
      pattern: '/api/v1/report/sections/:sectionId',
      handler: controller.getSectionById,
    },
  ];
}
