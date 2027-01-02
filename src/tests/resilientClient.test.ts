import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCorpFileApp } from '../api/app.ts';
import { niceScale } from '../frontend/components/charts/scale.ts';
import { createCorpFileApiClient } from '../frontend/services/apiClient.ts';
import {
  BUNDLED_PDF_FILENAME,
  loadBundledClient,
  type CompanyDataClient,
} from '../frontend/services/bundledClient.ts';
import { withBundledFallback } from '../frontend/services/resilientClient.ts';
import { parseHash } from '../frontend/utils/router.ts';

let server: http.Server;
let api: ReturnType<typeof createCorpFileApiClient>;
let bundled: CompanyDataClient;

beforeAll(async () => {
  server = createCorpFileApp().server;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  api = createCorpFileApiClient({ baseUrl: `http://127.0.0.1:${port}/api/v1` });
  bundled = await loadBundledClient();
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

describe('bundled copy gives the same answers as the API', () => {
  const calls: Array<[string, (c: CompanyDataClient) => Promise<unknown>]> = [
    ['company', (c) => c.getCompany()],
    ['summary', (c) => c.getCompanySummary()],
    ['overview', (c) => c.getFinancialOverview()],
    ['trends', (c) => c.getFinancialTrends()],
    ['missing year', (c) => c.getFinancialMetricsByYear('2020-21')],
    ['risk', (c) => c.getRiskAssessment()],
    ['risk summary', (c) => c.getRiskSummary()],
    ['risk categories', (c) => c.getRiskCategories()],
    ['filings page 2', (c) => c.getFilings({ page: 2, limit: 10 })],
    ['filings search', (c) => c.getFilings({ q: 'farah' })],
    ['filings filter', (c) => c.getFilings({ isPrimary: false })],
    ['filing', (c) => c.getFilingById('s1239')],
    ['evidence', (c) => c.getEvidence({ evidenceRole: 'quality_flagged' })],
    ['report', (c) => c.getReport()],
  ];

  it.each(calls)('%s', async (_name, call) => {
    expect(hash(await call(bundled))).toBe(hash(await call(api)));
  });

  it('including the errors', async () => {
    for (const client of [api, bundled]) {
      await expect(client.getFilingById('S9999')).rejects.toMatchObject({
        statusCode: 404,
        code: 'FILING_NOT_FOUND',
      });
      await expect(client.getFilings({ q: 'x'.repeat(101) })).rejects.toMatchObject({
        statusCode: 400,
      });
    }
  });

  it('and the PDF exists as a static file', () => {
    expect(existsSync(`public/${BUNDLED_PDF_FILENAME}`)).toBe(true);
  });
});

describe('withBundledFallback', () => {
  const failing = (fetchImpl: typeof fetch) =>
    createCorpFileApiClient({ baseUrl: 'http://api.test', fetchImpl });

  it('uses the API while it is healthy and never loads the copy', async () => {
    const load = vi.fn(loadBundledClient);
    await withBundledFallback(api, load).getCompany();
    expect(load).not.toHaveBeenCalled();
  });

  it('falls back when the API is offline, then stops asking it', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new TypeError('offline')));
    const client = withBundledFallback(failing(fetchImpl), loadBundledClient);
    expect((await client.getCompany()).companyName).toContain('Tarangini');
    expect((await client.getFilings()).pagination.totalMatchingRecords).toBe(18);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('falls back when a sleeping API does not answer in time', async () => {
    const client = withBundledFallback(
      failing(() => new Promise(() => undefined)),
      loadBundledClient,
      { timeoutMs: 20 },
    );
    expect((await client.getRiskSummary()).overallRiskClassification).toBe('moderate');
  });

  it('falls back when the host returns an HTML error page', async () => {
    const client = withBundledFallback(
      failing(async () => new Response('<html>502</html>', { status: 502 })),
      loadBundledClient,
    );
    expect((await client.getCompany()).totalCanonicalFilings).toBe(18);
  });

  it('passes "not found" through, because that is a real answer', async () => {
    const load = vi.fn(loadBundledClient);
    await expect(withBundledFallback(api, load).getFilingById('S9999')).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(load).not.toHaveBeenCalled();
  });

  it('retries loading the copy after a failed download', async () => {
    const load = vi.fn(loadBundledClient).mockRejectedValueOnce(new Error('chunk failed to load'));
    const client = withBundledFallback(
      failing(() => Promise.reject(new TypeError('offline'))),
      load,
    );
    await expect(client.getCompany()).rejects.toThrow('chunk failed');
    expect((await client.getCompany()).companyName).toContain('Tarangini');
  });
});

describe('parseHash', () => {
  it('reads routes and search text', () => {
    expect(parseHash('')).toMatchObject({ route: 'overview' });
    expect(parseHash('#/Risk/')).toMatchObject({ route: 'risk' });
    expect(parseHash('#/filings?q=Farah%20Khan')).toMatchObject({
      route: 'filings',
      query: 'Farah Khan',
    });
  });

  it('survives wrong and very long addresses', () => {
    expect(parseHash('#/nope').route).toBeNull();
    expect(parseHash('#/filings?q=%E0%A4%A').route).toBe('filings');
    expect(parseHash(`#/filings?q=${'x'.repeat(5000)}`).query).toHaveLength(100);
  });
});

describe('niceScale', () => {
  it('uses round ticks and starts revenue at zero', () => {
    expect(niceScale([18.4, 1124.6]).ticks).toEqual([0, 250, 500, 750, 1000, 1250]);
  });

  it('covers losses and handles all-zero data', () => {
    const { min, max } = niceScale([-22.6, 102.3]);
    expect(min).toBeLessThanOrEqual(-22.6);
    expect(max).toBeGreaterThanOrEqual(102.3);
    expect(niceScale([0]).max).toBeGreaterThan(0);
  });
});
