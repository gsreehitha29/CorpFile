import type { RouteDefinition } from '../types/api.types.ts';
import type { createFinancialController } from '../controllers/financial.controller.ts';

export function createFinancialRoutes(
  controller: ReturnType<typeof createFinancialController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/financial/overview', handler: controller.getOverview },
    { method: 'GET', pattern: '/api/v1/financial/trends', handler: controller.getTrends },
    {
      method: 'GET',
      pattern: '/api/v1/financial/metrics/:financialYear',
      handler: controller.getMetricsByYear,
    },
  ];
}
