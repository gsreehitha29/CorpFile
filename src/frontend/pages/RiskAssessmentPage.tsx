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
          <div className="hero-eyebrow">Deterministic M3 Risk Framework</div>
          <h2 className="hero-company">
            {formatLabel(summary.overallRiskClassification)} Overall Risk
          </h2>
          <p className="hero-meta">
            Company Financial Health:{' '}
            <strong>{formatLabel(summary.financialHealthClassification)}</strong> · 6 risk categories
            aggregated via weighted ordinal scoring
          </p>
          <KeyFindingsList items={summary.mainRiskObservations.slice(0, 3)} />
          <ExpandableDetails label="View detailed explanation">
            <p style={{ margin: '0 0 0.55rem' }}>{summary.explanation}</p>
            <p style={{ margin: '0 0 0.55rem', color: 'var(--text-muted)' }}>
              {assessment.overallRiskAssessment.aggregationMethodology}
            </p>
            <KeyFindingsList items={summary.mainRiskObservations} />
          </ExpandableDetails>
        </div>

        <RiskScoreDisplay
          classification={summary.overallRiskClassification}
          score={summary.compositeScore}
          caption="Composite Score (M3)"
        />
      </section>

      {/* Primary Risk Visualizations */}
      <div className="grid-2">
        <HorizontalRiskBarChart categories={categories.categories} />
        <DonutChart
          title="Risk Category Distribution"
          subtitle="Count of the 6 M3 categories by actual classification level."
          centerLabel="Categories"
          slices={distribution}
        />
      </div>

      <div className="kpi-grid-4">
        <MetricCard
          label="Overall Risk Classification"
          value={formatLabel(summary.overallRiskClassification)}
          subtext="6-category heuristic summary"
          badge={<StatusBadge label="M3" tone={getRiskTone(summary.overallRiskClassification)} />}
        />
        <MetricCard
          label="Composite Risk Score"
          value={
            summary.compositeScore !== null
              ? `${summary.compositeScore.toFixed(2)} / 100`
              : 'Insufficient Data'
          }
          subtext="NOT a probability of default"
        />
        <MetricCard
          label="Company Financial Health"
          value={formatLabel(summary.financialHealthClassification)}
          subtext="Strengths vs losses & gaps"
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
          subtext="Observable signals only"
        />
      </div>

      {/* Six Risk Category Cards */}
      <div className="grid-2">
        {categories.categories.map((cat) => (
          <SectionCard
            key={cat.category}
            title={formatLabel(cat.category)}
            right={
              <StatusBadge
                label={formatLabel(cat.classification)}
                tone={getRiskTone(cat.classification)}
              />
            }
          >
            <div className="detail-grid" style={{ marginTop: 0, marginBottom: '0.7rem' }}>
              <div className="detail-kv">
                <div className="k">Ordinal Score</div>
                <div className="mono">{cat.ordinalScore ?? 'N/A'}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Weight</div>
                <div className="mono">
                  {cat.weight !== null ? `${(cat.weight * 100).toFixed(1)}%` : 'N/A'}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Contribution</div>
                <div className="mono">
                  {cat.weightedContribution !== null
                    ? cat.weightedContribution.toFixed(2)
                    : 'N/A'}
                </div>
              </div>
            </div>

            {cat.m1IssueReferences.length > 0 ? (
              <div className="pill-row" style={{ marginBottom: '0.5rem' }}>
                {cat.m1IssueReferences.map((id) => (
                  <StatusBadge key={id} label={`M1: ${id}`} tone="warning" />
                ))}
              </div>
            ) : null}

            <ExpandableDetails label="View detailed explanation">
              <p style={{ margin: '0 0 0.55rem' }}>{cat.explanation}</p>
              <p style={{ margin: '0 0 0.55rem', color: 'var(--text-muted)' }}>
                <strong>Scope:</strong> {cat.categoryDefinition}
              </p>
              {cat.supportingEvidenceIds.length > 0 ? (
                <div style={{ fontSize: '0.78rem', marginBottom: '0.45rem' }}>
                  <strong>Evidence IDs:</strong>{' '}
                  <span className="mono">{cat.supportingEvidenceIds.join(', ')}</span>
                </div>
              ) : null}
              {cat.limitations.length > 0 ? (
                <KeyFindingsList items={cat.limitations} />
              ) : null}
            </ExpandableDetails>
          </SectionCard>
        ))}
      </div>

      <SectionCard
        title="Observable Distress Warning Indicators"
        subtitle="Non-predictive signals derived from available revenue, profit, and margin filings."
        right={<StatusBadge label="Non-predictive" tone="info" />}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Indicator</th>
                <th>Severity</th>
                <th>Years</th>
                <th>Evidence & Caveat</th>
              </tr>
            </thead>
            <tbody>
              {assessment.riskIndicators.map((ind) => (
                <tr key={ind.indicatorId}>
                  <td className="mono nowrap">{ind.indicatorId}</td>
                  <td>
                    <strong>{ind.indicatorName}</strong>
                  </td>
                  <td>
                    <StatusBadge
                      label={formatLabel(ind.severity)}
                      tone={getRiskTone(ind.severity)}
                    />
                  </td>
                  <td className="mono nowrap">{ind.relatedFinancialYears.join(', ')}</td>
                  <td style={{ fontSize: '0.84rem' }}>
                    <div>{ind.evidence}</div>
                    {ind.relatedM1IssueIds.length > 0 ? (
                      <div style={{ marginTop: '0.25rem', color: 'var(--warning-fg)' }}>
                        Caveat: Tied to {ind.relatedM1IssueIds.join(', ')} — not proof of business
                        failure.
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <DataQualityWarning title="Important Scope Limitations" tone="info">
        <ExpandableDetails label={`View all scope limitations (${summary.importantLimitations.length})`}>
          <KeyFindingsList
            items={summary.importantLimitations.map((lim) => (
              <span>
                <strong>{lim.relatedM1IssueId ?? formatLabel(lim.category)}:</strong>{' '}
                {lim.description}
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

  if (state.loading) return <LoadingState message="Loading M3 risk assessment..." />;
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
