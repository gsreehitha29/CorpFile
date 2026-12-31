import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCorpFileApp } from '../api/app.ts';
import { EmptyState, ErrorState } from '../frontend/components/StatePanels.tsx';
import { EvidenceTableView } from '../frontend/pages/EvidencePage.tsx';
import { FilingsTableView } from '../frontend/pages/FilingsPage.tsx';
import { FinancialPerformanceView } from '../frontend/pages/FinancialPerformancePage.tsx';
import { OverviewView } from '../frontend/pages/OverviewPage.tsx';
import { ReportViewer } from '../frontend/pages/ReportPage.tsx';
import { RiskAssessmentView } from '../frontend/pages/RiskAssessmentPage.tsx';
import { SystemHealthView } from '../frontend/pages/SystemHealthPage.tsx';
import {
  CorpFileApiError,
  createCorpFileApiClient,
} from '../frontend/services/apiClient.ts';
import { splitIntoContiguousSegments } from '../frontend/utils/formatters.ts';

describe('M6 Frontend — API client, chart gaps, and dashboard module rendering', () => {
  let server: http.Server;
  let baseUrl: string;
  let client: ReturnType<typeof createCorpFileApiClient>;

  beforeAll(async () => {
    const app = createCorpFileApp();
    server = app.server;
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
    client = createCorpFileApiClient({ baseUrl });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('apiClient handles network failures and HTTP errors without fabricating data', async () => {
    const offlineClient = createCorpFileApiClient({
      baseUrl: 'http://127.0.0.1:1/api/v1',
      fetchImpl: () => Promise.reject(new TypeError('fetch failed')),
    });
    await expect(offlineClient.getCompany()).rejects.toMatchObject({
      name: 'CorpFileApiError',
      code: 'NETWORK_UNAVAILABLE',
    });

    await expect(client.getFilingById('S9999')).rejects.toMatchObject({
      name: 'CorpFileApiError',
      statusCode: 404,
      code: 'FILING_NOT_FOUND',
    });

    const errHtml = renderToStaticMarkup(
      <ErrorState
        error={new CorpFileApiError(503, 'DATA_SOURCE_UNAVAILABLE', 'Source offline.')}
      />,
    );
    expect(errHtml).toContain('DATA_SOURCE_UNAVAILABLE');
    expect(errHtml).toContain('Source offline.');
  });

  it('splitIntoContiguousSegments breaks lines strictly across missing FY 2020-21', () => {
    const segments = splitIntoContiguousSegments([
      { label: '2018-19', value: 214.7, status: 'calculated', hasWarning: false, filingId: 'S1081' },
      { label: '2019-20', value: 198.3, status: 'calculated', hasWarning: false, filingId: 'S1129' },
      { label: '2020-21', value: null, status: 'not_available', hasWarning: false, filingId: null },
      { label: '2021-22', value: 412.9, status: 'calculated', hasWarning: false, filingId: 'S1171' },
      { label: '2022-23', value: 638, status: 'calculated', hasWarning: false, filingId: 'S1204' },
    ]);
    expect(segments).toHaveLength(2);
    expect(segments[0].map((s) => s.point.label)).toEqual(['2018-19', '2019-20']);
    expect(segments[1].map((s) => s.point.label)).toEqual(['2021-22', '2022-23']);
  });

  it('renders Overview module accurately with health vs risk distinction', async () => {
    const [company, summary, overview, riskCategories] = await Promise.all([
      client.getCompany(),
      client.getCompanySummary(),
      client.getFinancialOverview(),
      client.getRiskCategories(),
    ]);
    const html = renderToStaticMarkup(
      <OverviewView
        company={company}
        summary={summary}
        overview={overview}
        riskCategories={riskCategories}
      />,
    );
    expect(html).toContain('Tarangini Packaging Private Limited');
    expect(html).toContain('Mixed With Concerns');
    expect(html).toContain('Moderate');
    expect(html).toContain('45.0/100');
    expect(html).toContain('NOT a credit score or probability of default');
    expect(html).toContain('2020-21');
    expect(html).toContain('CF-011');
    expect(html).toContain('CF-012');
  });

  it('renders Financial Performance with missing FY 2020-21 gap and CF-011 S1239 intact', async () => {
    const [overview, trends, fy2021] = await Promise.all([
      client.getFinancialOverview(),
      client.getFinancialTrends(),
      client.getFinancialMetricsByYear('2020-21'),
    ]);
    const html = renderToStaticMarkup(
      <FinancialPerformanceView
        overview={overview}
        trends={trends}
        selectedYear="2020-21"
        selectedMetricDetail={fy2021}
      />,
    );
    expect(html).toContain('MISSING');
    expect(html).toContain('Missing');
    expect(html).toContain('CF-011');
    expect(html).toContain('S1239');
    expect(html).toContain('8.91');
    expect(html).toContain('0.77');
    expect(html).toContain('Not comparable / Missing');
  });

  it('renders Risk Assessment with all 6 M3 categories and non-predictive caveats', async () => {
    const [summary, categories, assessment] = await Promise.all([
      client.getRiskSummary(),
      client.getRiskCategories(),
      client.getRiskAssessment(),
    ]);
    const html = renderToStaticMarkup(
      <RiskAssessmentView
        summary={summary}
        categories={categories}
        assessment={assessment}
      />,
    );
    expect(html).toContain('45.00 / 100');
    expect(html).toContain('Profitability');
    expect(html).toContain('Revenue Stability');
    expect(html).toContain('Performance Deterioration');
    expect(html).toContain('Financial Distress');
    expect(html).toContain('Data Reliability');
    expect(html).toContain('Reporting Disclosure');
    expect(html).toContain('NOT a probability of default');
  });

  it('renders Filings table distinguishing S1171 revised primary vs S1166 superseded and empty state', async () => {
    const fy2122 = await client.getFilings({ financialYear: '2021-22', recordType: 'financial' });
    const html = renderToStaticMarkup(<FilingsTableView data={fy2122} />);
    expect(html).toContain('S1171');
    expect(html).toContain('Revised Primary');
    expect(html).toContain('S1166');
    expect(html).toContain('Superseded');

    const empty = await client.getFilings({ filingType: 'NonexistentForm' });
    const emptyHtml = renderToStaticMarkup(<FilingsTableView data={empty} />);
    expect(emptyHtml).toContain('No matching filings');
  });

  it('renders Evidence table preserving quality_flagged and derived_from_m2 vs source_reported', async () => {
    const s1239Ev = await client.getEvidence({ filingId: 'S1239' });
    const html = renderToStaticMarkup(<EvidenceTableView data={s1239Ev} />);
    expect(html).toContain('EVD-020');
    expect(html).toContain('EVD-021');
    expect(html).toContain('EVD-022');
    expect(html).toContain('quality_flagged');
    expect(html).toContain('Source Reported');
    expect(html).toContain('Derived From M2');
    expect(html).toContain('8.91 lakhs');
    expect(html).toContain('8.64 percent');

    const emptyHtml = renderToStaticMarkup(
      <EmptyState title="No matching evidence references" />,
    );
    expect(emptyHtml).toContain('No matching evidence references');
  });

  it('renders Report viewer with all 10 M4 sections and evidence references', async () => {
    const report = await client.getReport();
    const html = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={report.reportSections[0]} />,
    );
    expect(html).toContain('M4 Report Sections (10)');
    expect(html).toContain('Executive Summary');
    expect(html).toContain('Filing-Level Evidence References');
    expect(html).toContain('EVD-001');
  });

  it('renders System Health showing API online and M1-M4 sources validated', async () => {
    const [apiHealth, dataHealth] = await Promise.all([
      client.getHealth(),
      client.getDataHealth(),
    ]);
    const html = renderToStaticMarkup(
      <SystemHealthView apiHealth={apiHealth} dataHealth={dataHealth} />,
    );
    expect(html).toContain('Online');
    expect(html).toContain('M1 Data Outputs');
    expect(html).toContain('M2 Data Outputs');
    expect(html).toContain('M3 Data Outputs');
    expect(html).toContain('M4 Data Outputs');
    expect(html).toContain('normalizedFilings');
    expect(html).toContain('companyReport');
  });
});
