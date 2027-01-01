import { useState } from 'react';
import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { RiskScoreDisplay } from '../components/RiskScoreDisplay.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import { DivergingBarChart } from '../components/charts/DivergingBarChart.tsx';
import { DonutChart } from '../components/charts/DonutChart.tsx';
import { HorizontalRiskBarChart } from '../components/charts/HorizontalRiskBarChart.tsx';
import {
  buildOverviewChartSeries,
  extractEvidenceOriginDistribution,
  extractEvidenceRoleDistribution,
  extractRiskDistribution,
} from '../components/charts/chartUtils.ts';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  CompanyIntelligenceReport,
  ReportSection,
  RiskCategoryItem,
} from '../types/frontend.types.ts';
import {
  formatHealthLabel,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLabel, formatLakhs, formatMarginPercent } from '../utils/formatters.ts';

function toConciseFinding(rawItem: string): string {
  const item = sanitizeBusinessText(rawItem);
  const firstColon = item.indexOf(':');
  if (firstColon > 0 && firstColon <= 28) {
    const tag = item.slice(0, firstColon).trim();
    const afterTag = item.slice(firstColon + 1).trim();
    const secondColon = afterTag.indexOf(':');
    if (secondColon > 0 && secondColon <= 90) {
      return `${tag}: ${afterTag.slice(0, secondColon).trim()}`;
    }
    const firstSentenceEnd = afterTag.indexOf('. ');
    if (firstSentenceEnd > 0 && firstSentenceEnd <= 130) {
      return `${tag}: ${afterTag.slice(0, firstSentenceEnd + 1)}`;
    }
    return afterTag.length > 130 ? `${tag}: ${afterTag.slice(0, 127)}...` : `${tag}: ${afterTag}`;
  }
  if (firstColon > 0 && firstColon <= 96) {
    const head = item.slice(0, firstColon).trim();
    const rest = item.slice(firstColon + 1).trim();
    const firstSentenceEnd = rest.indexOf('. ');
    if (firstSentenceEnd > 0 && firstSentenceEnd <= 140) {
      return `${head}: ${rest.slice(0, firstSentenceEnd + 1)}`;
    }
    if (rest.length <= 140) {
      return item;
    }
    return head;
  }
  const firstSentenceEnd = item.indexOf('. ');
  if (firstSentenceEnd > 0 && firstSentenceEnd <= 150) {
    return item.slice(0, firstSentenceEnd + 1);
  }
  return item.length > 150 ? `${item.slice(0, 147)}...` : item;
}

function getRecoveryYearsFromReport(report: CompanyIntelligenceReport): Set<string> {
  const years = new Set<string>();
  const obsList = report.performanceNarrative?.recoveryAndDeterioration ?? [];
  for (const obs of obsList) {
    if (obs.title.toLowerCase().includes('recovery') && obs.financialYears.length > 0) {
      years.add(obs.financialYears[obs.financialYears.length - 1]);
    }
  }
  return years;
}

interface ReportViewerProps {
  report: CompanyIntelligenceReport;
  activeSection: ReportSection;
  onSelectSection?: (sectionId: string) => void;
  defaultDetailsExpanded?: boolean;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  pdfError?: string | null;
  onDismissPdfError?: () => void;
}

