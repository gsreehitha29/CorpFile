import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCorpFileApp } from '../api/app.ts';

async function startServer(options?: Parameters<typeof createCorpFileApp>[0]): Promise<{
  server: http.Server;
  baseUrl: string;
}> {
  const { server } = createCorpFileApp(options);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function stopServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe('M5 CorpFile Company Intelligence API', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const started = await startServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterAll(async () => {
    await stopServer(server);
  });

  it('health endpoints report healthy API and validated M1-M4 data sources', async () => {
    const h = await fetch(`${baseUrl}/api/v1/health`);
    expect(h.status).toBe(200);
    const hBody = await h.json();
    expect(hBody.success).toBe(true);
    expect(hBody.data.status).toBe('ok');
    expect(hBody.data.apiVersion).toBe('1.0.0-m5');
    expect(typeof hBody.metadata.timestamp).toBe('string');

    const hd = await fetch(`${baseUrl}/api/v1/health/data`);
    expect(hd.status).toBe(200);
    const hdBody = await hd.json();
    expect(hdBody.data.allHealthy).toBe(true);
    expect(hdBody.data.milestones).toEqual({
      M1: true,
      M2: true,
      M3: true,
      M4: true,
    });
    expect(hdBody.data.sources).toHaveLength(6);
  });

  it('health/data and endpoints return 503 safely without leaking paths when data files are missing', async () => {
    const missing = await startServer({
      dataAccessConfig: { rootDir: path.resolve(process.cwd(), '__nonexistent_dir__') },
    });
    try {
      const hd = await fetch(`${missing.baseUrl}/api/v1/health/data`);
      expect(hd.status).toBe(503);
      const hdBody = await hd.json();
      expect(hdBody.data.allHealthy).toBe(false);
      expect(JSON.stringify(hdBody)).not.toContain('__nonexistent_dir__');

      const comp = await fetch(`${missing.baseUrl}/api/v1/company`);
      expect(comp.status).toBe(503);
      const compBody = await comp.json();
      expect(compBody.success).toBe(false);
      expect(compBody.error.code).toBe('DATA_SOURCE_UNAVAILABLE');
      expect(JSON.stringify(compBody)).not.toContain('__nonexistent_dir__');
      expect(JSON.stringify(compBody)).not.toContain('Users');
    } finally {
      await stopServer(missing.server);
    }
  });

  it('company endpoints match approved M4 executive summary and M3 classifications', async () => {
    const reportRaw = await readFile(
      path.resolve(process.cwd(), 'src/data/processed/company-intelligence-report.json'),
      'utf-8',
    );
    const expectedReport = JSON.parse(reportRaw);

    const compRes = await fetch(`${baseUrl}/api/v1/company`);
    expect(compRes.status).toBe(200);
    const compBody = await compRes.json();
    expect(compBody.data).toMatchObject({
      companyName: 'Tarangini Packaging Private Limited',
      currency: 'INR',
      normalizedUnit: 'lakhs',
      totalCanonicalFilings: 18,
      missingFinancialYears: ['2020-21'],
      financialHealthClassification: 'mixed_with_concerns',
      overallRiskClassification: 'moderate',
      compositeScore: 45,
    });

    const sumRes = await fetch(`${baseUrl}/api/v1/company/summary`);
    expect(sumRes.status).toBe(200);
    const sumBody = await sumRes.json();
    expect(sumBody.data).toEqual(expectedReport.executiveSummary);
  });

  it('financial endpoints match M2/M4 and keep missing FY 2020-21 strictly null', async () => {
    const ov = await fetch(`${baseUrl}/api/v1/financial/overview`);
    expect(ov.status).toBe(200);
    const ovBody = await ov.json();
    expect(ovBody.data.yearlySnapshot).toHaveLength(9);

    const tr = await fetch(`${baseUrl}/api/v1/financial/trends`);
    expect(tr.status).toBe(200);
    const trBody = await tr.json();
    expect(trBody.data.m2FinancialTrends.overallClassification).toBe('volatile');

    const fy2223 = await fetch(`${baseUrl}/api/v1/financial/metrics/2022-23`);
    expect(fy2223.status).toBe(200);
    const fy2223Body = await fy2223.json();
    expect(fy2223Body.data.metric).toMatchObject({
      financialYear: '2022-23',
      sourceFilingId: 'S1204',
      revenueLakhs: 638,
      profitLakhs: 54,
    });

    // Missing FY 2020-21 must return nulls, NEVER zero
    const fy2021 = await fetch(`${baseUrl}/api/v1/financial/metrics/2020-21`);
    expect(fy2021.status).toBe(200);
    const fy2021Body = await fy2021.json();
    expect(fy2021Body.data.metric).toMatchObject({
      financialYear: '2020-21',
      isMissingPeriod: true,
      revenueLakhs: null,
      profitLakhs: null,
      netProfitMarginPercent: null,
      calculationStatus: 'not_available',
    });

    // Invalid format -> 400; out-of-range -> 404
    expect((await fetch(`${baseUrl}/api/v1/financial/metrics/2020-25`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/financial/metrics/2010-11`)).status).toBe(404);
  });

  it('risk endpoints return verbatim M3 assessment, summary, and six categories', async () => {
    const riskRaw = await readFile(
      path.resolve(process.cwd(), 'src/data/processed/financial-risk-assessment.json'),
      'utf-8',
    );
    const expectedRisk = JSON.parse(riskRaw);

    const assRes = await fetch(`${baseUrl}/api/v1/risk/assessment`);
    expect(assRes.status).toBe(200);
    expect((await assRes.json()).data).toEqual(expectedRisk);

    const sumRes = await fetch(`${baseUrl}/api/v1/risk/summary`);
    expect(sumRes.status).toBe(200);
    const sumBody = await sumRes.json();
    expect(sumBody.data.overallRiskClassification).toBe('moderate');
    expect(sumBody.data.compositeScore).toBe(45);

    const catRes = await fetch(`${baseUrl}/api/v1/risk/categories`);
    expect(catRes.status).toBe(200);
    const catBody = await catRes.json();
    expect(catBody.data.categories).toHaveLength(6);
    expect(catBody.data.categories.map((c: { category: string }) => c.category)).toEqual([
      'profitability',
      'revenue_stability',
      'performance_deterioration',
      'financial_distress',
      'data_reliability',
      'reporting_disclosure',
    ]);
  });

  it('filing endpoints support lookup, filters, primary vs superseded separation, and pagination', async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/filings?page=1&limit=5`);
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.data.items).toHaveLength(5);
    expect(listBody.data.pagination).toEqual({
      totalMatchingRecords: 18,
      currentPage: 1,
      pageSize: 5,
      totalPages: 4,
    });

    // Revised primary S1171 vs superseded S1166
    const s1171 = await (await fetch(`${baseUrl}/api/v1/filings/S1171`)).json();
    expect(s1171.data.revision.status).toBe('revised_primary');
    expect(s1171.data.revision.isPrimaryForYear).toBe(true);

    const s1166 = await (await fetch(`${baseUrl}/api/v1/filings/S1166`)).json();
    expect(s1166.data.revision.status).toBe('superseded_by_revision');
    expect(s1166.data.revision.isPrimaryForYear).toBe(false);

    // Filter by revisionStatus=superseded_by_revision
    const sup = await (
      await fetch(`${baseUrl}/api/v1/filings?revisionStatus=superseded_by_revision`)
    ).json();
    expect(sup.data.items).toHaveLength(1);
    expect(sup.data.items[0].originalFilingId).toBe('S1166');

    // Filter by financialYear + recordType + isPrimary
    const fy2122 = await (
      await fetch(`${baseUrl}/api/v1/filings?financialYear=2021-22&recordType=financial&isPrimary=true`)
    ).json();
    expect(fy2122.data.items).toHaveLength(1);
    expect(fy2122.data.items[0].originalFilingId).toBe('S1171');

    // CF-011 preserved verbatim on S1239
    const s1239 = await (await fetch(`${baseUrl}/api/v1/filings/S1239`)).json();
    expect(s1239.data.normalizedFinancials.revenue.normalizedValue).toBe(8.91);
    expect(s1239.data.normalizedFinancials.profit.normalizedValue).toBe(0.77);

    // Invalid params -> 400; missing ID -> 404
    expect((await fetch(`${baseUrl}/api/v1/filings?limit=500`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/filings?page=0`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/filings?recordType=invalid`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/filings/S9999`)).status).toBe(404);
  });

  it('supports case-insensitive partial search across filing IDs, directors, and lenders', async () => {
    // Case-insensitive direct ID lookup
    const lowerId = await fetch(`${baseUrl}/api/v1/filings/s1081`);
    expect(lowerId.status).toBe(200);
    expect((await lowerId.json()).data.originalFilingId).toBe('S1081');

    // Partial & lowercase query param search
    const partial = await (await fetch(`${baseUrl}/api/v1/filings?q=s108`)).json();
    expect(partial.data.items.map((r: { originalFilingId: string }) => r.originalFilingId)).toContain(
      'S1081',
    );

    // Director name search (lowercase & trimmed)
    const meera = await (await fetch(`${baseUrl}/api/v1/filings?q=%20meera%20`)).json();
    expect(meera.data.items.map((r: { originalFilingId: string }) => r.originalFilingId)).toEqual([
      'S1001',
    ]);

    const farah = await (await fetch(`${baseUrl}/api/v1/filings?q=farah`)).json();
    expect(farah.data.items.map((r: { originalFilingId: string }) => r.originalFilingId)).toEqual([
      'S1131',
    ]);

    const arvind = await (await fetch(`${baseUrl}/api/v1/filings?q=arvind`)).json();
    expect(
      arvind.data.items.map((r: { originalFilingId: string }) => r.originalFilingId).sort(),
    ).toEqual(['S1001', 'S1130']);

    // Lender search
    const bank = await (await fetch(`${baseUrl}/api/v1/filings?q=sample%20bank`)).json();
    expect(
      bank.data.items.map((r: { originalFilingId: string }) => r.originalFilingId).sort(),
    ).toEqual(['S1102', 'S1190']);

    // Unmatched query returns empty paginated result safely (not 404/500)
    const none = await fetch(`${baseUrl}/api/v1/filings?q=NonexistentDirectorXYZ`);
    expect(none.status).toBe(200);
    const noneBody = await none.json();
    expect(noneBody.data.items).toEqual([]);
    expect(noneBody.data.pagination.totalMatchingRecords).toBe(0);

    // Search length validation: empty, 100 chars, 101 chars, 2000 chars
    const emptyQ = await fetch(`${baseUrl}/api/v1/filings?q=`);
    expect(emptyQ.status).toBe(200);
    expect((await emptyQ.json()).data.pagination.totalMatchingRecords).toBe(18);

    const exact100 = await fetch(`${baseUrl}/api/v1/filings?q=${'a'.repeat(100)}`);
    expect(exact100.status).toBe(200);
    expect((await exact100.json()).data.items).toEqual([]);

    const over101 = await fetch(`${baseUrl}/api/v1/filings?q=${'a'.repeat(101)}`);
    expect(over101.status).toBe(400);
    const over101Body = await over101.json();
    expect(over101Body.error.code).toBe('INVALID_QUERY_PARAM');
    expect(over101Body.error.message).toBe('Search must be 100 characters or fewer.');

    const over2000 = await fetch(`${baseUrl}/api/v1/filings?q=${'x'.repeat(2000)}`);
    expect(over2000.status).toBe(400);
    const over2000Body = await over2000.json();
    expect(over2000Body.error.code).toBe('INVALID_QUERY_PARAM');
    expect(over2000Body.error.message).toBe('Search must be 100 characters or fewer.');
  });

  it('evidence endpoints preserve quality_flagged and derived_from_m2 semantics', async () => {
    const qf = await (
      await fetch(`${baseUrl}/api/v1/evidence?evidenceRole=quality_flagged`)
    ).json();
    expect(qf.data.pagination.totalMatchingRecords).toBe(3);
    expect(qf.data.items.map((e: { evidenceId: string }) => e.evidenceId)).toEqual([
      'EVD-020',
      'EVD-021',
      'EVD-022',
    ]);

    const derived = await (
      await fetch(`${baseUrl}/api/v1/evidence?valueOrigin=derived_from_m2`)
    ).json();
    expect(derived.data.pagination.totalMatchingRecords).toBe(8);
    for (const item of derived.data.items) {
      expect(item.reportedValue).toBeNull();
      expect(typeof item.derivedValue).toBe('number');
    }

    const ev22 = await (await fetch(`${baseUrl}/api/v1/evidence/EVD-022`)).json();
    expect(ev22.data).toMatchObject({
      evidenceId: 'EVD-022',
      filingId: 'S1239',
      metricOrFieldName: 'netProfitMarginPercent',
      evidenceRole: 'quality_flagged',
      valueOrigin: 'derived_from_m2',
      reportedValue: null,
      unit: 'percent',
    });

    expect((await fetch(`${baseUrl}/api/v1/evidence?evidenceRole=bad`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/evidence?valueOrigin=bad`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/evidence/EVD-999`)).status).toBe(404);
  });

  it('report endpoints match M4 output verbatim and serve individual sections', async () => {
    const reportRaw = await readFile(
      path.resolve(process.cwd(), 'src/data/processed/company-intelligence-report.json'),
      'utf-8',
    );
    const expectedReport = JSON.parse(reportRaw);

    const fullRes = await fetch(`${baseUrl}/api/v1/report`);
    expect(fullRes.status).toBe(200);
    expect((await fullRes.json()).data).toEqual(expectedReport);

    const secRes = await fetch(`${baseUrl}/api/v1/report/sections/executive-summary`);
    expect(secRes.status).toBe(200);
    const secBody = await secRes.json();
    expect(secBody.data.title).toBe('Executive Summary');

    expect((await fetch(`${baseUrl}/api/v1/report/sections/does-not-exist`)).status).toBe(404);
  });

  it('enforces read-only methods, safe 404s, CORS headers, and serves OpenAPI docs', async () => {
    const postRes = await fetch(`${baseUrl}/api/v1/filings`, { method: 'POST' });
    expect(postRes.status).toBe(405);
    expect((await postRes.json()).error.code).toBe('METHOD_NOT_ALLOWED');

    const unknownRes = await fetch(`${baseUrl}/api/v1/unknown`);
    expect(unknownRes.status).toBe(404);
    expect((await unknownRes.json()).error.code).toBe('ENDPOINT_NOT_FOUND');

    const docsHtml = await fetch(`${baseUrl}/api/docs`);
    expect(docsHtml.status).toBe(200);
    expect(docsHtml.headers.get('x-frame-options')).toBe('DENY');
    expect(await docsHtml.text()).toContain('CorpFile Company Intelligence API');

    const openapi = await fetch(`${baseUrl}/api/docs/openapi.json`);
    expect(openapi.status).toBe(200);
    expect(openapi.headers.get('x-frame-options')).toBe('DENY');
    const spec = await openapi.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.servers[0].url).toBe('/');
    expect(Object.keys(spec.paths)).toHaveLength(17);
  });

  it('serves GET and HEAD /api/v1/report/pdf with valid PDF headers and 503 when M4 data is missing', async () => {
    const getRes = await fetch(`${baseUrl}/api/v1/report/pdf`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toBe('application/pdf');
    expect(getRes.headers.get('content-disposition')).toBe(
      'attachment; filename="corpfile-tarangini-packaging-financial-report.pdf"',
    );
    expect(getRes.headers.get('cache-control')).toBe('no-store');
    expect(getRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(getRes.headers.get('x-frame-options')).toBe('DENY');
    expect(getRes.headers.get('access-control-expose-headers')).toBe('Content-Disposition');

    const pdfBytes = Buffer.from(await getRes.arrayBuffer());
    expect(pdfBytes.byteLength).toBeGreaterThan(20_000);
    expect(Number(getRes.headers.get('content-length'))).toBe(pdfBytes.byteLength);
    expect(pdfBytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    const headRes = await fetch(`${baseUrl}/api/v1/report/pdf`, { method: 'HEAD' });
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('content-type')).toBe('application/pdf');
    expect(headRes.headers.get('content-disposition')).toBe(
      'attachment; filename="corpfile-tarangini-packaging-financial-report.pdf"',
    );
    expect(Number(headRes.headers.get('content-length'))).toBe(pdfBytes.byteLength);
    expect((await headRes.arrayBuffer()).byteLength).toBe(0);

    // Missing M4 report returns structured 503 safely
    const missing = await startServer({
      dataAccessConfig: { rootDir: path.resolve(process.cwd(), '__nonexistent_dir__') },
    });
    try {
      const errRes = await fetch(`${missing.baseUrl}/api/v1/report/pdf`);
      expect(errRes.status).toBe(503);
      const errBody = await errRes.json();
      expect(errBody.success).toBe(false);
      expect(errBody.error.code).toBe('DATA_SOURCE_UNAVAILABLE');
    } finally {
      await stopServer(missing.server);
    }
  });

  it('returns 400 INVALID_PARAMETER for malformed URL encoding while preserving 200 and 404 routes', async () => {
    const malformed = await fetch(`${baseUrl}/api/v1/filings/%E0%A4%A`);
    expect(malformed.status).toBe(400);
    const malformedBody = await malformed.json();
    expect(malformedBody.success).toBe(false);
    expect(malformedBody.error.code).toBe('INVALID_PARAMETER');
    expect(malformedBody.error.message).toBe('Malformed URL encoding in route parameter.');

    const valid = await fetch(`${baseUrl}/api/v1/filings/S1171`);
    expect(valid.status).toBe(200);

    const unknown = await fetch(`${baseUrl}/api/v1/unknown`);
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).error.code).toBe('ENDPOINT_NOT_FOUND');
  });
});
