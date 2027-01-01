import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { createCompanyController } from './controllers/company.controller.ts';
import { createEvidenceController } from './controllers/evidence.controller.ts';
import { createFilingController } from './controllers/filing.controller.ts';
import { createFinancialController } from './controllers/financial.controller.ts';
import { createHealthController } from './controllers/health.controller.ts';
import { createReportController } from './controllers/report.controller.ts';
import { createRiskController } from './controllers/risk.controller.ts';
import { OPENAPI_SPEC, renderDocsHtml } from './docs/openapi.ts';
import { applyCorsHeaders } from './middleware/cors.middleware.ts';
import { ApiError, sendErrorResponse } from './middleware/error.middleware.ts';
import { createCompanyRoutes } from './routes/company.routes.ts';
import { createEvidenceRoutes } from './routes/evidence.routes.ts';
import { createFilingRoutes } from './routes/filing.routes.ts';
import { createFinancialRoutes } from './routes/financial.routes.ts';
import { createHealthRoutes } from './routes/health.routes.ts';
import { createReportRoutes } from './routes/report.routes.ts';
import { createRiskRoutes } from './routes/risk.routes.ts';
import { matchRoute } from './routes/router.ts';
import type { DataAccessConfig, RouteDefinition } from './types/api.types.ts';
import { CompanyApiService } from '../services/api/companyApiService.ts';
import { DataAccessService } from '../services/api/dataAccessService.ts';
import { EvidenceApiService } from '../services/api/evidenceApiService.ts';
import { FilingApiService } from '../services/api/filingApiService.ts';
import { FinancialApiService } from '../services/api/financialApiService.ts';
import { ReportApiService } from '../services/api/reportApiService.ts';
import { RiskApiService } from '../services/api/riskApiService.ts';

export interface CorpFileAppOptions {
  dataAccessConfig?: DataAccessConfig;
  allowedOrigins?: readonly string[];
}

/** Build the read-only CorpFile M5 HTTP server with zero external web dependencies. */
export function createCorpFileApp(options: CorpFileAppOptions = {}): {
  server: http.Server;
  dataAccess: DataAccessService;
  routes: readonly RouteDefinition[];
} {
  const dataAccess = new DataAccessService(options.dataAccessConfig);

  const companyService = new CompanyApiService(dataAccess);
  const financialService = new FinancialApiService(dataAccess);
  const riskService = new RiskApiService(dataAccess);
  const filingService = new FilingApiService(dataAccess);
  const evidenceService = new EvidenceApiService(dataAccess);
  const reportService = new ReportApiService(dataAccess);

  const routes: RouteDefinition[] = [
    ...createHealthRoutes(createHealthController(dataAccess)),
    ...createCompanyRoutes(createCompanyController(companyService)),
    ...createFinancialRoutes(createFinancialController(financialService)),
    ...createRiskRoutes(createRiskController(riskService)),
    ...createFilingRoutes(createFilingController(filingService)),
    ...createEvidenceRoutes(createEvidenceController(evidenceService)),
    ...createReportRoutes(createReportController(reportService)),
  ];

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      if (applyCorsHeaders(req, res, options.allowedOrigins)) {
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        throw new ApiError(
          405,
          'METHOD_NOT_ALLOWED',
          'Only read-only GET, HEAD, and OPTIONS methods are supported.',
        );
      }

      const rawUrl = req.url ?? '/';
      if (rawUrl.length > 2048) {
        throw new ApiError(400, 'URL_TOO_LONG', 'Request URL exceeds allowed length.');
      }

      const url = new URL(rawUrl, 'http://127.0.0.1');
      const pathname = url.pathname.replace(/\/+$/, '') || '/';

      // API documentation routes
      if (pathname === '/api/docs') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.end(renderDocsHtml());
        return;
      }
      if (pathname === '/api/docs/openapi.json') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.end(`${JSON.stringify(OPENAPI_SPEC, null, 2)}\n`);
        return;
      }

      const matched = matchRoute(routes, pathname);
      if (!matched) {
        throw new ApiError(404, 'ENDPOINT_NOT_FOUND', `Endpoint "${pathname}" was not found.`);
      }

      await matched.route.handler({ req, res, url, params: matched.params });
    } catch (error) {
      sendErrorResponse(res, error);
    }
  };

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  // Hide Node default keep-alive/server leaks safely
  server.requestTimeout = 10_000;
  server.headersTimeout = 10_000;

  return { server, dataAccess, routes };
}
