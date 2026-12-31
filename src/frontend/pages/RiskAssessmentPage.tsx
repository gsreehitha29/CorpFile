import { KpiCard } from '../components/KpiCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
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
  return (
    <>
      <div className="kpi-grid">
        <KpiCard
          label="Overall Risk Classification"
          value={formatLabel(summary.overallRiskClassification)}
          subtext="Weighted ordinal summary of the 6 categories below."
          badge={
            <StatusBadge
              label="M3"
              tone={getRiskTone(summary.overallRiskClassification)}
            />
          }
        />
        <KpiCard
          label="Composite Score"
          value={
            summary.compositeScore !== null
              ? `${summary.compositeScore.toFixed(2)} / 100`
              : 'Insufficient Data'
          }
          subtext="Heuristic analytical scale — NOT a probability of default or credit score."
        />
        <KpiCard
          label="Company Financial Health"
          value={formatLabel(summary.financialHealthClassification)}
          subtext="Balances historical strengths against losses & data gaps."
          badge={
            <StatusBadge
              label="Health"
              tone={getRiskTone(summary.financialHealthClassification)}
            />
          }
        />
        <KpiCard
          label="Warning Indicators"
          value={assessment.riskIndicators.length}
          subtext="Observable signals only; not proof of insolvency or default."
        />
      </div>

      <section className="card">
        <div className="card-header">
          <h3 className="card-title">Risk Aggregation Explanation</h3>
        </div>
        <p style={{ margin: 0, fontSize: '0.89rem', color: 'var(--text-secondary)' }}>
          {summary.explanation}
        </p>
        <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          {assessment.overallRiskAssessment.aggregationMethodology}
        </p>
      </section>

      <div className="grid-2">
        {categories.categories.map((cat) => (
          <section className="card" key={cat.category}>
            <div className="card-header">
              <div>
                <h3 className="card-title">{formatLabel(cat.category)}</h3>
                <p className="card-subtitle">{cat.categoryDefinition}</p>
              </div>
              <StatusBadge
                label={formatLabel(cat.classification)}
                tone={getRiskTone(cat.classification)}
              />
            </div>

            <p style={{ margin: '0 0 0.75rem', fontSize: '0.87rem', color: 'var(--text-secondary)' }}>
              {cat.explanation}
            </p>

            <div className="detail-grid" style={{ marginBottom: '0.75rem' }}>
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

            {cat.supportingEvidenceIds.length > 0 ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Evidence IDs:{' '}
                <span className="mono">{cat.supportingEvidenceIds.join(', ')}</span>
              </div>
            ) : null}
          </section>
        ))}
      </div>

      <section className="card">
        <div className="card-header">
          <h3 className="card-title">Observable Distress Warning Indicators</h3>
          <StatusBadge label="Non-predictive" tone="info" />
        </div>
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
                  <td className="mono">{ind.indicatorId}</td>
                  <td>
                    <strong>{ind.indicatorName}</strong>
                  </td>
                  <td>
                    <StatusBadge
                      label={formatLabel(ind.severity)}
                      tone={getRiskTone(ind.severity)}
                    />
                  </td>
                  <td className="mono">{ind.relatedFinancialYears.join(', ')}</td>
                  <td style={{ fontSize: '0.84rem' }}>
                    <div>{ind.evidence}</div>
                    {ind.relatedM1IssueIds.length > 0 ? (
                      <div style={{ marginTop: '0.25rem', color: '#92400e' }}>
                        Caveat: Tied to {ind.relatedM1IssueIds.join(', ')} — not proof of business failure.
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="callout callout-info">
        <strong>Important Scope Limitations</strong>
        <ul className="bullet-list" style={{ marginTop: '0.45rem' }}>
          {summary.importantLimitations.map((lim) => (
            <li key={lim.limitationId}>
              <strong>{lim.relatedM1IssueId ?? formatLabel(lim.category)}:</strong>{' '}
              {lim.description}
            </li>
          ))}
        </ul>
      </div>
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
