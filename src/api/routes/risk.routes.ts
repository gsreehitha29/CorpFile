import type { RouteDefinition } from '../types/api.types.ts';
import type { createRiskController } from '../controllers/risk.controller.ts';

export function createRiskRoutes(
  controller: ReturnType<typeof createRiskController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/risk/assessment', handler: controller.getAssessment },
    { method: 'GET', pattern: '/api/v1/risk/summary', handler: controller.getSummary },
    { method: 'GET', pattern: '/api/v1/risk/categories', handler: controller.getCategories },
  ];
}