/** Visual-first company intelligence report viewer: charts/cards above expandable details. */
export function ReportViewer({
  report,
  activeSection,
  onSelectSection,
  defaultDetailsExpanded = false,
  onDownloadPdf,
  isDownloadingPdf = false,
  pdfError = null,
  onDismissPdfError,
}: ReportViewerProps) {
  const chartSeries = buildOverviewChartSeries(report.financialOverview);
  const recoveryYears = getRecoveryYearsFromReport(report);
  const riskCategoryItems: RiskCategoryItem[] = report.riskNarrative.categories.map((c) => ({
    category: c.category,
    classification: c.classification,
    ordinalScore: c.ordinalScoreFromM3,
    weight: c.effectiveWeightFromM3,
    weightedContribution: c.weightedContributionFromM3,
    explanation: c.whyAssigned,
    categoryDefinition: c.categoryDefinition,
    supportingEvidenceIds: c.supportingEvidenceIds,
    supportingFilingIds: c.supportingFilingIds,
    m1IssueReferences: c.m1IssueReferences,
    limitations: c.limitations,
  }));

  const sanitizedItems = activeSection.contentItems.map((item) => sanitizeBusinessText(item));
  const sanitizedLimitations = activeSection.limitations.map((item) => sanitizeBusinessText(item));
  const concisePreview = sanitizedItems.slice(0, 5).map(toConciseFinding);
  const remainingCount = Math.max(sanitizedItems.length - concisePreview.length, 0);

  const renderSectionVisuals = () => {
    switch (activeSection.sectionId) {
      case 'executive-summary':
        return (
          <div style={{ marginBottom: '1rem' }}>
            <div className="status-mini-grid">
              <MetricCard
                label="Financial Health"
                value={formatHealthLabel(report.executiveSummary.overallFinancialHealthFromM3)}
                subtext={report.executiveSummary.reportingPeriodCovered}
              />
              <MetricCard
                label="Overall Financial Risk"
                value={`${formatLabel(report.executiveSummary.overallRiskClassificationFromM3)} (${report.executiveSummary.compositeScoreFromM3 ?? '—'}/100)`}
                subtext="Rules-based assessment · Not a credit score"
              />
              <MetricCard
                label="Reported / Expected FYs"
                value={`${report.executiveSummary.availableYearsCount} / ${report.executiveSummary.expectedYearsCount}`}
                subtext={`Missing: ${report.executiveSummary.missingYears.join(', ') || 'None'}`}
              />
            </div>
          </div>
        );

      case 'company-financial-overview':
      case 'revenue-performance':
        return (
          <div style={{ marginBottom: '1rem' }}>
            <TrendLineChart
              title="Revenue Performance (INR Lakhs)"
              subtitle="Line breaks across missing FY 2020-21; amber indicates a figure requiring data verification."
              unitLabel="INR Lakhs"
              points={chartSeries.revenue}
              strokeColor="var(--chart-rev)"
              valueFormatter={formatLakhs}
            />
          </div>
        );

      case 'profitability-analysis':
      case 'financial-trend-observations':
        return (
          <div className="grid-2" style={{ marginBottom: '1rem' }}>
            <DivergingBarChart
              title="Net Profit & Loss (INR Lakhs)"
              unitLabel="INR Lakhs"
              points={chartSeries.profit.map((p) => ({
                ...p,
                isRecovery: recoveryYears.has(p.label),
              }))}
              valueFormatter={formatLakhs}
            />
            <TrendLineChart
              title="Net Profit Margin (%)"
              unitLabel="Percent (%)"
              points={chartSeries.margin}
              strokeColor="var(--chart-margin)"
              showZeroLine
              highlightLosses
              valueFormatter={formatMarginPercent}
              compactFormatter={(v) => `${v.toFixed(1)}%`}
            />
          </div>
        );

      case 'financial-risk-assessment':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1rem' }}>
            <div className="grid-2">
              <HorizontalRiskBarChart categories={riskCategoryItems} />
              <DonutChart
                title="Risk Rating Distribution"
                centerLabel="Categories"
                slices={extractRiskDistribution(riskCategoryItems)}
              />
            </div>
          </div>
        );

      case 'financial-distress-indicators':
        return (
          <div className="status-mini-grid">
            {report.riskNarrative.distressIndicators.map((ind) => (
              <MetricCard
                key={ind.indicatorId}
                label={formatLabel(ind.severity)}
                value={
                  <span style={{ fontSize: '1.05rem' }}>
                    {sanitizeBusinessText(ind.indicatorName)}
                  </span>
                }
                subtext={`FY: ${ind.financialYears.join(', ')}`}
                badge={
                  <StatusBadge
                    label={formatLabel(ind.severity)}
                    tone={ind.severity === 'low' ? 'info' : 'warning'}
                  />
                }
              />
            ))}
          </div>
        );

      case 'data-reliability-and-reporting-limitations':
        return (
          <div className="status-mini-grid">
            <MetricCard
              label="Missing Reporting Years"
              value={report.dataReliability.missingFinancialYears.length}
              subtext={report.dataReliability.missingFinancialYears.map((m) => m.financialYear).join(', ') || 'None'}
              badge={<StatusBadge label="Missing" tone="missing" />}
            />
            <MetricCard
              label="Reporting-Unit Inconsistencies"
              value={report.dataReliability.unresolvedUnitAnomalies.length}
              subtext={report.dataReliability.unresolvedUnitAnomalies.map((u) => u.filingId).join(', ') || 'None'}
              badge={<StatusBadge label="Requires verification" tone="warning" />}
            />
            <MetricCard
              label="Revised Filings"
              value={report.dataReliability.revisedAndSupersededFilings.length}
              subtext="S1171 active · S1166 superseded"
              badge={<StatusBadge label="Resolved" tone="positive" />}
            />
            <MetricCard
              label="Filing-Date Order Reviews"
              value={report.dataReliability.chronologyAnomalies.length}
              subtext="Filing dates may differ from event dates"
              badge={<StatusBadge label="Review" tone="warning" />}
            />
          </div>
        );

      case 'filing-level-evidence-references':
        return (
          <div className="grid-2" style={{ marginBottom: '1rem' }}>
            <DonutChart
              title="Evidence Verification Breakdown"
              centerLabel="Evidence"
              slices={extractEvidenceRoleDistribution(report.evidenceReferences)}
            />
            <DonutChart
              title="Source Type Breakdown"
              centerLabel="Origins"
              slices={extractEvidenceOriginDistribution(report.evidenceReferences)}
            />
          </div>
        );

      case 'conclusion-and-assessment-limitations':
        return (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
            <RiskScoreDisplay
              classification={report.executiveSummary.overallRiskClassificationFromM3}
              score={report.executiveSummary.compositeScoreFromM3}
              caption="Final Financial Risk Summary"
            />
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="report-layout">
      <nav className="card section-nav" aria-label="Report sections">
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            fontWeight: 700,
            marginBottom: '0.3rem',
          }}
        >
          Report Sections ({report.reportSections.length})
        </div>
        {report.reportSections.map((sec) => (
          <button
            key={sec.sectionId}
            type="button"
            className={`section-nav-btn ${sec.sectionId === activeSection.sectionId ? 'active' : ''}`}
            onClick={() => onSelectSection?.(sec.sectionId)}
          >
            {sec.sectionNumber}. {sanitizeBusinessText(sec.title)}
          </button>
        ))}
      </nav>

      <article className="card" key={activeSection.sectionId}>
        <div className="card-header">
          <div>
            <div className="pill-row" style={{ marginBottom: '0.45rem' }}>
              <StatusBadge label={`Section ${activeSection.sectionNumber}`} tone="info" />
              <StatusBadge
                label={`v${report.reportMetadata.reportVersion.replace(/-m\d+$/i, '')}`}
                tone="neutral"
              />
            </div>
            <h2 className="card-title" style={{ fontSize: '1.22rem' }}>
              {sanitizeBusinessText(activeSection.title)}
            </h2>
          </div>
          <div className="pill-row">
            <StatusBadge label="Verified Filing Report" tone="neutral" />
            {onDownloadPdf ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onDownloadPdf}
                disabled={isDownloadingPdf}
                aria-busy={isDownloadingPdf}
                data-testid="download-pdf-btn"
              >
                {isDownloadingPdf ? 'Generating PDF...' : 'Download PDF'}
              </button>
            ) : null}
          </div>
        </div>

        {pdfError ? (
          <div
            className="callout callout-error"
            role="alert"
            style={{
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <span>
              <strong>PDF export failed:</strong> {pdfError}
            </span>
            {onDismissPdfError ? (
              <button
                type="button"
                className="btn"
                onClick={onDismissPdfError}
                aria-label="Dismiss PDF error"
              >
                Dismiss
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Visuals first */}
        {renderSectionVisuals()}

        {/* Concise Key Findings */}
        <div style={{ marginBottom: '0.75rem' }}>
          <div
            style={{
              fontSize: '0.74rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--accent-text)',
              marginBottom: '0.5rem',
            }}
          >
            Key Findings
          </div>
          <KeyFindingsList
            items={concisePreview}
            emptyMessage="No additional findings listed in this section."
          />
          {remainingCount > 0 ? (
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              + {remainingCount} additional item(s) available inside the detailed explanation below.
            </p>
          ) : null}
        </div>

        {/* Complete Original Report Content preserved inside expandable disclosure */}
        {sanitizedItems.length > 0 ? (
          <ExpandableDetails
            label={`View detailed explanation (${sanitizedItems.length} full items)`}
            expandedLabel="Hide detailed explanation"
            defaultExpanded={defaultDetailsExpanded}
          >
            <p style={{ margin: '0 0 0.65rem', fontWeight: 500, color: 'var(--text)' }}>
              {sanitizeBusinessText(activeSection.summary)}
            </p>
            <KeyFindingsList items={sanitizedItems} />
          </ExpandableDetails>
        ) : null}

        {sanitizedLimitations.length > 0 ? (
          <div style={{ marginTop: '1rem' }}>
            <DataQualityWarning
              title={`Section Caveats & Limitations (${sanitizedLimitations.length})`}
            >
              <ExpandableDetails
                label="View caveats and data limitations"
                expandedLabel="Hide caveats and data limitations"
                defaultExpanded={defaultDetailsExpanded}
              >
                <KeyFindingsList items={sanitizedLimitations} />
              </ExpandableDetails>
            </DataQualityWarning>
          </div>
        ) : null}

        {activeSection.relatedEvidenceIds.length > 0 ? (
          <ExpandableDetails
            label={`View linked evidence references (${activeSection.relatedEvidenceIds.length})`}
            expandedLabel="Hide linked evidence references"
            defaultExpanded={defaultDetailsExpanded}
          >
            <div className="pill-row">
              {activeSection.relatedEvidenceIds.map((eid) => (
                <span key={eid} className="badge badge-neutral mono">
                  {eid}
                </span>
              ))}
            </div>
          </ExpandableDetails>
        ) : null}
      </article>
    </div>
  );
}

export function ReportPage() {
  const [selectedSectionId, setSelectedSectionId] = useState<string>('executive-summary');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const reportState = useApiResource(() => apiClient.getReport(), []);
  const sectionState = useApiResource(
    () =>
      selectedSectionId
        ? apiClient.getReportSection(selectedSectionId)
        : Promise.resolve(null),
    [selectedSectionId],
  );

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    setPdfError(null);
    try {
      const { blob, filename } = await apiClient.downloadReportPdf();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setPdfError(
        error instanceof Error
          ? error.message
          : 'Unable to generate the PDF report. Please try again.',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  if (reportState.loading) return <LoadingState message="Loading company intelligence report..." />;
  if (reportState.error || !reportState.data) {
    return (
      <ErrorState
        error={reportState.error ?? new Error('Unable to load the company intelligence report.')}
        onRetry={reportState.reload}
      />
    );
  }

  const activeSection =
    sectionState.data ??
    reportState.data.reportSections.find((s) => s.sectionId === selectedSectionId) ??
    reportState.data.reportSections[0];

  return (
    <ReportViewer
      report={reportState.data}
      activeSection={activeSection}
      onSelectSection={(id) => setSelectedSectionId(id)}
      onDownloadPdf={() => void handleDownloadPdf()}
      isDownloadingPdf={isDownloadingPdf}
      pdfError={pdfError}
      onDismissPdfError={() => setPdfError(null)}
    />
  );
}
