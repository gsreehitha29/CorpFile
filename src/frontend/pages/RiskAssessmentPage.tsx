import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { RiskRatingList } from '../components/RiskRatingList.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/client.ts';
import type {
  FinancialRiskAssessmentOutput,
  RiskCategoriesPayload,
  RiskSummaryPayload,
} from '../types/frontend.types.ts';
import {
  PLAIN_EXPLANATIONS,
  getRiskCategoryDisplayName,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLabel, getRiskTone } from '../utils/formatters.ts';

interface RiskAssessmentViewProps {
  summary: RiskSummaryPayload;
  categories: RiskCategoriesPayload;
  assessment: FinancialRiskAssessmentOutput;
}

export function RiskAssessmentView({ summary, categories, assessment }: RiskAssessmentViewProps) {
  return (
    <>
      <section className="card">
        <h2 className="summary-headline">
          Overall Financial Risk: {formatLabel(summary.overallRiskClassification)}
        </h2>
        <p className="summary-meta">
          {PLAIN_EXPLANATIONS.riskMethodology} Not a credit score or a prediction of default.
        </p>
        <KeyFindingsList
          items={summary.mainRiskObservations.slice(0, 3).map(sanitizeBusinessText)}
        />
      </section>

      <SectionCard title="Six areas and why">
        <RiskRatingList categories={categories.categories} />
      </SectionCard>

      <SectionCard
        title="Warning signs"
        subtitle="Patterns in past filings. They do not predict what happens next."
      >
        {/* Desktop & Tablet Table */}
        <div className="table-wrap desktop-only">
          <table>
            <thead>
              <tr>
                <th>Sign</th>
                <th>Severity</th>
                <th>Years</th>
                <th>Evidence</th>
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
                <StatusBadge label={formatLabel(ind.severity)} tone={getRiskTone(ind.severity)} />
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

      <DataQualityWarning title="What this rating cannot tell you" tone="info">
        <ExpandableDetails label={`Show all limits (${summary.importantLimitations.length})`}>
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
