import type { RouteDefinition } from '../types/api.types.ts';
import type { createCompanyController } from '../controllers/company.controller.ts';

export function createCompanyRoutes(
  controller: ReturnType<typeof createCompanyController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/company', handler: controller.getCompany },
    { method: 'GET', pattern: '/api/v1/company/summary', handler: controller.getSummary },
  ];
}
