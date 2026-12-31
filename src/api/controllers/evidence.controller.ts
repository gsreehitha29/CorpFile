import { sendJsonSuccess } from '../middleware/response.helper.ts';
import {
  validateEvidenceFilters,
  validateSafeIdentifier,
} from '../validators/query.validator.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { EvidenceApiService } from '../../services/api/evidenceApiService.ts';

export function createEvidenceController(evidenceService: EvidenceApiService) {
  return {
    listEvidence: async ({ res, url }: RouteContext) => {
      const filters = validateEvidenceFilters(url.searchParams);
      const data = await evidenceService.listEvidence(filters);
      sendJsonSuccess(res, data);
    },

    getEvidenceById: async ({ res, params }: RouteContext) => {
      const evidenceId = validateSafeIdentifier(params.evidenceId ?? '', 'evidenceId');
      const data = await evidenceService.getEvidenceById(evidenceId);
      sendJsonSuccess(res, data);
    },
  };
}
