import { CorpFileApiError, type CorpFileApiClient } from './apiClient.ts';
import type { CompanyDataClient } from './bundledClient.ts';

export interface FallbackOptions {
  /** How long a page waits for the API before using the bundled copy. */
  timeoutMs?: number;
  /** PDF rendering is real work on the server, so it gets longer. */
  pdfTimeoutMs?: number;
}

/** True when the server failed to answer, as opposed to answering "no" (400/404). */
export function isServiceUnavailable(error: unknown): boolean {
  return (
    error instanceof CorpFileApiError &&
    (error.statusCode === 0 || error.statusCode >= 500 || error.code === 'INVALID_RESPONSE')
  );
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new CorpFileApiError(0, 'TIMEOUT', 'The service took too long to respond.')),
      ms,
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * API first, bundled copy second.
 *
 * The API runs on a free host that sleeps when idle and can take most of a minute to wake.
 * Rather than show a first-time visitor a spinner or an error, we stop waiting after
 * `timeoutMs` and answer from the same processed JSON shipped with the build. After one
 * failure the rest of the visit uses the bundled copy, so pages never mix a slow path and a
 * fast one. "Not found" and "bad input" answers are passed through: those are real answers.
 */
export function withBundledFallback(
  api: CorpFileApiClient,
  loadBundled: () => Promise<CompanyDataClient>,
  { timeoutMs = 2500, pdfTimeoutMs = 8000 }: FallbackOptions = {},
): CorpFileApiClient {
  let bundled: Promise<CompanyDataClient> | null = null;

  const wrap = <K extends keyof CompanyDataClient>(method: K): CompanyDataClient[K] => {
    const call = async (...args: unknown[]) => {
      const invoke = (client: CompanyDataClient) =>
        (client[method] as (...a: unknown[]) => Promise<unknown>)(...args);

      if (!bundled) {
        try {
          return await withTimeout(
            invoke(api),
            method === 'downloadReportPdf' ? pdfTimeoutMs : timeoutMs,
          );
        } catch (error) {
          if (!isServiceUnavailable(error)) throw error;
          bundled ??= loadBundled();
        }
      }
      try {
        return await invoke(await bundled);
      } catch (error) {
        // A failed chunk download must not poison "Try again".
        if (!(error instanceof CorpFileApiError)) bundled = null;
        throw error;
      }
    };
    return call as CompanyDataClient[K];
  };

  return {
    getHealth: api.getHealth,
    getDataHealth: api.getDataHealth,
    getCompany: wrap('getCompany'),
    getCompanySummary: wrap('getCompanySummary'),
    getFinancialOverview: wrap('getFinancialOverview'),
    getFinancialTrends: wrap('getFinancialTrends'),
    getFinancialMetricsByYear: wrap('getFinancialMetricsByYear'),
    getRiskAssessment: wrap('getRiskAssessment'),
    getRiskSummary: wrap('getRiskSummary'),
    getRiskCategories: wrap('getRiskCategories'),
    getFilings: wrap('getFilings'),
    getFilingById: wrap('getFilingById'),
    getEvidence: wrap('getEvidence'),
    getEvidenceById: wrap('getEvidenceById'),
    getReport: wrap('getReport'),
    getReportSection: wrap('getReportSection'),
    downloadReportPdf: wrap('downloadReportPdf'),
  };
}
