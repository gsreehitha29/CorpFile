import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { RiskScoreDisplay } from '../components/RiskScoreDisplay.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import { buildOverviewChartSeries } from '../components/charts/chartUtils.ts';
import { DivergingBarChart } from '../components/charts/DivergingBarChart.tsx';
import { HorizontalRiskBarChart } from '../components/charts/HorizontalRiskBarChart.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  CompanyInfoPayload,
  DashboardRoute,
  ExecutiveSummary,
  FinancialOverview,
  FinancialTrendsPayload,
  RiskCategoriesPayload,
} from '../types/frontend.types.ts';
import {
  formatHealthLabel,
  getLatestRevenueComparisonReliability,
  getRecoveryYearsFromTrends,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import {
  formatLabel,
  formatLakhs,
  formatMarginPercent,
  getRiskTone,
} from '../utils/formatters.ts';

function splitHeadline(text: string): string {
  const cleaned = sanitizeBusinessText(text);
  const idx = cleaned.indexOf(':');
  return idx > 0 && idx < 90 ? cleaned.slice(0, idx).trim() : cleaned;
}

interface OverviewViewProps {
  company: CompanyInfoPayload;
  summary: ExecutiveSummary;
  overview: FinancialOverview;
  trends?: FinancialTrendsPayload | null;
  riskCategories: RiskCategoriesPayload;
  onNavigate?: (route: DashboardRoute) => void;
}

/** Business-friendly Overview: Hero -> 6 KPIs -> Revenue & Profit Charts -> Risk Ratings -> Findings. */
export function OverviewView({
  company,
  summary,
  overview,
  trends,
  riskCategories,
  onNavigate,
}: OverviewViewProps) {
  const latestAvailable = [...overview.yearlySnapshot]
    .filter((s) => s.filingId !== null)
    .pop();
  const dataReliability = riskCategories.categories.find(
    (c) => c.category === 'data_reliability',
  );

  const chartSeries = buildOverviewChartSeries(overview);
  const recoveryYears = getRecoveryYearsFromTrends(trends);
  const revReliability = getLatestRevenueComparisonReliability(overview, trends);

  const profitBarPoints = chartSeries.profit.map((p) => ({
    ...p,
    isRecovery: recoveryYears.has(p.label),
    displayLabel:
      p.value !== null
        ? `${p.value.toFixed(Math.abs(p.value) < 10 ? 2 : 1)}`
        : 'MISSING',
  }));

  const cleanSummaryText = sanitizeBusinessText(summary.summaryText);
  const cleanStrengths = summary.majorPositiveObservations.map(sanitizeBusinessText);
  const cleanConcerns = summary.majorNegativeObservations.map(sanitizeBusinessText);
  const cleanWarnings = summary.importantDataReliabilityWarnings.map(sanitizeBusinessText);

  return (
    <>
      {/* 1. Central Hero Summary */}
      <section className="hero-card" aria-label="Company financial intelligence summary">
        <div>
          <div className="hero-eyebrow">Corporate Filing Profile</div>
          <h2 className="hero-company">{company.companyName}</h2>
          <p className="hero-meta">
            {company.reportingPeriod} · {company.currency} (in {company.normalizedUnit}) ·{' '}
            {company.totalCanonicalFilings} filings reviewed ·{' '}
            {company.availableFinancialYears.length} reported financial years
          </p>

          <div className="hero-badges">
            <StatusBadge
              label={`Financial Risk: ${formatLabel(company.overallRiskClassification)}`}
              tone={getRiskTone(company.overallRiskClassification)}
            />
            <StatusBadge
              label={formatHealthLabel(company.financialHealthClassification)}
              tone={getRiskTone(company.financialHealthClassification)}
            />
            <StatusBadge
              label={`Data Reliability: ${formatLabel(dataReliability?.classification ?? 'unavailable')}`}
              tone={getRiskTone(dataReliability?.classification)}
            />
          </div>

          <p className="hero-summary">{cleanSummaryText}</p>

          {onNavigate ? (
            <div className="pill-row" style={{ marginTop: '1rem' }}>
              <button className="btn btn-primary" onClick={() => onNavigate('financial')}>
                Financial Charts
              </button>
              <button className="btn" onClick={() => onNavigate('risk')}>
                Risk Assessment
              </button>
              <button className="btn" onClick={() => onNavigate('timeline')}>
                Company Timeline
              </button>
              <button className="btn" onClick={() => onNavigate('report')}>
                Intelligence Report
              </button>
              <button className="btn" onClick={() => onNavigate('evidence')}>
                Evidence Explorer
              </button>
            </div>
          ) : null}
        </div>

        <RiskScoreDisplay
          classification={company.overallRiskClassification}
          score={company.compositeScore}
          caption="Overall Financial Risk"
        />
      </section>

      {/* 2. Balanced 3×2 Financial KPI Cards */}
      <div className="kpi-grid">
        <MetricCard
          label={`Latest Revenue (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.revenueLakhs)}
          subtext={
            latestAvailable?.filingId ? `Filing ${latestAvailable.filingId}` : 'Not available'
          }
          accent
        />
        <MetricCard
          label={`Latest Net Profit (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.profitLakhs)}
          subtext="Reported in INR lakhs"
        />
        <MetricCard
          label="Net Profit Margin"
          value={formatMarginPercent(latestAvailable?.netProfitMarginPercent)}
          subtext="Calculated from reported figures"
          badge={<StatusBadge label="Calculated" tone="info" />}
        />
        <MetricCard
          label="Revenue Growth"
          value={
            <span
              style={{
                fontSize: revReliability.isUnreliable ? '1.05rem' : undefined,
                lineHeight: 1.25,
              }}
            >
              {revReliability.headline}
            </span>
          }
          subtext={revReliability.indicatorText}
          badge={
            <StatusBadge
              label={revReliability.isUnreliable ? 'Needs Verification' : 'YoY'}
              tone={revReliability.isUnreliable ? 'warning' : 'info'}
            />
          }
        />
        <MetricCard
          label="Overall Financial Risk"
          value={
            company.compositeScore !== null
              ? `${company.compositeScore.toFixed(0)} / 100`
              : 'Not available'
          }
          subtext={formatLabel(company.overallRiskClassification)}
          badge={
            <StatusBadge
              label="Risk Rating"
              tone={getRiskTone(company.overallRiskClassification)}
            />
          }
        />
        <MetricCard
          label="Data Reliability"
          value={formatLabel(dataReliability?.classification ?? 'unavailable')}
          subtext={
            company.missingFinancialYears.length > 0
              ? `Missing FY ${company.missingFinancialYears.join(', ')}`
              : 'No missing financial years'
          }
          badge={
            <StatusBadge
              label={company.missingFinancialYears.length > 0 ? 'Data Notice' : 'Complete'}
              tone={getRiskTone(dataReliability?.classification)}
            />
          }
        />
      </div>

      {/* Transparent separate values note whenever latest YoY revenue growth is unreliable */}
      {revReliability.isUnreliable ? (
        <DataQualityWarning title="Why Revenue Growth Is Marked Not Reliably Comparable" tone="info">
          <p style={{ margin: '0 0 0.45rem' }}>{revReliability.explanation}</p>
          <div className="pill-row" style={{ gap: '0.65rem' }}>
            {revReliability.previousYear ? (
              <span className="badge badge-warning">
                FY {revReliability.previousYear}: {formatLakhs(revReliability.previousRevenueLakhs)}{' '}
                {revReliability.previousFilingId ? `(Filing ${revReliability.previousFilingId})` : ''}
              </span>
            ) : null}
            {revReliability.currentYear ? (
              <span className="badge badge-neutral">
                FY {revReliability.currentYear}: {formatLakhs(revReliability.currentRevenueLakhs)}{' '}
                {revReliability.currentFilingId ? `(Filing ${revReliability.currentFilingId})` : ''}
              </span>
            ) : null}
          </div>
        </DataQualityWarning>
      ) : null}

      {/* 3. Multi-Year Financial Trend Charts */}
      <div className="grid-2">
        <TrendLineChart
          title="Revenue Trend (INR Lakhs)"
          subtitle="Lines break where an annual filing is missing. Amber marks a filing requiring verification."
          unitLabel="INR Lakhs"
          points={chartSeries.revenue}
          strokeColor="var(--chart-rev)"
          valueFormatter={formatLakhs}
        />
        <DivergingBarChart
          title="Net Profit & Loss Trend (INR Lakhs)"
          subtitle="Green above zero shows profit; red below zero shows loss; missing years remain empty."
          unitLabel="INR Lakhs"
          points={profitBarPoints}
          valueFormatter={formatLakhs}
        />
      </div>

      {/* 4. Data Quality Notices + Qualitative Risk Summary */}
      {cleanWarnings.length > 0 ? (
        <DataQualityWarning
          title={`Important Data Notices (${cleanWarnings.length})`}
        >
          <KeyFindingsList items={cleanWarnings} />
        </DataQualityWarning>
      ) : null}

      <div className="grid-2">
        <HorizontalRiskBarChart
          categories={riskCategories.categories}
          title="Risk Category Snapshot"
          subtitle="Qualitative ratings derived from available historical filings."
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <SectionCard
            title="Key Strengths"
            right={
              <StatusBadge
                label={`${cleanStrengths.length}`}
                tone="positive"
              />
            }
          >
            <KeyFindingsList
              items={cleanStrengths.map((o) => (
                <strong>{splitHeadline(o)}</strong>
              ))}
            />
            <ExpandableDetails label="View detailed explanation">
              <KeyFindingsList items={cleanStrengths} />
            </ExpandableDetails>
          </SectionCard>

          <SectionCard
            title="Key Concerns"
            right={
              <StatusBadge
                label={`${cleanConcerns.length}`}
                tone="warning"
              />
            }
          >
            <KeyFindingsList
              items={cleanConcerns.map((o) => (
                <strong>{splitHeadline(o)}</strong>
              ))}
            />
            <ExpandableDetails label="View detailed explanation">
              <KeyFindingsList items={cleanConcerns} />
            </ExpandableDetails>
          </SectionCard>
        </div>
      </div>
    </>
  );
}

export function OverviewPage({ onNavigate }: { onNavigate: (route: DashboardRoute) => void }) {
  const state = useApiResource(async () => {
    const [company, summary, overview, trends, riskCategories] = await Promise.all([
      apiClient.getCompany(),
      apiClient.getCompanySummary(),
      apiClient.getFinancialOverview(),
      apiClient.getFinancialTrends(),
      apiClient.getRiskCategories(),
    ]);
    return { company, summary, overview, trends, riskCategories };
  }, []);

  if (state.loading) return <LoadingState message="Loading company overview..." />;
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
