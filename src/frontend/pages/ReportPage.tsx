import { useState } from 'react';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  CompanyIntelligenceReport,
  ReportSection,
} from '../types/frontend.types.ts';

interface ReportViewerProps {
  report: CompanyIntelligenceReport;
  activeSection: ReportSection;
  onSelectSection?: (sectionId: string) => void;
}

export function ReportViewer({
  report,
  activeSection,
  onSelectSection,
}: ReportViewerProps) {
  return (
    <div className="report-layout">
      <nav className="card section-nav" aria-label="Report sections">
        <strong style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
          M4 Report Sections ({report.reportSections.length})
        </strong>
        {report.reportSections.map((sec) => (
          <button
            key={sec.sectionId}
            type="button"
            className={`section-nav-btn ${sec.sectionId === activeSection.sectionId ? 'active' : ''}`}
            onClick={() => onSelectSection?.(sec.sectionId)}
          >
            {sec.sectionNumber}. {sec.title}
          </button>
        ))}
      </nav>

      <article className="card">
        <div className="card-header">
          <div>
            <span className="badge badge-info" style={{ marginBottom: '0.4rem' }}>
              Section {activeSection.sectionNumber} · v{report.reportMetadata.reportVersion}
            </span>
            <h2 className="card-title" style={{ fontSize: '1.2rem' }}>
              {activeSection.title}
            </h2>
          </div>
          <StatusBadge label="Deterministic M4 Output" tone="neutral" />
        </div>

        <p style={{ margin: '0 0 1rem', fontSize: '0.92rem', color: 'var(--text)' }}>
          {activeSection.summary}
        </p>

        {activeSection.contentItems.length > 0 ? (
          <ul className="bullet-list" style={{ marginBottom: '1rem' }}>
            {activeSection.contentItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        ) : null}

        {activeSection.relatedEvidenceIds.length > 0 ? (
          <div className="detail-panel">
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Linked Evidence References ({activeSection.relatedEvidenceIds.length})
            </div>
            <div className="pill-row" style={{ marginTop: '0.4rem' }}>
              {activeSection.relatedEvidenceIds.map((eid) => (
                <span key={eid} className="badge badge-neutral mono">
                  {eid}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {activeSection.limitations.length > 0 ? (
          <div className="callout callout-warning" style={{ marginTop: '1rem' }}>
            <strong>Section Limitations</strong>
            <ul className="bullet-list" style={{ marginTop: '0.4rem' }}>
              {activeSection.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </article>
    </div>
  );
}

export function ReportPage() {
  const [selectedSectionId, setSelectedSectionId] = useState<string>('executive-summary');

  const reportState = useApiResource(() => apiClient.getReport(), []);
  const sectionState = useApiResource(
    () =>
      selectedSectionId
        ? apiClient.getReportSection(selectedSectionId)
        : Promise.resolve(null),
    [selectedSectionId],
  );

  if (reportState.loading) return <LoadingState message="Loading M4 intelligence report..." />;
  if (reportState.error || !reportState.data) {
    return (
      <ErrorState
        error={reportState.error ?? new Error('Unable to load M4 report.')}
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
    />
  );
}
