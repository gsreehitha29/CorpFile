import type { RouteDefinition } from '../types/api.types.ts';
import type { createFilingController } from '../controllers/filing.controller.ts';

export function createFilingRoutes(
  controller: ReturnType<typeof createFilingController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/filings', handler: controller.listFilings },
    { method: 'GET', pattern: '/api/v1/filings/:filingId', handler: controller.getFilingById },
  ];
}
