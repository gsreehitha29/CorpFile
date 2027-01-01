import type {
  ApiHealthPayload,
  CompanyInfoPayload,
  CompanyIntelligenceReport,
  DataHealthPayload,
  EvidenceQueryOptions,
  ExecutiveSummary,
  FilingEvidenceReference,
  FilingQueryOptions,
  FinancialMetricByYearPayload,
  FinancialOverview,
  FinancialRiskAssessmentOutput,
  FinancialTrendsPayload,
  NormalizedFilingRecord,
  PaginatedResult,
  ReportSection,
  RiskCategoriesPayload,
  RiskSummaryPayload,
} from '../types/frontend.types.ts';

/** Error thrown by the centralized CorpFile API client. */
export class CorpFileApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'CorpFileApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function resolveApiBaseUrl(override?: string): string {
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_BASE_URL
      : undefined;
  const raw = (override ?? fromEnv ?? '/api/v1').trim();
  return raw.replace(/\/+$/, '');
}

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

const DEFAULT_PDF_FILENAME = 'corpfile-executive-report.pdf';

/** Safely extract an attachment filename from a Content-Disposition header. */
export function parseContentDispositionFilename(
  headerValue: string | null | undefined,
  fallback = DEFAULT_PDF_FILENAME,
): string {
  if (!headerValue) return fallback;
  const quoted = /filename="([^"\r\n\\]+)"/i.exec(headerValue);
  const unquoted = !quoted ? /filename=([^;\r\n\s]+)/i.exec(headerValue) : null;
  const raw = (quoted?.[1] ?? unquoted?.[1] ?? '').trim();
  const safe = raw.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+/, '');
  if (!safe || !safe.toLowerCase().endsWith('.pdf')) {
    return fallback;
  }
  return safe;
}

/**
 * Centralized read-only HTTP client for the M5 CorpFile Company Intelligence API.
 * Never fabricates fallback data when requests fail or the backend is offline.
 */
export function createCorpFileApiClient(options: ApiClientOptions = {}) {
  const baseUrl = resolveApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  async function request<T>(path: string): Promise<T> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch {
      throw new CorpFileApiError(
        0,
        'NETWORK_UNAVAILABLE',
        'Unable to reach the CorpFile M5 API server. Ensure the backend is running (npm run api) and accessible.',
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new CorpFileApiError(
        response.status,
        'INVALID_RESPONSE',
        `API returned a non-JSON response (HTTP ${response.status}).`,
      );
    }

    const envelope = payload as {
      success?: boolean;
      data?: T;
      error?: { code?: string; message?: string };
    };

    if (!response.ok || envelope.success === false) {
      // Special case: /health/data returns HTTP 503 with structured `data` payload
      if (path === '/health/data' && envelope.data !== undefined && envelope.success === true) {
        return envelope.data;
      }
      throw new CorpFileApiError(
        response.status,
        envelope.error?.code ?? `HTTP_${response.status}`,
        envelope.error?.message ?? `Request failed with HTTP ${response.status}.`,
      );
    }

    if (envelope.data === undefined) {
      throw new CorpFileApiError(
        response.status,
        'MALFORMED_ENVELOPE',
        'API response envelope is missing the "data" field.',
      );
    }

    return envelope.data;
  }

  return {
    getHealth: () => request<ApiHealthPayload>('/health'),
    getDataHealth: () => request<DataHealthPayload>('/health/data'),
    getCompany: () => request<CompanyInfoPayload>('/company'),
    getCompanySummary: () => request<ExecutiveSummary>('/company/summary'),
    getFinancialOverview: () => request<FinancialOverview>('/financial/overview'),
    getFinancialTrends: () => request<FinancialTrendsPayload>('/financial/trends'),
    getFinancialMetricsByYear: (fy: string) =>
      request<FinancialMetricByYearPayload>(`/financial/metrics/${encodeURIComponent(fy)}`),
    getRiskAssessment: () => request<FinancialRiskAssessmentOutput>('/risk/assessment'),
    getRiskSummary: () => request<RiskSummaryPayload>('/risk/summary'),
    getRiskCategories: () => request<RiskCategoriesPayload>('/risk/categories'),
    getFilings: (filters: FilingQueryOptions = {}) =>
      request<PaginatedResult<NormalizedFilingRecord>>(
        `/filings${buildQueryString({
          financialYear: filters.financialYear,
          filingType: filters.filingType,
          recordType: filters.recordType,
          revisionStatus: filters.revisionStatus,
          isPrimary: filters.isPrimary,
          page: filters.page,
          limit: filters.limit,
        })}`,
      ),
    getFilingById: (filingId: string) =>
      request<NormalizedFilingRecord>(`/filings/${encodeURIComponent(filingId)}`),
    getEvidence: (filters: EvidenceQueryOptions = {}) =>
      request<PaginatedResult<FilingEvidenceReference>>(
        `/evidence${buildQueryString({
          filingId: filters.filingId,
          financialYear: filters.financialYear,
          metric: filters.metric,
          evidenceRole: filters.evidenceRole,
          valueOrigin: filters.valueOrigin,
          isPrimaryRecord: filters.isPrimaryRecord,
          page: filters.page,
          limit: filters.limit,
        })}`,
      ),
    getEvidenceById: (evidenceId: string) =>
      request<FilingEvidenceReference>(`/evidence/${encodeURIComponent(evidenceId)}`),
    getReport: () => request<CompanyIntelligenceReport>('/report'),
    getReportSection: (sectionId: string) =>
      request<ReportSection>(`/report/sections/${encodeURIComponent(sectionId)}`),
    downloadReportPdf: async (): Promise<{ blob: Blob; filename: string }> => {
      let response: Response;
      try {
        response = await fetchFn(`${baseUrl}/report/pdf`, {
          method: 'GET',
          headers: { Accept: 'application/pdf' },
        });
      } catch {
        throw new CorpFileApiError(
          0,
          'NETWORK_UNAVAILABLE',
          'Unable to reach the CorpFile M5 API server to generate the PDF. Ensure the backend is running and accessible.',
        );
      }

      if (!response.ok) {
        let code = `HTTP_${response.status}`;
        let message = `PDF download failed with HTTP ${response.status}.`;
        try {
          const payload = (await response.json()) as {
            error?: { code?: string; message?: string };
          };
          if (payload?.error?.code) code = payload.error.code;
          if (payload?.error?.message) message = payload.error.message;
        } catch {
          // Keep HTTP status fallback when response is not JSON.
        }
        throw new CorpFileApiError(response.status, code, message);
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('application/pdf')) {
        throw new CorpFileApiError(
          response.status,
          'INVALID_RESPONSE',
          `Expected a PDF response (application/pdf), received "${contentType || 'unknown'}".`,
        );
      }

      const blob = await response.blob();
      const filename = parseContentDispositionFilename(
        response.headers.get('content-disposition'),
      );
      return { blob, filename };
    },
  };
}

export const apiClient = createCorpFileApiClient();
