import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { RiskScoreDisplay } from '../components/RiskScoreDisplay.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import {
  buildOverviewChartSeries,
  extractRevenueGrowthSeries,
} from '../components/charts/chartUtils.ts';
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
  formatLabel,
  formatLakhs,
  formatMarginPercent,
  formatPercent,
  getRiskTone,
} from '../utils/formatters.ts';

function splitHeadline(text: string): string {
  const idx = text.indexOf(':');
  return idx > 0 && idx < 90 ? text.slice(0, idx).trim() : text;
}

interface OverviewViewProps {
  company: CompanyInfoPayload;
  summary: ExecutiveSummary;
  overview: FinancialOverview;
  trends?: FinancialTrendsPayload | null;
  riskCategories: RiskCategoriesPayload;
  onNavigate?: (route: DashboardRoute) => void;
}

/** Visual-first Overview: Hero -> 6 KPIs -> Revenue & Profit Charts -> Risk Bars -> Findings. */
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
  const growthSeries = trends ? extractRevenueGrowthSeries(overview, trends) : [];
  const latestGrowth = growthSeries.find(
    (g) => g.label === latestAvailable?.financialYear,
  );

  const profitBarPoints = chartSeries.profit.map((p) => ({
    ...p,
    isRecovery: p.label === '2017-18',
    displayLabel:
      p.value !== null
        ? `${p.value.toFixed(Math.abs(p.value) < 10 ? 2 : 1)}`
        : 'MISSING',
  }));

  return (
    <>
      {/* 1. Central Hero Summary */}
      <section className="hero-card" aria-label="Company financial intelligence summary">
        <div>
          <div className="hero-eyebrow">Corporate Filing Intelligence Profile</div>
          <h2 className="hero-company">{company.companyName}</h2>
          <p className="hero-meta">
            {company.reportingPeriod} · {company.currency} (normalized to{' '}
            {company.normalizedUnit}) · {company.totalCanonicalFilings} canonical filings ·{' '}
            {company.availableFinancialYears.length} reported FYs
          </p>

          <div className="hero-badges">
            <StatusBadge
              label={`Overall Risk: ${formatLabel(company.overallRiskClassification)}`}
              tone={getRiskTone(company.overallRiskClassification)}
            />
            <StatusBadge
              label={`Financial Health: ${formatLabel(company.financialHealthClassification)}`}
              tone={getRiskTone(company.financialHealthClassification)}
            />
            <StatusBadge
              label={`Reliability: ${formatLabel(dataReliability?.classification ?? 'unavailable')}`}
              tone={getRiskTone(dataReliability?.classification)}
            />
          </div>

          <p className="hero-summary">{summary.summaryText}</p>

          {onNavigate ? (
            <div className="pill-row" style={{ marginTop: '1rem' }}>
              <button className="btn btn-primary" onClick={() => onNavigate('financial')}>
                Financial Charts
              </button>
              <button className="btn" onClick={() => onNavigate('risk')}>
                Risk Analysis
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
          caption="Overall Risk (M3)"
        />
      </section>

      {/* 2. Balanced 3×2 Financial KPI Cards */}
      <div className="kpi-grid">
        <MetricCard
          label={`Latest Revenue (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.revenueLakhs)}
          subtext={
            latestAvailable?.filingId ? `Primary filing ${latestAvailable.filingId}` : 'Unavailable'
          }
          accent
        />
        <MetricCard
          label={`Latest Net Profit (FY ${latestAvailable?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latestAvailable?.profitLakhs)}
          subtext="Normalized INR lakhs"
        />
        <MetricCard
          label="Net Profit Margin"
          value={formatMarginPercent(latestAvailable?.netProfitMarginPercent)}
          subtext="Derived M2 metric"
          badge={<StatusBadge label="M2" tone="info" />}
        />
        <MetricCard
          label={`Revenue Growth (FY ${latestGrowth?.label ?? 'N/A'})`}
          value={
            latestGrowth && latestGrowth.value !== null
              ? formatPercent(latestGrowth.value)
              : 'N/A'
          }
          subtext={
            latestGrowth?.hasWarning
              ? 'CF-011 prior-year baseline caveat'
              : 'Consecutive YoY (M2)'
          }
          badge={
            <StatusBadge
              label={latestGrowth?.hasWarning ? 'CF-011 Caveat' : 'YoY'}
              tone={latestGrowth?.hasWarning ? 'warning' : 'info'}
            />
          }
        />
        <MetricCard
          label="Overall Risk Score"
          value={
            company.compositeScore !== null
              ? `${company.compositeScore.toFixed(0)} / 100`
              : 'N/A'
          }
          subtext={formatLabel(company.overallRiskClassification)}
          badge={
            <StatusBadge
              label="M3"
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
              : 'No missing FYs'
          }
          badge={
            <StatusBadge
              label={company.missingFinancialYears.length > 0 ? 'Caveat' : 'Clean'}
              tone={getRiskTone(dataReliability?.classification)}
            />
          }
        />
      </div>

      {/* 3. Prominent Multi-Year Financial Trend Charts */}
      <div className="grid-2">
        <TrendLineChart
          title="Revenue Trend (INR Lakhs)"
          subtitle="Line intentionally breaks at missing FY 2020-21; amber marker = CF-011."
          unitLabel="INR Lakhs"
          points={chartSeries.revenue}
          strokeColor="var(--chart-rev)"
          valueFormatter={formatLakhs}
        />
        <DivergingBarChart
          title="Net Profit & Loss Trend (INR Lakhs)"
          subtitle="Green above zero = profit; red below zero = valid loss; missing year = gap."
          unitLabel="INR Lakhs"
          points={profitBarPoints}
          valueFormatter={formatLakhs}
        />
      </div>

      {/* 4. Data Quality Caveat + Risk Category Snapshot */}
      {summary.importantDataReliabilityWarnings.length > 0 ? (
        <DataQualityWarning
          title={`Data Reliability Warnings (${summary.importantDataReliabilityWarnings.length})`}
        >
          <KeyFindingsList items={summary.importantDataReliabilityWarnings} />
        </DataQualityWarning>
      ) : null}

      <div className="grid-2">
        <HorizontalRiskBarChart
          categories={riskCategories.categories}
          title="Risk Category Snapshot"
          subtitle="6 M3 categories (0–100 ordinal scale; NOT probability of default)."
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <SectionCard
            title="Key Strengths"
            right={
              <StatusBadge
                label={`${summary.majorPositiveObservations.length}`}
                tone="positive"
              />
            }
          >
            <KeyFindingsList
              items={summary.majorPositiveObservations.map((o) => (
                <strong>{splitHeadline(o)}</strong>
              ))}
            />
            <ExpandableDetails label="View detailed explanation">
              <KeyFindingsList items={summary.majorPositiveObservations} />
            </ExpandableDetails>
          </SectionCard>

          <SectionCard
            title="Key Concerns"
            right={
              <StatusBadge
                label={`${summary.majorNegativeObservations.length}`}
                tone="warning"
              />
            }
          >
            <KeyFindingsList
              items={summary.majorNegativeObservations.map((o) => (
                <strong>{splitHeadline(o)}</strong>
              ))}
            />
            <ExpandableDetails label="View detailed explanation">
              <KeyFindingsList items={summary.majorNegativeObservations} />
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
