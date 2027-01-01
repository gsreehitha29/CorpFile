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
import { Sidebar } from '../frontend/layouts/Sidebar.tsx';
import { TopHeader } from '../frontend/layouts/TopHeader.tsx';
import { EvidenceTableView } from '../frontend/pages/EvidencePage.tsx';
import { FilingsTableView } from '../frontend/pages/FilingsPage.tsx';
import { FinancialPerformanceView } from '../frontend/pages/FinancialPerformancePage.tsx';
import { OverviewView } from '../frontend/pages/OverviewPage.tsx';
import { ReportViewer } from '../frontend/pages/ReportPage.tsx';
import { RiskAssessmentView } from '../frontend/pages/RiskAssessmentPage.tsx';
import { SystemHealthView } from '../frontend/pages/SystemHealthPage.tsx';
import { buildCompanyTimeline, TimelineView } from '../frontend/pages/TimelinePage.tsx';
import {
  CorpFileApiError,
  createCorpFileApiClient,
  parseContentDispositionFilename,
} from '../frontend/services/apiClient.ts';
import {
  formatInrAmount,
  getShortRiskReason,
} from '../frontend/utils/businessCopy.ts';
import { formatLakhs, splitIntoContiguousSegments } from '../frontend/utils/formatters.ts';

describe('CorpFile Frontend — customer-facing copy, charts, search, timeline, and PDF export', () => {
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

  it('apiClient handles network failures and HTTP errors with friendly user-facing messages', async () => {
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
    expect(errHtml).toContain('Unable to load information');
    expect(errHtml).toContain('The service is temporarily unavailable.');
    expect(errHtml).not.toContain('API Error (');
    expect(errHtml).not.toContain('DATA_SOURCE_UNAVAILABLE');
    expect(errHtml).not.toContain('M5 API');

    const validationErrHtml = renderToStaticMarkup(
      <ErrorState
        error={
          new CorpFileApiError(
            400,
            'INVALID_QUERY_PARAM',
            'Search must be 100 characters or fewer.',
          )
        }
      />,
    );
    expect(validationErrHtml).toContain('Search must be 100 characters or fewer.');
  });

  it('formats positive, negative, and zero Indian currency amounts with leading minus sign', () => {
    expect(formatLakhs(102.3)).toBe('₹102.30 L');
    expect(formatLakhs(-3.1)).toBe('-₹3.10 L');
    expect(formatLakhs(-22.6)).toBe('-₹22.60 L');
    expect(formatLakhs(0)).toBe('₹0.00 L');
    expect(formatLakhs(-0)).toBe('₹0.00 L');
    expect(formatLakhs(null)).toBe('Missing');
    expect(formatInrAmount(12000000)).toBe('₹1,20,00,000');
    expect(formatInrAmount(-5000)).toBe('-₹5,000');
    expect(formatInrAmount(0)).toBe('₹0');
  });

  it('excludes System Health from customer navigation while preserving core routes', () => {
    const sidebarHtml = renderToStaticMarkup(
      <Sidebar
        activeRoute="overview"
        onNavigate={() => undefined}
        companyName="Tarangini Packaging Private Limited"
        open={false}
        onClose={() => undefined}
      />,
    );
    expect(sidebarHtml).toContain('Overview');
    expect(sidebarHtml).toContain('Financial Performance');
    expect(sidebarHtml).toContain('Risk Assessment');
    expect(sidebarHtml).toContain('Company Timeline');
    expect(sidebarHtml).toContain('Filings Explorer');
    expect(sidebarHtml).toContain('Evidence Explorer');
    expect(sidebarHtml).toContain('Company Intelligence Report');
    expect(sidebarHtml).not.toContain('System Health');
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

  it('renders Overview in plain business language without misleading growth % or internal codes', async () => {
    const [company, summary, overview, riskCategories, trends] = await Promise.all([
      client.getCompany(),
      client.getCompanySummary(),
      client.getFinancialOverview(),
      client.getRiskCategories(),
      client.getFinancialTrends(),
    ]);
    const html = renderToStaticMarkup(
      <OverviewView
        company={company}
        summary={summary}
        overview={overview}
        riskCategories={riskCategories}
        trends={trends}
      />,
    );
    expect(html).toContain('Tarangini Packaging Private Limited');
    expect(html).toContain('Mixed financial performance');
    expect(html).toContain('Moderate');
    expect(html).toContain('Not reliably comparable');
    expect(html).toContain(
      'The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
    );
    expect(html).not.toContain('45 / 100');
    expect(html).not.toContain('45/100');
    expect(html).not.toContain('45.00/100');
    expect(html).toContain('2020-21');
    expect(html).not.toContain('12521');
    expect(html).not.toContain('12,521');
    expect(html).not.toContain('CF-011');
    expect(html).not.toContain('CF-012');
    expect(html).not.toContain('mixed_with_concerns');
    expect(html).not.toContain('live M5 API');
    expect(html).not.toContain('Live M5 API');
    expect(html).not.toContain('M3 assessment');
    // Ensure Overview warning sentences are grammatically complete (no broken substitutions)
    expect(html).not.toContain('Unresolved unit anomaly the');
    expect(html).not.toContain('Chronology anomaly the');
    expect(html).not.toContain('₹-');
    expect(html).toContain(
      'The revenue and profit figures reported in filing S1239 require verification',
    );
    expect(html).toContain('unexpected order');
    expect(html).toContain('Financial information for FY 2020-21 is unavailable');
  });

  it('renders Financial Performance with missing gap, unreliable growth warning, and separate reported values', async () => {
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
    expect(html).toContain('Not reliably comparable');
    expect(html).toContain('S1239');
    expect(html).toContain('8.91');
    expect(html).toContain('0.77');
    expect(html).toContain('1,124.60');
    expect(html).not.toContain('12521');
    expect(html).not.toContain('12,521');
    expect(html).not.toContain('CF-011');
    expect(html).not.toContain('CAPPED');
  });

  it('renders Risk Assessment with overall 45/100 score and qualitative category cards (no repetitive 45)', async () => {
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
    expect(html).toContain('Overall Financial Risk: Moderate');
    expect(html).toContain(
      'The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
    );
    expect(html).toContain('Not a credit score');
    expect(html).not.toContain('45 / 100');
    expect(html).not.toContain('45/100');
    expect(html).not.toContain('45.00/100');
    expect(html).toContain('Profitability');
    expect(html).toContain('Revenue Stability');
    expect(html).toContain('Performance Deterioration');
    expect(html).toContain('Financial Distress');
    expect(html).toContain('Data Reliability');
    expect(html).toContain('Reporting and Disclosure');
    expect(html).not.toContain('M3');
    expect(html).not.toContain('CF-011');
    expect(html).not.toMatch(/ordinal score/i);
    expect(html).not.toContain('unresolved financial issue(s)');
    expect(html).toMatch(/some financial information requires further verification/i);
    expect(html).toContain('mobile-only mobile-card-list');

    const riskBarHtml = renderToStaticMarkup(
      <HorizontalRiskBarChart categories={categories.categories} />,
    );
    expect(riskBarHtml).toContain('Rating:');
    expect(riskBarHtml).not.toContain('>45<');
    expect(riskBarHtml).not.toContain('45 / 100');
    // No misleading equal-length progress bars and no mid-word truncation
    expect(riskBarHtml).not.toContain('risk-bar-track');
    expect(riskBarHtml).not.toContain('risk-bar-fill');
    expect(riskBarHtml).not.toContain('...');
    expect(riskBarHtml).not.toContain('…');
    for (const cat of categories.categories) {
      const desc = getShortRiskReason(cat.explanation, cat.category);
      expect(desc.endsWith('.')).toBe(true);
      expect(desc).not.toContain('...');
      expect(desc).not.toContain('…');
    }
  });

  it('renders Filings table and mobile cards distinguishing S1171 revised vs S1166 superseded and search empty states', async () => {
    const fy2122 = await client.getFilings({ financialYear: '2021-22', recordType: 'financial' });
    const html = renderToStaticMarkup(<FilingsTableView data={fy2122} />);
    expect(html).toContain('S1171');
    expect(html).toContain('Revised filing');
    expect(html).toContain('S1166');
    expect(html).toContain('Superseded');
    expect(html).toContain('desktop-only');
    expect(html).toContain('mobile-only');
    expect(html).not.toContain('CF-008');

    const emptySearch = await client.getFilings({ q: 'NoSuchDirector' });
    const emptySearchHtml = renderToStaticMarkup(
      <FilingsTableView data={emptySearch} isSearching />,
    );
    expect(emptySearchHtml).toContain('No matching records found. Try another name or filing ID.');
  });

  it('renders Evidence table in plain business labels distinguishing reported vs calculated values', async () => {
    const s1239Ev = await client.getEvidence({ filingId: 'S1239' });
    const html = renderToStaticMarkup(<EvidenceTableView data={s1239Ev} />);
    expect(html).toContain('EVD-020');
    expect(html).toContain('EVD-021');
    expect(html).toContain('EVD-022');
    expect(html).toContain('Requires data verification');
    expect(html).toContain('Reported in filing');
    expect(html).toContain('Calculated from reported figures');
    expect(html).toContain('8.91 lakhs');
    expect(html).toContain('8.64 percent');
    expect(html).not.toContain('quality_flagged');
    expect(html).not.toContain('Derived From M2');
    expect(html).not.toContain('CF-011');

    const emptyHtml = renderToStaticMarkup(
      <EmptyState title="No matching evidence references" />,
    );
    expect(emptyHtml).toContain('No matching evidence references');
  });

  it('renders Company Timeline strictly from real canonical filings with neutral chronology warning', async () => {
    const all = await client.getFilings({ limit: 100 });
    const events = buildCompanyTimeline(all.items);
    expect(events.length).toBe(18);
    expect(events.find((e) => e.filingId === 'S1001')?.description).toContain('Meera Joshi');
    expect(events.find((e) => e.filingId === 'S1130')?.title).toContain('Arvind Rao');
    expect(events.find((e) => e.filingId === 'S1131')?.title).toContain('Farah Khan');
    expect(events.find((e) => e.filingId === 'S1190')?.hasChronologyWarning).toBe(true);
    expect(events.find((e) => e.filingId === 'S1102')?.hasChronologyWarning).toBe(true);

    const tlHtml = renderToStaticMarkup(<TimelineView records={all.items} />);
    expect(tlHtml).toContain('All events');
    expect(tlHtml).toContain('Directors');
    expect(tlHtml).toContain('Shareholders');
    expect(tlHtml).toContain('Loans');
    expect(tlHtml).toContain('Financial filings');
    expect(tlHtml).toContain('Other corporate events');
    expect(tlHtml).toContain('Loan Chronology Requires Verification');
    expect(tlHtml).toContain('not as proof of misconduct');
    expect(tlHtml).not.toContain('CF-012');
    expect(tlHtml).not.toContain('CF-011');

    const emptyTlHtml = renderToStaticMarkup(<TimelineView records={[]} />);
    expect(emptyTlHtml).toContain('Information not available in current filings');
  });

  it('renders Report viewer with business labels, concise findings, full details expandable, and Download PDF button', async () => {
    const report = await client.getReport();
    const section = report.reportSections[0];

    const collapsedHtml = renderToStaticMarkup(
      <ReportViewer
        report={report}
        activeSection={section}
        onDownloadPdf={() => undefined}
      />,
    );
    expect(collapsedHtml).toContain('Report Sections (10)');
    expect(collapsedHtml).toContain('Executive Summary');
    expect(collapsedHtml).toContain('Verified Filing Report');
    expect(collapsedHtml).toContain('Download PDF');
    expect(collapsedHtml).toContain('data-testid="download-pdf-btn"');
    expect(collapsedHtml).toContain('aria-expanded="false"');
    expect(collapsedHtml).not.toContain('M4 Report Sections');
    expect(collapsedHtml).not.toContain('Deterministic M4 Output');
    expect(collapsedHtml).not.toContain('Overall Risk (M3)');
    expect(collapsedHtml).not.toContain('12521');

    const expandedHtml = renderToStaticMarkup(
      <ReportViewer
        report={report}
        activeSection={section}
        defaultDetailsExpanded
      />,
    );
    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('EVD-001');
    expect(expandedHtml).not.toContain('CF-011');
  });

  it('renders ThemeToggle, TopHeader (without Live M5 API badge), RiskScoreDisplay, and ExpandableDetails', () => {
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
    expect(headerHtml).not.toContain('Live M5 API');

    const gaugeHtml = renderToStaticMarkup(
      <RiskScoreDisplay classification="moderate" />,
    );
    expect(gaugeHtml).toContain('Moderate');
    expect(gaugeHtml).toContain(
      'The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
    );
    expect(gaugeHtml).toContain('Not a credit score or probability of default');
    expect(gaugeHtml).not.toContain('45');
    expect(gaugeHtml).not.toContain('/ 100');

    const closedDetails = renderToStaticMarkup(
      <ExpandableDetails label="View details">
        <p>Detailed explanation text</p>
      </ExpandableDetails>,
    );
    expect(closedDetails).toContain('aria-expanded="false"');
    expect(closedDetails).not.toContain('Detailed explanation text');

    const openDetails = renderToStaticMarkup(
      <ExpandableDetails label="View details" defaultExpanded>
        <p>Detailed explanation text</p>
      </ExpandableDetails>,
    );
    expect(openDetails).toContain('aria-expanded="true"');
    expect(openDetails).toContain('Detailed explanation text');
  });

  it('excludes unreliable revenue growth percentages from chart bars and preserves PDF download contract', async () => {
    const [overview, trends, categories, report] = await Promise.all([
      client.getFinancialOverview(),
      client.getFinancialTrends(),
      client.getRiskCategories(),
      client.getReport(),
    ]);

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
    // FY 2023-24 and FY 2024-25 must NOT plot distorted extreme percentage bars
    expect(growthSeries.find((g) => g.label === '2023-24')).toMatchObject({
      value: null,
      hasWarning: true,
      isUnreliableComparison: true,
    });
    expect(growthSeries.find((g) => g.label === '2024-25')).toMatchObject({
      value: null,
      hasWarning: true,
      isUnreliableComparison: true,
    });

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
        valueFormatter={(v) => `${v.toFixed(2)}%`}
      />,
    );
    expect(growthHtml).toContain('N/C');
    expect(growthHtml).toContain('Missing');
    expect(growthHtml).toContain('Not reliably comparable (N/C)');
    expect(growthHtml).not.toContain('12521');
    expect(growthHtml).not.toContain('CF-011');
    expect(growthHtml).not.toContain('CAPPED');

    const compHtml = renderToStaticMarkup(
      <ComparisonBarChart overview={overview} recoveryYears={new Set(['2017-18'])} />,
    );
    expect(compHtml).toContain('Revenue vs. Net Profit — Revenue (INR Lakhs)');
    expect(compHtml).toContain('Net Profit');
    expect(compHtml).toContain('RECOVERY');
    expect(compHtml).toContain('MISSING');

    const riskDist = extractRiskDistribution(categories.categories);
    expect(riskDist.reduce((sum, s) => sum + s.count, 0)).toBe(6);

    const roleDist = extractEvidenceRoleDistribution(report.evidenceReferences);
    expect(roleDist.reduce((sum, s) => sum + s.count, 0)).toBe(29);
    expect(roleDist.find((s) => s.label === 'Requires data verification')?.count).toBe(3);

    const originDist = extractEvidenceOriginDistribution(report.evidenceReferences);
    expect(originDist.reduce((sum, s) => sum + s.count, 0)).toBe(29);
    expect(originDist.find((s) => s.label === 'Calculated from reported figures')?.count).toBe(8);

    const donutHtml = renderToStaticMarkup(
      <DonutChart title="Evidence Roles" centerLabel="Evidence" slices={roleDist} />,
    );
    expect(donutHtml).toContain('29');
    expect(donutHtml).toContain('Requires data verification');

    const fpHtml = renderToStaticMarkup(
      <FinancialPerformanceView overview={overview} trends={trends} />,
    );
    expect(fpHtml).toContain('Revenue Trend (INR Lakhs)');
    expect(fpHtml).toContain('Net Profit &amp; Loss Trend (INR Lakhs)');
    expect(fpHtml).toContain('Year-on-Year Revenue Growth (%)');
    expect(fpHtml).toContain('Net Profit Margin Trend (%)');
    expect(fpHtml).toContain('Revenue vs. Net Profit');

    const riskSection = report.reportSections.find(
      (s) => s.sectionId === 'financial-risk-assessment',
    )!;
    const riskReportHtml = renderToStaticMarkup(
      <ReportViewer report={report} activeSection={riskSection} defaultDetailsExpanded />,
    );
    expect(riskReportHtml).toContain(
      'The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
    );
    expect(riskReportHtml).toMatch(/some financial information requires further verification/i);
    expect(riskReportHtml).not.toMatch(/ordinal score/i);
    expect(riskReportHtml).not.toContain('45×25.0%=11.25');
    expect(riskReportHtml).not.toContain('Diagnostic overlap metadata');
    expect(riskReportHtml).not.toContain('unresolved financial issue(s)');

    const evSection = report.reportSections.find(
      (s) => s.sectionId === 'filing-level-evidence-references',
    )!;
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
    expect(errorHtml).toContain('Dismiss');

    // PDF download contract remains intact
    expect(
      parseContentDispositionFilename(
        'attachment; filename="corpfile-tarangini-packaging-financial-report.pdf"',
      ),
    ).toBe('corpfile-tarangini-packaging-financial-report.pdf');
    expect(parseContentDispositionFilename('attachment; filename="not-a-pdf.exe"')).toBe(
      'corpfile-executive-report.pdf',
    );
    expect(parseContentDispositionFilename(null)).toBe('corpfile-executive-report.pdf');

    const downloaded = await client.downloadReportPdf();
    expect(downloaded.filename).toBe('corpfile-tarangini-packaging-financial-report.pdf');
    expect(downloaded.blob.type).toBe('application/pdf');
    expect(downloaded.blob.size).toBeGreaterThan(20_000);
  });

  it('renders System Health in plain business labels with no internal milestone codes', async () => {
    const [apiHealth, dataHealth] = await Promise.all([
      client.getHealth(),
      client.getDataHealth(),
    ]);
    const html = renderToStaticMarkup(
      <SystemHealthView apiHealth={apiHealth} dataHealth={dataHealth} />,
    );
    expect(html).toContain('Online');
    expect(html).toContain('Filing Records');
    expect(html).toContain('Financial Analysis');
    expect(html).toContain('Risk Assessment');
    expect(html).toContain('Intelligence Report');
    expect(html).not.toContain('M1 Data Outputs');
    expect(html).not.toContain('M5 API Status');
  });
});
