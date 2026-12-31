import type { RouteDefinition } from '../types/api.types.ts';
import type { createEvidenceController } from '../controllers/evidence.controller.ts';

export function createEvidenceRoutes(
  controller: ReturnType<typeof createEvidenceController>,
): RouteDefinition[] {
  return [
    { method: 'GET', pattern: '/api/v1/evidence', handler: controller.listEvidence },
    {
      method: 'GET',
      pattern: '/api/v1/evidence/:evidenceId',
      handler: controller.getEvidenceById,
    },
  ];
}
