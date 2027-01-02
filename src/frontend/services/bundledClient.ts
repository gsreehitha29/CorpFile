import { ApiError } from '../../api/middleware/error.middleware.ts';
import {
  validateEvidenceFilters,
  validateFilingFilters,
  validateFinancialYearParam,
  validateSafeIdentifier,
} from '../../api/validators/query.validator.ts';
import { CompanyApiService } from '../../services/api/companyApiService.ts';
import type { CompanyDataSource } from '../../services/api/companyDataSource.ts';
import { EvidenceApiService } from '../../services/api/evidenceApiService.ts';
import { FilingApiService } from '../../services/api/filingApiService.ts';
import { FinancialApiService } from '../../services/api/financialApiService.ts';
import { ReportApiService } from '../../services/api/reportApiService.ts';
import { RiskApiService } from '../../services/api/riskApiService.ts';
import type { EvidenceQueryOptions, FilingQueryOptions } from '../types/frontend.types.ts';
import { CorpFileApiError, type CorpFileApiClient } from './apiClient.ts';

/** Written by `npm run report:pdf`; served as a plain static file next to the app. */
export const BUNDLED_PDF_FILENAME = 'corpfile-tarangini-packaging-financial-report.pdf';

/** Every client method except the two health probes, which only make sense for a real server. */
export type CompanyDataClient = Omit<CorpFileApiClient, 'getHealth' | 'getDataHealth'>;

function toSearchParams(filters: object): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params;
}

/** Re-raise service errors as the same error type the HTTP client throws. */
async function asClientErrors<T>(run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) {
      throw new CorpFileApiError(error.statusCode, error.code, error.message);
    }
    throw error;
  }
}

/**
 * Runs the API's own query services in the browser over the processed JSON shipped with the
 * build. Used only when the hosted API is asleep or unreachable (see resilientClient.ts).
 */
export function createBundledClient(
  source: CompanyDataSource,
  fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
): CompanyDataClient {
  const company = new CompanyApiService(source);
  const financial = new FinancialApiService(source);
  const risk = new RiskApiService(source);
  const filings = new FilingApiService(source);
  const evidence = new EvidenceApiService(source);
  const report = new ReportApiService(source);

  return {
    getCompany: () => asClientErrors(() => company.getCompanyInfo()),
    getCompanySummary: () => asClientErrors(() => company.getExecutiveSummary()),
    getFinancialOverview: () => asClientErrors(() => financial.getOverview()),
    getFinancialTrends: () => asClientErrors(() => financial.getTrends()),
    getFinancialMetricsByYear: (fy: string) =>
      asClientErrors(() => financial.getMetricsByYear(validateFinancialYearParam(fy))),
    getRiskAssessment: () => asClientErrors(() => risk.getAssessment()),
    getRiskSummary: () => asClientErrors(() => risk.getSummary()),
    getRiskCategories: () => asClientErrors(() => risk.getCategories()),
    getFilings: (filters: FilingQueryOptions = {}) =>
      asClientErrors(() => filings.listFilings(validateFilingFilters(toSearchParams(filters)))),
    getFilingById: (id: string) =>
      asClientErrors(() => filings.getFilingById(validateSafeIdentifier(id, 'filingId'))),
    getEvidence: (filters: EvidenceQueryOptions = {}) =>
      asClientErrors(() => evidence.listEvidence(validateEvidenceFilters(toSearchParams(filters)))),
    getEvidenceById: (id: string) =>
      asClientErrors(() => evidence.getEvidenceById(validateSafeIdentifier(id, 'evidenceId'))),
    getReport: () => asClientErrors(() => report.getCompleteReport()),
    getReportSection: (id: string) =>
      asClientErrors(() => report.getSectionById(validateSafeIdentifier(id, 'sectionId'))),
    downloadReportPdf: async () => {
      const response = await fetchImpl(`/${BUNDLED_PDF_FILENAME}`).catch(() => null);
      const type = response?.headers.get('content-type') ?? '';
      if (!response?.ok || !type.includes('application/pdf')) {
        throw new CorpFileApiError(
          0,
          'NETWORK_UNAVAILABLE',
          'The PDF could not be downloaded right now. Please try again in a moment.',
        );
      }
      return { blob: await response.blob(), filename: BUNDLED_PDF_FILENAME };
    },
  };
}

/** Load the processed JSON as a separate chunk, so it costs nothing while the API is healthy. */
export async function loadBundledClient(): Promise<CompanyDataClient> {
  const [filings, intelligence, riskAssessment, companyReport] = await Promise.all([
    import('../../data/processed/normalized-filings.json'),
    import('../../data/processed/financial-intelligence.json'),
    import('../../data/processed/financial-risk-assessment.json'),
    import('../../data/processed/company-intelligence-report.json'),
  ]);
  const source = {
    getNormalizedFilings: async () => filings.default,
    getFinancialIntelligence: async () => intelligence.default,
    getRiskAssessment: async () => riskAssessment.default,
    getCompanyReport: async () => companyReport.default,
  };
  // JSON modules widen string unions to `string`; the pipeline tests validate the real shapes.
  return createBundledClient(source as unknown as CompanyDataSource);
}
