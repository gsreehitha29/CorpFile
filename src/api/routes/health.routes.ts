import type { RouteDefinition } from '../types/api.types.ts';
import type { createHealthController } from '../controllers/health.controller.ts';

export function createHealthRoutes(
  controller: ReturnType<typeof createHealthController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/health', handler: controller.getHealth },
    { method: 'GET', pattern: '/api/v1/health/data', handler: controller.getDataHealth },
  ];
}
