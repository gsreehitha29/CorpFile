import { FilingLink } from '../components/FilingLink.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { RiskRatingList } from '../components/RiskRatingList.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import { buildOverviewChartSeries, shortNumber } from '../components/charts/chartUtils.ts';
import { DivergingBarChart } from '../components/charts/DivergingBarChart.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/client.ts';
import type {
  CompanyInfoPayload,
  FinancialOverview,
  FinancialTrendsPayload,
  NormalizedFilingRecord,
  RiskCategoriesPayload,
} from '../types/frontend.types.ts';
import {
  PLAIN_EXPLANATIONS,
  formatHealthLabel,
  getLatestRevenueComparisonReliability,
} from '../utils/businessCopy.ts';
import {
  buildCompanyFacts,
  buildHeadline,
  buildHighlights,
  buildReviewItems,
} from '../utils/companyFacts.ts';
import { formatLabel, formatLakhs, formatMarginPercent, getRiskTone } from '../utils/formatters.ts';

interface OverviewViewProps {
  company: CompanyInfoPayload;
  overview: FinancialOverview;
  trends?: FinancialTrendsPayload | null;
  riskCategories: RiskCategoriesPayload;
  filings: readonly NormalizedFilingRecord[];
}

/** Answer first: how big, is it profitable, what needs checking. Detail is one link away. */
export function OverviewView({
  company,
  overview,
  trends,
  riskCategories,
  filings,
}: OverviewViewProps) {
  const latest = overview.yearlySnapshot.filter((s) => s.filingId !== null).at(-1);
  const series = buildOverviewChartSeries(overview);
  const growth = getLatestRevenueComparisonReliability(overview, trends);
  const reviewItems = buildReviewItems(company, overview, filings);
  const highlights = buildHighlights(overview);
  const facts = buildCompanyFacts(filings);

  return (
    <>
      <section className="summary" aria-label="Summary">
        <p className="summary-headline">{buildHeadline(overview)}</p>
        <p className="summary-meta">
          {company.reportingPeriod} · {filings.length || company.totalCanonicalFilings} filings ·{' '}
          {company.availableFinancialYears.length} years of accounts · ₹1 lakh (L) = ₹1,00,000
        </p>
      </section>

      <div className="kpi-grid-4">
        <MetricCard
          label={`Revenue, FY ${latest?.financialYear ?? 'N/A'}`}
          value={formatLakhs(latest?.revenueLakhs)}
          subtext={latest?.filingId ? <>From filing {latest.filingId}</> : 'Not available'}
        />
        <MetricCard
          label={`Net profit, FY ${latest?.financialYear ?? 'N/A'}`}
          value={formatLakhs(latest?.profitLakhs)}
          subtext={`${formatMarginPercent(latest?.netProfitMarginPercent)} of revenue`}
        />
        <MetricCard
          label="Revenue growth"
          value={
            <span className={growth.isUnreliable ? 'kpi-words' : undefined}>{growth.headline}</span>
          }
          subtext={
            growth.isUnreliable
              ? `FY ${growth.previousYear} needs checking first`
              : growth.explanation
          }
        />
        <MetricCard
          label="Overall financial risk"
          value={formatLabel(company.overallRiskClassification)}
          subtext={formatHealthLabel(company.financialHealthClassification)}
        />
      </div>

      {reviewItems.length > 0 ? (
        <SectionCard
          title={`${reviewItems.length} things to check before relying on these figures`}
          subtitle="Found by comparing the filings with each other. They are questions to ask, not proof of wrongdoing."
        >
          <ol className="review-list">
            {reviewItems.map((item) => (
              <li key={item.title}>
                <h4>{item.title}</h4>
                <p>{item.detail}</p>
                <p className="review-action">
                  <strong>What to do:</strong> {item.action}{' '}
                  {item.filingIds.map((id) => (
                    <FilingLink key={id} id={id} />
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : null}

      <div className="grid-2">
        <TrendLineChart
          title="Revenue (₹ lakh)"
          points={series.revenue}
          valueFormatter={formatLakhs}
          compactFormatter={shortNumber}
        />
        <DivergingBarChart
          title="Net profit or loss (₹ lakh)"
          points={series.profit.map((p) => ({
            ...p,
            displayLabel: p.value === null ? undefined : shortNumber(p.value),
          }))}
          valueFormatter={formatLakhs}
        />
      </div>

      {facts.length > 0 ? (
        <SectionCard title="Company facts" right={<a href="#/timeline">See full timeline</a>}>
          <dl className="fact-grid">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
                <dd className="fact-note">{fact.note}</dd>
                <dd className="pill-row">
                  {fact.filingIds.map((id) => (
                    <FilingLink key={id} id={id} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      ) : null}

      <div className="grid-2">
        <SectionCard
          title="Risk by area"
          subtitle={`${PLAIN_EXPLANATIONS.riskMethodology} Not a credit score.`}
          right={<a href="#/risk">See reasons</a>}
        >
          <RiskRatingList categories={riskCategories.categories} compact />
        </SectionCard>

        <SectionCard
          title="What stands out"
          right={
            <StatusBadge
              label={formatHealthLabel(company.financialHealthClassification)}
              tone={getRiskTone(company.financialHealthClassification)}
            />
          }
        >
          <h4 className="list-heading">Strengths</h4>
          <KeyFindingsList items={highlights.strengths} />
          <h4 className="list-heading">Concerns</h4>
          <KeyFindingsList items={highlights.concerns} />
        </SectionCard>
      </div>
    </>
  );
}

export function OverviewPage() {
  const state = useApiResource(async () => {
    const [company, overview, trends, riskCategories, filings] = await Promise.all([
      apiClient.getCompany(),
      apiClient.getFinancialOverview(),
      apiClient.getFinancialTrends(),
      apiClient.getRiskCategories(),
      apiClient.getFilings({ limit: 100 }),
    ]);
    return { company, overview, trends, riskCategories, filings: filings.items };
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

  return <OverviewView {...state.data} />;
}
