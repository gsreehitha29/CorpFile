import { ApiError } from '../middleware/error.middleware.ts';
import { sendJsonSuccess } from '../middleware/response.helper.ts';
import { validateSafeIdentifier } from '../validators/query.validator.ts';
import type { RouteContext } from '../types/api.types.ts';
import {
  PdfGenerationError,
  generateReportPdf,
} from '../../services/api/reportPdfService.ts';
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

    downloadReportPdf: async ({ req, res }: RouteContext) => {
      const report = await reportService.getCompleteReport();
      let generated: Awaited<ReturnType<typeof generateReportPdf>>;
      try {
        generated = await generateReportPdf(report);
      } catch (error) {
        if (error instanceof PdfGenerationError) {
          throw new ApiError(
            500,
            'PDF_GENERATION_FAILED',
            error.message,
            error.sectionId
              ? {
                  sectionId: error.sectionId,
                  ...(error.overflowPoints !== undefined
                    ? { overflowPoints: error.overflowPoints }
                    : {}),
                }
              : undefined,
          );
        }
        throw error;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${generated.filename}"`,
      );
      res.setHeader('Content-Length', String(generated.buffer.byteLength));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');

      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      res.end(generated.buffer);
    },
  };
}
