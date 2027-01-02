import { useState } from 'react';
import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import { DivergingBarChart } from '../components/charts/DivergingBarChart.tsx';
import {
  buildOverviewChartSeries,
  extractRevenueGrowthSeries,
  shortNumber,
} from '../components/charts/chartUtils.ts';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/client.ts';
import type {
  FinancialMetricByYearPayload,
  FinancialOverview,
  FinancialTrendsPayload,
} from '../types/frontend.types.ts';
import {
  formatFilingStatusLabel,
  getLatestRevenueComparisonReliability,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import {
  formatLabel,
  formatLakhs,
  formatMarginPercent,
  formatPercent,
} from '../utils/formatters.ts';

function yearStatusLabel(row: FinancialOverview['yearlySnapshot'][number]): string {
  if (row.filingId === null || row.m1IssueIds.length > 0) {
    return formatFilingStatusLabel(row.calculationStatus);
  }
  return (row.profitLakhs ?? 0) < 0 ? 'Loss' : 'Profit';
}

interface FinancialPerformanceViewProps {
  overview: FinancialOverview;
  trends: FinancialTrendsPayload;
  selectedYear?: string | null;
  selectedMetricDetail?: FinancialMetricByYearPayload | null;
  onSelectYear?: (fy: string) => void;
}

export function FinancialPerformanceView({
  overview,
  trends,
  selectedYear,
  selectedMetricDetail,
  onSelectYear,
}: FinancialPerformanceViewProps) {
  const latest = [...overview.yearlySnapshot].filter((s) => s.filingId !== null).pop();
  const series = buildOverviewChartSeries(overview);
  const growthSeries = extractRevenueGrowthSeries(overview, trends);
  const revReliability = getLatestRevenueComparisonReliability(overview, trends);
  const hasFlaggedFiling = overview.yearlySnapshot.some((s) => s.m1IssueIds.length > 0);

  const profitBarPoints = series.profit.map((p) => ({
    ...p,
    displayLabel: p.value === null ? undefined : shortNumber(p.value),
  }));

  const growthBarPoints = growthSeries.map((g) => ({
    label: g.label,
    value: g.value,
    status: g.hasWarning
      ? 'affected_by_data_quality_issue'
      : g.value === null
        ? 'not_available'
        : 'calculated',
    hasWarning: g.hasWarning,
    isUnreliableComparison: g.isUnreliableComparison,
    filingId: g.filingId,
    displayLabel: g.displayLabel,
    note: g.skipReason ?? g.note ?? undefined,
  }));

  const selectedGrowthIsUnreliable =
    selectedMetricDetail?.revenueGrowth?.calculationStatus === 'affected_by_data_quality_issue';

  return (
    <>
      <div className="kpi-grid-4">
        <MetricCard
          label={`Revenue, FY ${latest?.financialYear ?? 'N/A'}`}
          value={formatLakhs(latest?.revenueLakhs)}
          subtext={latest?.filingId ? `From filing ${latest.filingId}` : 'Not available'}
        />
        <MetricCard
          label={`Net profit, FY ${latest?.financialYear ?? 'N/A'}`}
          value={formatLakhs(latest?.profitLakhs)}
          subtext="As stated in the same filing"
        />
        <MetricCard
          label="Net profit margin"
          value={formatMarginPercent(latest?.netProfitMarginPercent)}
          subtext="Profit divided by revenue"
        />
        <MetricCard
          label="Revenue growth"
          value={
            <span className={revReliability.isUnreliable ? 'kpi-words' : undefined}>
              {revReliability.headline}
            </span>
          }
          subtext={
            revReliability.isUnreliable
              ? `FY ${revReliability.previousYear} needs checking first`
              : revReliability.explanation
          }
        />
      </div>

      {overview.missingAccountsYears.length > 0 || hasFlaggedFiling ? (
        <DataQualityWarning title="Before you read the charts">
          {overview.missingAccountsYears.length > 0 ? (
            <p style={{ margin: '0 0 0.35rem' }}>
              There are no accounts for{' '}
              <strong>FY {overview.missingAccountsYears.join(', ')}</strong>. We leave the year
              blank rather than show zero.
            </p>
          ) : null}
          {revReliability.isUnreliable ? (
            <p style={{ margin: 0 }}>
              {revReliability.explanation} As filed:{' '}
              {revReliability.previousYear ? (
                <>
                  <strong>FY {revReliability.previousYear}:</strong>{' '}
                  {formatLakhs(revReliability.previousRevenueLakhs)} (Filing{' '}
                  <span className="mono">{revReliability.previousFilingId}</span>)
                </>
              ) : null}
              {revReliability.currentYear ? (
                <>
                  {' '}
                  vs. <strong>FY {revReliability.currentYear}:</strong>{' '}
                  {formatLakhs(revReliability.currentRevenueLakhs)} (Filing{' '}
                  <span className="mono">{revReliability.currentFilingId}</span>).
                </>
              ) : null}
            </p>
          ) : null}
        </DataQualityWarning>
      ) : null}

      <div className="grid-2">
        <TrendLineChart
          title="Revenue (₹ lakh)"
          subtitle="The line stops where accounts are missing."
          points={series.revenue}
          valueFormatter={formatLakhs}
          compactFormatter={shortNumber}
        />
        <DivergingBarChart
          title="Net profit or loss (₹ lakh)"
          subtitle="Bars below the line are losses."
          points={profitBarPoints}
          valueFormatter={formatLakhs}
        />
        <DivergingBarChart
          title="Revenue growth on the year before (%)"
          subtitle="Only where both years can be compared."
          points={growthBarPoints}
          positiveColor="var(--chart-rev)"
          positiveLabel="Growth"
          negativeLabel="Decline"
          valueFormatter={formatPercent}
        />
        <TrendLineChart
          title="Net profit margin (%)"
          subtitle="Profit as a share of revenue. Not affected by the unit."
          points={series.margin}
          strokeColor="var(--chart-margin)"
          valueFormatter={formatMarginPercent}
          compactFormatter={(v) => `${v.toFixed(1)}%`}
        />
      </div>

      {/* Yearly Snapshot Table + Mobile Cards */}
      <SectionCard
        title="Year-by-Year Financial Summary"
        subtitle="Choose a year to compare it with the year before."
        right={
          <StatusBadge
            label={`Overall pattern: ${formatLabel(trends.m2FinancialTrends.overallClassification)}`}
            tone="warning"
          />
        }
      >
        <div className="desktop-only table-wrap">
          <table>
            <thead>
              <tr>
                <th>Financial Year</th>
                <th>Filing ID</th>
                <th>Reported Unit</th>
                <th className="text-right">Revenue (Lakhs)</th>
                <th className="text-right">Net Profit (Lakhs)</th>
                <th className="text-right">Net Margin</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {overview.yearlySnapshot.map((row) => {
                const isMissing = row.filingId === null;
                const isFlagged = row.m1IssueIds.length > 0;
                return (
                  <tr
                    key={row.financialYear}
                    className={isMissing ? 'row-missing' : isFlagged ? 'row-flagged' : ''}
                  >
                    <td className="nowrap">
                      {onSelectYear ? (
                        <button
                          className="chip-btn"
                          onClick={() => onSelectYear(row.financialYear)}
                        >
                          {row.financialYear}
                        </button>
                      ) : (
                        <span className="mono">{row.financialYear}</span>
                      )}
                    </td>
                    <td className="mono nowrap">{row.filingId ?? 'Missing'}</td>
                    <td>{row.originalUnit ? formatLabel(row.originalUnit) : '—'}</td>
                    <td className="text-right mono">
                      {isMissing ? 'Missing' : formatLakhs(row.revenueLakhs)}
                    </td>
                    <td className="text-right mono">
                      {isMissing ? 'Missing' : formatLakhs(row.profitLakhs)}
                    </td>
                    <td className="text-right mono">
                      {isMissing ? 'Missing' : formatMarginPercent(row.netProfitMarginPercent)}
                    </td>
                    <td>
                      <StatusBadge
                        label={yearStatusLabel(row)}
                        tone={
                          isMissing
                            ? 'missing'
                            : isFlagged
                              ? 'warning'
                              : row.profitLakhs !== null && row.profitLakhs < 0
                                ? 'negative'
                                : 'positive'
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Financial Summary Cards */}
        <div className="mobile-only mobile-card-list">
          {overview.yearlySnapshot.map((row) => {
            const isMissing = row.filingId === null;
            const isFlagged = row.m1IssueIds.length > 0;
            return (
              <div
                key={row.financialYear}
                className={`mobile-data-card ${isFlagged ? 'flagged' : isMissing ? 'missing' : ''}`}
              >
                <div className="mobile-card-top">
                  <strong>FY {row.financialYear}</strong>
                  <StatusBadge
                    label={yearStatusLabel(row)}
                    tone={
                      isMissing
                        ? 'missing'
                        : isFlagged
                          ? 'warning'
                          : row.profitLakhs !== null && row.profitLakhs < 0
                            ? 'negative'
                            : 'positive'
                    }
                  />
                </div>
                <div className="mobile-card-grid">
                  <div>
                    <span className="k">Filing ID</span>
                    <span className="mono">{row.filingId ?? 'Missing'}</span>
                  </div>
                  <div>
                    <span className="k">Revenue</span>
                    <span className="mono">
                      {isMissing ? 'Missing' : formatLakhs(row.revenueLakhs)}
                    </span>
                  </div>
                  <div>
                    <span className="k">Net Profit</span>
                    <span className="mono">
                      {isMissing ? 'Missing' : formatLakhs(row.profitLakhs)}
                    </span>
                  </div>
                  <div>
                    <span className="k">Net Margin</span>
                    <span className="mono">
                      {isMissing ? 'Missing' : formatMarginPercent(row.netProfitMarginPercent)}
                    </span>
                  </div>
                </div>
                {onSelectYear ? (
                  <button
                    className="btn"
                    style={{ width: '100%', marginTop: '0.55rem' }}
                    onClick={() => onSelectYear(row.financialYear)}
                  >
                    View year details
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {selectedYear && selectedMetricDetail ? (
          <div className="detail-panel">
            <strong>FY {selectedYear} — Financial Comparison Details</strong>
            <div className="detail-grid">
              <div className="detail-kv">
                <div className="k">Revenue Growth (YoY)</div>
                <div>
                  {selectedGrowthIsUnreliable
                    ? 'Not reliably comparable'
                    : selectedMetricDetail.revenueGrowth?.growthPercentage !== null &&
                        selectedMetricDetail.revenueGrowth?.growthPercentage !== undefined
                      ? formatPercent(selectedMetricDetail.revenueGrowth.growthPercentage)
                      : 'Not comparable / Missing'}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Revenue Direction</div>
                <div>
                  {selectedGrowthIsUnreliable
                    ? 'Requires verification'
                    : formatLabel(selectedMetricDetail.revenueGrowth?.classification)}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Profit Movement</div>
                <div>
                  {selectedGrowthIsUnreliable
                    ? 'Requires verification'
                    : formatLabel(selectedMetricDetail.profitGrowth?.classification)}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Margin Category</div>
                <div>{formatLabel(selectedMetricDetail.profitMargin?.classification)}</div>
              </div>
            </div>
            {selectedMetricDetail.revenueGrowth?.skipReason ? (
              <p
                style={{
                  margin: '0.6rem 0 0',
                  fontSize: '0.84rem',
                  color: 'var(--text-secondary)',
                }}
              >
                {sanitizeBusinessText(selectedMetricDetail.revenueGrowth.skipReason)}
              </p>
            ) : null}
            {selectedMetricDetail.metric.reliabilityWarning ? (
              <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: 'var(--warning-fg)' }}>
                <strong>Data notice:</strong>{' '}
                {sanitizeBusinessText(selectedMetricDetail.metric.reliabilityWarning)}
              </p>
            ) : null}
          </div>
        ) : null}
      </SectionCard>

      {/* Expandable narrative details below visuals */}
      <div className="grid-2">
        <SectionCard title="Profit Movements Summary">
          <KeyFindingsList
            items={trends.profitMovements.map((obs) => (
              <span>
                <strong>{sanitizeBusinessText(obs.title)}</strong>{' '}
                <StatusBadge
                  label={
                    obs.reliabilityQualification === 'low' ? 'Requires verification' : 'Comparable'
                  }
                  tone={obs.reliabilityQualification === 'low' ? 'warning' : 'positive'}
                />
              </span>
            ))}
          />
          <ExpandableDetails label="View detailed explanation">
            <KeyFindingsList
              items={trends.profitMovements.map((obs) => (
                <span>
                  <strong>{sanitizeBusinessText(obs.title)}:</strong>{' '}
                  {sanitizeBusinessText(obs.observation)} {sanitizeBusinessText(obs.explanation)}
                </span>
              ))}
            />
          </ExpandableDetails>
        </SectionCard>

        <SectionCard title="Loss, Recovery & Reporting Gaps">
          <KeyFindingsList
            items={[
              ...trends.recoveryAndDeterioration.map((obs) => (
                <strong>{sanitizeBusinessText(obs.title)}</strong>
              )),
              ...trends.missingYearEffects.map((obs) => (
                <strong>{sanitizeBusinessText(obs.title)}</strong>
              )),
            ]}
          />
          <ExpandableDetails label="View detailed explanation">
            <KeyFindingsList
              items={[
                ...trends.recoveryAndDeterioration.map((obs) => (
                  <span>
                    <strong>{sanitizeBusinessText(obs.title)}:</strong>{' '}
                    {sanitizeBusinessText(obs.observation)}
                  </span>
                )),
                ...trends.missingYearEffects.map((obs) => (
                  <span>
                    <strong>{sanitizeBusinessText(obs.title)}:</strong>{' '}
                    {sanitizeBusinessText(obs.observation)} {sanitizeBusinessText(obs.explanation)}
                  </span>
                )),
              ]}
            />
          </ExpandableDetails>
        </SectionCard>
      </div>
    </>
  );
}

export function FinancialPerformancePage() {
  const [selectedYear, setSelectedYear] = useState<string | null>(null);

  const mainState = useApiResource(async () => {
    const [overview, trends] = await Promise.all([
      apiClient.getFinancialOverview(),
      apiClient.getFinancialTrends(),
    ]);
    return { overview, trends };
  }, []);

  const detailState = useApiResource(
    () =>
      selectedYear ? apiClient.getFinancialMetricsByYear(selectedYear) : Promise.resolve(null),
    [selectedYear],
  );

  if (mainState.loading) return <LoadingState message="Loading financial performance..." />;
  if (mainState.error || !mainState.data) {
    return (
      <ErrorState
        error={mainState.error ?? new Error('Unable to load financial data.')}
        onRetry={mainState.reload}
      />
    );
  }

  return (
    <FinancialPerformanceView
      overview={mainState.data.overview}
      trends={mainState.data.trends}
      selectedYear={selectedYear}
      selectedMetricDetail={detailState.data}
      onSelectYear={(fy) => setSelectedYear(fy)}
    />
  );
}
