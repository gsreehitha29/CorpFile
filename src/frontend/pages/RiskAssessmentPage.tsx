import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { RiskScoreDisplay } from '../components/RiskScoreDisplay.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { DonutChart } from '../components/charts/DonutChart.tsx';
import { HorizontalRiskBarChart } from '../components/charts/HorizontalRiskBarChart.tsx';
import { extractRiskDistribution } from '../components/charts/chartUtils.ts';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  FinancialRiskAssessmentOutput,
  RiskCategoriesPayload,
  RiskSummaryPayload,
} from '../types/frontend.types.ts';
import {
  formatHealthLabel,
  getRiskCategoryDisplayName,
  getShortRiskReason,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLabel, getRiskTone } from '../utils/formatters.ts';

interface RiskAssessmentViewProps {
  summary: RiskSummaryPayload;
  categories: RiskCategoriesPayload;
  assessment: FinancialRiskAssessmentOutput;
}

export function RiskAssessmentView({
  summary,
  categories,
  assessment,
}: RiskAssessmentViewProps) {
  const distribution = extractRiskDistribution(categories.categories);

  return (
    <>
      <section className="hero-card">
        <div>
          <div className="hero-eyebrow">Financial Risk Assessment</div>
          <h2 className="hero-company">
            Overall Financial Risk: {formatLabel(summary.overallRiskClassification)}
          </h2>
          <p className="hero-meta">
            Company Financial Health:{' '}
            <strong>{formatHealthLabel(summary.financialHealthClassification)}</strong>
            {' · '}
            This is a rules-based financial risk assessment derived from available historical
            filings. It is not a credit score or probability of default.
          </p>
          <KeyFindingsList
            items={summary.mainRiskObservations.slice(0, 3).map(sanitizeBusinessText)}
          />
          <ExpandableDetails label="View detailed explanation">
            <p style={{ margin: '0 0 0.55rem' }}>{sanitizeBusinessText(summary.explanation)}</p>
            <p style={{ margin: '0 0 0.55rem', color: 'var(--text-muted)' }}>
              {sanitizeBusinessText(assessment.overallRiskAssessment.aggregationMethodology)}
            </p>
            <KeyFindingsList items={summary.mainRiskObservations.map(sanitizeBusinessText)} />
          </ExpandableDetails>
        </div>

        <RiskScoreDisplay
          classification={summary.overallRiskClassification}
          score={summary.compositeScore}
          caption="Composite Score"
        />
      </section>

      {/* Qualitative Risk Ratings & Distribution */}
      <div className="grid-2">
        <HorizontalRiskBarChart categories={categories.categories} />
        <DonutChart
          title="Risk Rating Distribution"
          subtitle="Count of the six assessment areas by current qualitative rating."
          centerLabel="Areas"
          slices={distribution}
        />
      </div>

      <div className="kpi-grid-4">
        <MetricCard
          label="Overall Financial Risk"
          value={formatLabel(summary.overallRiskClassification)}
          subtext="Rules-based historical summary"
          badge={<StatusBadge label="Rating" tone={getRiskTone(summary.overallRiskClassification)} />}
        />
        <MetricCard
          label="Composite Score"
          value={
            summary.compositeScore !== null
              ? `${summary.compositeScore.toFixed(0)} / 100`
              : 'Limited Data'
          }
          subtext="Not a credit score or default probability"
        />
        <MetricCard
          label="Financial Health"
          value={formatHealthLabel(summary.financialHealthClassification)}
          subtext="Strengths weighed vs losses & gaps"
          badge={
            <StatusBadge
              label="Health"
              tone={getRiskTone(summary.financialHealthClassification)}
            />
          }
        />
        <MetricCard
          label="Warning Indicators"
          value={assessment.riskIndicators.length}
          subtext="Observable historical signals"
        />
      </div>

      {/* Six Qualitative Risk Category Cards (No fabricated or repetitive numeric category scores) */}
      <div className="grid-2">
        {categories.categories.map((cat) => (
          <SectionCard
            key={cat.category}
            title={getRiskCategoryDisplayName(cat.category)}
            right={
              <StatusBadge
                label={`Rating: ${formatLabel(cat.classification)}`}
                tone={getRiskTone(cat.classification)}
              />
            }
          >
            <p style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <strong>Reason:</strong> {getShortRiskReason(cat.explanation)}
            </p>

            {cat.supportingFilingIds.length > 0 ? (
              <div className="pill-row" style={{ marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Source filings:
                </span>
                {cat.supportingFilingIds.slice(0, 6).map((fid) => (
                  <span key={fid} className="badge badge-neutral mono">
                    {fid}
                  </span>
                ))}
                {cat.supportingFilingIds.length > 6 ? (
                  <span className="badge badge-neutral">
                    +{cat.supportingFilingIds.length - 6} more
                  </span>
                ) : null}
              </div>
            ) : null}

            <ExpandableDetails label="View full explanation & evidence">
              <p style={{ margin: '0 0 0.55rem' }}>{sanitizeBusinessText(cat.explanation)}</p>
              <p style={{ margin: '0 0 0.55rem', color: 'var(--text-muted)' }}>
                <strong>What this evaluates:</strong> {sanitizeBusinessText(cat.categoryDefinition)}
              </p>
              {cat.supportingFilingIds.length > 0 ? (
                <div style={{ fontSize: '0.78rem', marginBottom: '0.45rem' }}>
                  <strong>All referenced filings:</strong>{' '}
                  <span className="mono">{cat.supportingFilingIds.join(', ')}</span>
                </div>
              ) : null}
              {cat.limitations.length > 0 ? (
                <KeyFindingsList items={cat.limitations.map(sanitizeBusinessText)} />
              ) : null}
            </ExpandableDetails>
          </SectionCard>
        ))}
      </div>

      <SectionCard
        title="Observable Warning Indicators"
        subtitle="Historical signals derived from reported revenue, profit, and margin filings. These do not predict insolvency or default."
        right={<StatusBadge label="Historical Only" tone="info" />}
      >
        <div className="table-scroll-hint" aria-hidden="true">
          Scroll horizontally to view all columns →
        </div>

        {/* Desktop & Tablet Table */}
        <div className="table-wrap desktop-only">
          <table>
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Severity</th>
                <th>Years</th>
                <th>Supporting Evidence & Notice</th>
              </tr>
            </thead>
            <tbody>
              {assessment.riskIndicators.map((ind) => (
                <tr key={ind.indicatorId}>
                  <td>
                    <strong>{sanitizeBusinessText(ind.indicatorName)}</strong>
                  </td>
                  <td>
                    <StatusBadge
                      label={formatLabel(ind.severity)}
                      tone={getRiskTone(ind.severity)}
                    />
                  </td>
                  <td className="mono nowrap">{ind.relatedFinancialYears.join(', ')}</td>
                  <td style={{ fontSize: '0.84rem' }}>
                    <div>{sanitizeBusinessText(ind.evidence)}</div>
                    {ind.relatedM1IssueIds.length > 0 ? (
                      <div style={{ marginTop: '0.25rem', color: 'var(--warning-fg)' }}>
                        Note: Affected by a reporting-unit inconsistency awaiting verification — not
                        proof of business failure.
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards (<= 640px) */}
        <div className="mobile-only mobile-card-list">
          {assessment.riskIndicators.map((ind) => (
            <article
              key={`mob-${ind.indicatorId}`}
              className={`mobile-data-card ${ind.relatedM1IssueIds.length > 0 ? 'row-flagged' : ''}`}
            >
              <div className="mobile-card-top">
                <strong style={{ fontSize: '0.92rem', lineHeight: 1.35 }}>
                  {sanitizeBusinessText(ind.indicatorName)}
                </strong>
                <StatusBadge
                  label={formatLabel(ind.severity)}
                  tone={getRiskTone(ind.severity)}
                />
              </div>
              <div style={{ marginBottom: '0.45rem' }}>
                <span
                  className="k"
                  style={{
                    display: 'block',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--text-muted)',
                    marginBottom: '0.1rem',
                  }}
                >
                  Financial Years
                </span>
                <span className="mono" style={{ fontSize: '0.84rem' }}>
                  {ind.relatedFinancialYears.join(', ')}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.85rem',
                  lineHeight: 1.48,
                  color: 'var(--text-secondary)',
                }}
              >
                {sanitizeBusinessText(ind.evidence)}
              </p>
              {ind.relatedM1IssueIds.length > 0 ? (
                <div className="timeline-warning">
                  <strong>Verification note:</strong> Affected by a reporting-unit inconsistency
                  awaiting verification — not proof of business failure.
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </SectionCard>

      <DataQualityWarning title="Assessment Scope Limitations" tone="info">
        <ExpandableDetails label={`View all scope limitations (${summary.importantLimitations.length})`}>
          <KeyFindingsList
            items={summary.importantLimitations.map((lim) => (
              <span>
                <strong>{getRiskCategoryDisplayName(lim.category)}:</strong>{' '}
                {sanitizeBusinessText(lim.description)}
              </span>
            ))}
          />
        </ExpandableDetails>
      </DataQualityWarning>
    </>
  );
}

export function RiskAssessmentPage() {
  const state = useApiResource(async () => {
    const [summary, categories, assessment] = await Promise.all([
      apiClient.getRiskSummary(),
      apiClient.getRiskCategories(),
      apiClient.getRiskAssessment(),
    ]);
    return { summary, categories, assessment };
  }, []);

  if (state.loading) return <LoadingState message="Loading financial risk assessment..." />;
  if (state.error || !state.data) {
    return (
      <ErrorState
        error={state.error ?? new Error('Unable to load risk assessment.')}
        onRetry={state.reload}
      />
    );
  }

  return <RiskAssessmentView {...state.data} />;
}
