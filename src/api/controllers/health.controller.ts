import { sendJsonSuccess } from '../middleware/response.helper.ts';
import type { RouteContext } from '../types/api.types.ts';
import type { DataAccessService } from '../../services/api/dataAccessService.ts';

export function createHealthController(dataAccess: DataAccessService) {
  return {
    getHealth: ({ res }: RouteContext) => {
      sendJsonSuccess(res, {
        status: 'ok',
        application: 'CorpFile Company Intelligence API',
        apiVersion: '1.0.0-m5',
        timestamp: new Date().toISOString(),
      });
    },

    getDataHealth: async ({ res }: RouteContext) => {
      const result = await dataAccess.checkAllDataSources();
      const statusCode = result.allHealthy ? 200 : 503;
      sendJsonSuccess(
        res,
        {
          status: result.allHealthy ? 'ok' : 'degraded',
          allHealthy: result.allHealthy,
          milestones: {
            M1: result.sources
              .filter((s) => s.milestone === 'M1')
              .every((s) => s.available && s.readable && s.schemaValid),
            M2: result.sources
              .filter((s) => s.milestone === 'M2')
              .every((s) => s.available && s.readable && s.schemaValid),
            M3: result.sources
              .filter((s) => s.milestone === 'M3')
              .every((s) => s.available && s.readable && s.schemaValid),
            M4: result.sources
              .filter((s) => s.milestone === 'M4')
              .every((s) => s.available && s.readable && s.schemaValid),
          },
          sources: result.sources,
        },
        statusCode,
      );
    },
  };
}
