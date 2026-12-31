import { KpiCard } from '../components/KpiCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  CompanyInfoPayload,
  DashboardRoute,
  ExecutiveSummary,
  FinancialOverview,
  RiskCategoriesPayload,
} from '../types/frontend.types.ts';
import {
  formatLabel,
  formatLakhs,
  formatMarginPercent,
  getRiskTone,
} from '../utils/formatters.ts';

interface OverviewViewProps {
  company: CompanyInfoPayload;
  summary: ExecutiveSummary;
  overview: FinancialOverview;
  riskCategories: RiskCategoriesPayload;
  onNavigate?: (route: DashboardRoute) => void;
}

/** Pure presentational view exported for deterministic SSR component tests. */
export function OverviewView({
  company,
  summary,
  overview,
  riskCategories,
  onNavigate,
}: OverviewViewProps) {
  const latestAvailable = [...overview.yearlySnapshot]
    .filter((s) => s.filingId !== null)
    .pop();
  const dataReliability = riskCategories.categories.find(
    (c) => c.category === 'data_reliability',
  );

  return (
    <>
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title" style={{ fontSize: '1.25rem' }}>
              {company.companyName}
            </h2>
            <p className="card-subtitle">
              Reporting period: {company.reportingPeriod} · Currency: {company.currency} (normalized to {company.normalizedUnit}) · Canonical filings: {company.totalCanonicalFilings}
            </p>
          </div>
          <div className="pill-row">
            <StatusBadge
              label={`Health: ${formatLabel(company.financialHealthClassification)}`}
              tone={getRiskTone(company.financialHealthClassification)}
            />
            <StatusBadge
              label={`Risk: ${formatLabel(company.overallRiskClassification)}`}
              tone={getRiskTone(company.overallRiskClassification)}
            />
          </div>
        </div>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
          {summary.summaryText}
        </p>
      </section>

      <div className="kpi-grid">
        <KpiCard
          label="Financial Health (M3)"
          value={formatLabel(company.financialHealthClassification)}
          subtext="Overall historical company condition across available filings."
          badge={
            <StatusBadge
              label="Health"
              tone={getRiskTone(company.financialHealthClassification)}
            />
          }
        />
        <KpiCard
          label="Overall Risk (M3)"
          value={
            <>
              {formatLabel(company.overallRiskClassification)}{' '}
              {company.compositeScore !== null ? (
                <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  ({company.compositeScore.toFixed(1)}/100)
                </span>
              ) : null}
            </>
          }
          subtext="Heuristic ordinal score — NOT a credit score or probability of default."
          badge={
            <StatusBadge
              label="Risk"
              tone={getRiskTone(company.overallRiskClassification)}
            />
          }
        />
        <KpiCard
          label={`Latest Revenue (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.revenueLakhs)}
          subtext={
            latestAvailable?.filingId
              ? `Primary filing ${latestAvailable.filingId}`
              : 'Unavailable'
          }
        />
        <KpiCard
          label={`Latest Net Profit (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.profitLakhs)}
          subtext={`Margin: ${formatMarginPercent(latestAvailable?.netProfitMarginPercent)}`}
        />
        <KpiCard
          label="Data Reliability"
          value={formatLabel(dataReliability?.classification ?? 'unavailable')}
          subtext={
            company.missingFinancialYears.length > 0
              ? `Missing FY: ${company.missingFinancialYears.join(', ')}`
              : 'No missing financial years'
          }
          badge={
            <StatusBadge
              label="M1/M3"
              tone={getRiskTone(dataReliability?.classification)}
            />
          }
        />
      </div>

      {summary.importantDataReliabilityWarnings.length > 0 ? (
        <div className="callout callout-warning">
          <strong>Important Data Reliability Caveats</strong>
          <ul className="bullet-list" style={{ marginTop: '0.5rem' }}>
            {summary.importantDataReliabilityWarnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Positive Observations</h3>
            <StatusBadge label={`${summary.majorPositiveObservations.length}`} tone="positive" />
          </div>
          <ul className="bullet-list">
            {summary.majorPositiveObservations.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Negative Observations & Gaps</h3>
            <StatusBadge label={`${summary.majorNegativeObservations.length}`} tone="warning" />
          </div>
          <ul className="bullet-list">
            {summary.majorNegativeObservations.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Explore Intelligence Modules</h3>
            <p className="card-subtitle">
              All values are fetched live from the read-only M5 Company Intelligence API.
            </p>
          </div>
          {onNavigate ? (
            <div className="pill-row">
              <button className="btn btn-primary" onClick={() => onNavigate('financial')}>
                Financial Performance
              </button>
              <button className="btn" onClick={() => onNavigate('risk')}>
                Risk Assessment
              </button>
              <button className="btn" onClick={() => onNavigate('evidence')}>
                Evidence Explorer
              </button>
              <button className="btn" onClick={() => onNavigate('report')}>
                Full Report
              </button>
            </div>
          ) : null}
        </div>
        <div className="callout callout-info">
          <strong>Distinction between Health and Risk:</strong> Financial health reflects historical
          strengths versus weaknesses across normalized filings, while the M3 composite risk score is
          a transparent weighted ordinal summary of 6 analytical categories—not a credit rating,
          solvency test, or probability of default.
        </div>
      </section>
    </>
  );
}

export function OverviewPage({ onNavigate }: { onNavigate: (route: DashboardRoute) => void }) {
  const state = useApiResource(async () => {
    const [company, summary, overview, riskCategories] = await Promise.all([
      apiClient.getCompany(),
      apiClient.getCompanySummary(),
      apiClient.getFinancialOverview(),
      apiClient.getRiskCategories(),
    ]);
    return { company, summary, overview, riskCategories };
  }, []);

  if (state.loading) return <LoadingState message="Loading company overview from M5 API..." />;
  if (state.error || !state.data) {
    return (
      <ErrorState
        error={state.error ?? new Error('Unable to load overview data.')}
        onRetry={state.reload}
      />
    );
  }

  return <OverviewView {...state.data} onNavigate={onNavigate} />;
}
