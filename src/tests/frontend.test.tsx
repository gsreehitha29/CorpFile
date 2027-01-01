import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCorpFileApp } from '../api/app.ts';
import { ComparisonBarChart } from '../frontend/components/charts/ComparisonBarChart.tsx';
import { DivergingBarChart } from '../frontend/components/charts/DivergingBarChart.tsx';
import { DonutChart } from '../frontend/components/charts/DonutChart.tsx';
import { HorizontalRiskBarChart } from '../frontend/components/charts/HorizontalRiskBarChart.tsx';
import {
  extractEvidenceOriginDistribution,
  extractEvidenceRoleDistribution,
  extractRevenueGrowthSeries,
  extractRiskDistribution,
} from '../frontend/components/charts/chartUtils.ts';
import { ExpandableDetails } from '../frontend/components/ExpandableDetails.tsx';
import { RiskScoreDisplay } from '../frontend/components/RiskScoreDisplay.tsx';
import { EmptyState, ErrorState } from '../frontend/components/StatePanels.tsx';
import { ThemeToggle } from '../frontend/components/ThemeToggle.tsx';
import { ThemeProvider } from '../frontend/context/ThemeContext.tsx';
import { TopHeader } from '../frontend/layouts/TopHeader.tsx';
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
  parseContentDispositionFilename,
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
    expect(html).toContain('45 / 100');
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

  it('renders Report viewer with concise findings by default and full original content expandable', async () => {
    const report = await client.getReport();
    const section = report.reportSections[0];

    const collapsedHtml = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={section} />,
    );
    expect(collapsedHtml).toContain('M4 Report Sections (10)');
    expect(collapsedHtml).toContain('Executive Summary');
    expect(collapsedHtml).toContain('Key Findings');
    expect(collapsedHtml).toContain('Positive: Consistent profitability across majority of reliable years');
    expect(collapsedHtml).toContain('aria-expanded="false"');
    expect(collapsedHtml).toContain('View detailed explanation');

    const expandedHtml = renderToStaticMarkup(
      <ReportViewer
        report={report}
        activeSection={section}
        defaultDetailsExpanded
      />,
    );
    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('Hide detailed explanation');
    expect(expandedHtml).toContain('EVD-001');
    // Every original M4 content item stays intact when expanded
    for (const item of section.contentItems) {
      expect(expandedHtml).toContain(item.slice(0, 40));
    }
  });

  it('renders ThemeToggle, TopHeader company name, RiskScoreDisplay, and ExpandableDetails accessibly', () => {
    const darkToggle = renderToStaticMarkup(
      <ThemeProvider initialTheme="dark">
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(darkToggle).toContain('Switch to light theme');
    expect(darkToggle).toContain('aria-pressed="false"');

    const lightToggle = renderToStaticMarkup(
      <ThemeProvider initialTheme="light">
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(lightToggle).toContain('Switch to dark theme');
    expect(lightToggle).toContain('aria-pressed="true"');

    const headerHtml = renderToStaticMarkup(
      <ThemeProvider initialTheme="dark">
        <TopHeader
          companyName="Tarangini Packaging Private Limited"
          reportingPeriod="FY 2016-17 to FY 2024-25"
          onToggleMenu={() => undefined}
        />
      </ThemeProvider>,
    );
    expect(headerHtml).toContain('Tarangini Packaging Private Limited');
    expect(headerHtml).toContain('data-testid="header-company-name"');

    const gaugeHtml = renderToStaticMarkup(
      <RiskScoreDisplay classification="moderate" score={45} />,
    );
    expect(gaugeHtml).toContain('45');
    expect(gaugeHtml).toContain('/ 100');
    expect(gaugeHtml).toContain('Moderate');
    expect(gaugeHtml).toContain('NOT a credit score or probability of default');

    const closedDetails = renderToStaticMarkup(
      <ExpandableDetails label="View details">
        <p>Detailed M2 text</p>
      </ExpandableDetails>,
    );
    expect(closedDetails).toContain('aria-expanded="false"');
    expect(closedDetails).not.toContain('Detailed M2 text');

    const openDetails = renderToStaticMarkup(
      <ExpandableDetails label="View details" defaultExpanded>
        <p>Detailed M2 text</p>
      </ExpandableDetails>,
    );
    expect(openDetails).toContain('aria-expanded="true"');
    expect(openDetails).toContain('Detailed M2 text');
  });

  it('extracts M2 revenue growth series verbatim, preserves gaps, and renders Charts A-E, Risk Bars, and Donuts', async () => {
    const [overview, trends, categories, report] = await Promise.all([
      client.getFinancialOverview(),
      client.getFinancialTrends(),
      client.getRiskCategories(),
      client.getReport(),
    ]);

    // M2 revenue growth series verbatim
    const growthSeries = extractRevenueGrowthSeries(overview, trends);
    expect(growthSeries).toHaveLength(9);
    expect(growthSeries.find((g) => g.label === '2020-21')).toMatchObject({
      value: null,
      displayLabel: 'Missing',
    });
    expect(growthSeries.find((g) => g.label === '2021-22')).toMatchObject({
      value: null,
      displayLabel: 'N/A',
    });
    expect(growthSeries.find((g) => g.label === '2023-24')).toMatchObject({
      hasWarning: true,
      isExtremeBaselineDistorted: false,
    });
    expect(growthSeries.find((g) => g.label === '2024-25')).toMatchObject({
      hasWarning: true,
      isExtremeBaselineDistorted: true,
    });

    // DivergingBarChart renders capped extreme bar, MISSING gap, and tooltips
    const growthHtml = renderToStaticMarkup(
      <DivergingBarChart
        title="Revenue Growth"
        unitLabel="Percent (%)"
        points={growthSeries.map((g) => ({
          label: g.label,
          value: g.value,
          status: g.hasWarning ? 'affected_by_data_quality_issue' : 'calculated',
          hasWarning: g.hasWarning,
          filingId: g.filingId,
          displayLabel: g.displayLabel,
        }))}
        visualCapAbs={500}
        valueFormatter={(v) => `${v.toFixed(2)}%`}
      />,
    );
    expect(growthHtml).toContain('CAPPED');
    expect(growthHtml).toContain('Missing');
    expect(growthHtml).toContain('CF-011 quality-flagged');
    expect(growthHtml).toContain('12521.8%');

    // ComparisonBarChart dual independent panels + RECOVERY marker
    const compHtml = renderToStaticMarkup(<ComparisonBarChart overview={overview} />);
    expect(compHtml).toContain('Revenue Panel');
    expect(compHtml).toContain('Profit &amp; Loss Panel');
    expect(compHtml).toContain('RECOVERY');
    expect(compHtml).toContain('MISSING');

    // HorizontalRiskBarChart renders all 6 M3 categories
    const riskBarHtml = renderToStaticMarkup(
      <HorizontalRiskBarChart categories={categories.categories} />,
    );
    expect(riskBarHtml).toContain('Profitability');
    expect(riskBarHtml).toContain('Revenue Stability');
    expect(riskBarHtml).toContain('Performance Deterioration');
    expect(riskBarHtml).toContain('Financial Distress');
    expect(riskBarHtml).toContain('Data Reliability');
    expect(riskBarHtml).toContain('Reporting Disclosure');

    // Risk & Evidence Donut distributions strictly match API counts
    const riskDist = extractRiskDistribution(categories.categories);
    expect(riskDist.reduce((sum, s) => sum + s.count, 0)).toBe(6);

    const roleDist = extractEvidenceRoleDistribution(report.evidenceReferences);
    expect(roleDist.reduce((sum, s) => sum + s.count, 0)).toBe(29);
    expect(roleDist.find((s) => s.label === 'Quality Flagged')?.count).toBe(3);

    const originDist = extractEvidenceOriginDistribution(report.evidenceReferences);
    expect(originDist.reduce((sum, s) => sum + s.count, 0)).toBe(29);
    expect(originDist.find((s) => s.label === 'Derived From M2')?.count).toBe(8);

    const donutHtml = renderToStaticMarkup(
      <DonutChart title="Evidence Roles" centerLabel="Evidence" slices={roleDist} />,
    );
    expect(donutHtml).toContain('29');
    expect(donutHtml).toContain('Quality Flagged');

    // FinancialPerformanceView renders Charts A through E
    const fpHtml = renderToStaticMarkup(
      <FinancialPerformanceView overview={overview} trends={trends} />,
    );
    expect(fpHtml).toContain('Chart A');
    expect(fpHtml).toContain('Chart B');
    expect(fpHtml).toContain('Chart C');
    expect(fpHtml).toContain('Chart D');
    expect(fpHtml).toContain('Revenue vs. Net Profit');

    // Visual-first report section embeds risk charts & evidence donuts
    const riskSection = report.reportSections.find(
      (s) => s.sectionId === 'financial-risk-assessment',
    )!;
    const riskReportHtml = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={riskSection} />,
    );
    expect(riskReportHtml).toContain('Risk Category Comparison');
    expect(riskReportHtml).toContain('Risk Classification Distribution');

    const evSection = report.reportSections.find(
      (s) => s.sectionId === 'filing-level-evidence-references',
    )!;
    const evReportHtml = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={evSection} />,
    );
    expect(evReportHtml).toContain('Evidence Role Breakdown');
    expect(evReportHtml).toContain('Value Origin Breakdown');

    // Download PDF button states & error banner without blocking section navigation
    const idleHtml = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={evSection} onDownloadPdf={() => undefined} />,
    );
    expect(idleHtml).toContain('Download PDF');
    expect(idleHtml).toContain('data-testid="download-pdf-btn"');
    expect(idleHtml).toContain('M4 Report Sections (10)');

    const loadingHtml = renderToStaticMarkup(
      <ReportViewer
        report={report}
        activeSection={evSection}
        onDownloadPdf={() => undefined}
        isDownloadingPdf
      />,
    );
    expect(loadingHtml).toContain('Generating PDF...');
    expect(loadingHtml).toContain('disabled=""');

    const errorHtml = renderToStaticMarkup(
      <ReportViewer
        report={report}
        activeSection={evSection}
        onDownloadPdf={() => undefined}
        pdfError="Backend unavailable."
        onDismissPdfError={() => undefined}
      />,
    );
    expect(errorHtml).toContain('PDF export failed:');
    expect(errorHtml).toContain('Backend unavailable.');
    expect(errorHtml).toContain('Dismiss');

    // apiClient.downloadReportPdf() + safe Content-Disposition parsing & fallback
    expect(
      parseContentDispositionFilename(
        'attachment; filename="corpfile-tarangini-packaging-m4-report.pdf"',
      ),
    ).toBe('corpfile-tarangini-packaging-m4-report.pdf');
    expect(parseContentDispositionFilename('attachment; filename="not-a-pdf.exe"')).toBe(
      'corpfile-executive-report.pdf',
    );
    expect(parseContentDispositionFilename(null)).toBe('corpfile-executive-report.pdf');

    const downloaded = await client.downloadReportPdf();
    expect(downloaded.filename).toBe('corpfile-tarangini-packaging-m4-report.pdf');
    expect(downloaded.blob.type).toBe('application/pdf');
    expect(downloaded.blob.size).toBeGreaterThan(20_000);

    const offlineClient = createCorpFileApiClient({
      baseUrl: 'http://127.0.0.1:1/api/v1',
      fetchImpl: () => Promise.reject(new TypeError('fetch failed')),
    });
    await expect(offlineClient.downloadReportPdf()).rejects.toMatchObject({
      name: 'CorpFileApiError',
      code: 'NETWORK_UNAVAILABLE',
    });

    const wrongTypeClient = createCorpFileApiClient({
      baseUrl,
      fetchImpl: () =>
        Promise.resolve(
          new Response('<html>oops</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
        ),
    });
    await expect(wrongTypeClient.downloadReportPdf()).rejects.toMatchObject({
      name: 'CorpFileApiError',
      code: 'INVALID_RESPONSE',
    });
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
