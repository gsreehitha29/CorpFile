import { useState } from 'react';
import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { KeyFindingsList } from '../components/KeyFindingsList.tsx';
import { MetricCard } from '../components/MetricCard.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
import { ComparisonBarChart } from '../components/charts/ComparisonBarChart.tsx';
import { DivergingBarChart } from '../components/charts/DivergingBarChart.tsx';
import {
  buildOverviewChartSeries,
  extractRevenueGrowthSeries,
} from '../components/charts/chartUtils.ts';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  FinancialMetricByYearPayload,
  FinancialOverview,
  FinancialTrendsPayload,
} from '../types/frontend.types.ts';
import {
  formatLabel,
  formatLakhs,
  formatMarginPercent,
  formatPercent,
} from '../utils/formatters.ts';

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
  const hasUnitAnomaly = overview.yearlySnapshot.some((s) => s.m1IssueIds.includes('CF-011'));
  const series = buildOverviewChartSeries(overview);
  const growthSeries = extractRevenueGrowthSeries(overview, trends);

  const profitBarPoints = series.profit.map((p) => ({
    ...p,
    isRecovery: p.label === '2017-18',
    displayLabel:
      p.value !== null
        ? `${p.value.toFixed(Math.abs(p.value) < 10 ? 2 : 1)}`
        : 'MISSING',
  }));

  const growthBarPoints = growthSeries.map((g) => ({
    label: g.label,
    value: g.value,
    status: g.hasWarning ? 'affected_by_data_quality_issue' : g.value === null ? 'not_available' : 'calculated',
    hasWarning: g.hasWarning,
    filingId: g.filingId,
    displayLabel: g.displayLabel,
    note: g.skipReason ?? g.note ?? undefined,
  }));

  return (
    <>
      <div className="kpi-grid-4">
        <MetricCard
          label={`Latest Revenue (FY ${latest?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latest?.revenueLakhs)}
          subtext={latest?.filingId ? `Filing ${latest.filingId}` : 'Unavailable'}
          accent
        />
        <MetricCard
          label={`Latest Net Profit (FY ${latest?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latest?.profitLakhs)}
          subtext="Normalized INR lakhs"
        />
        <MetricCard
          label="Latest Net Margin"
          value={formatMarginPercent(latest?.netProfitMarginPercent)}
          subtext="Derived from M2"
          badge={<StatusBadge label="Derived" tone="info" />}
        />
        <MetricCard
          label="M2 Overall Trend"
          value={formatLabel(trends.m2FinancialTrends.overallClassification)}
          subtext={`${overview.primaryAccountsYears.length} reported FYs · ${overview.missingAccountsYears.length} missing`}
          badge={<StatusBadge label="M2" tone="warning" />}
        />
      </div>

      <DataQualityWarning title="Missing Reporting Year & CF-011 Caveats">
        {overview.missingAccountsYears.length > 0 ? (
          <>
            Missing FY <strong>{overview.missingAccountsYears.join(', ')}</strong> stays empty
            (never zero) and breaks line segments.{' '}
          </>
        ) : null}
        {hasUnitAnomaly ? (
          <>
            <strong>S1239 (FY 2023-24)</strong> carries unresolved unit anomaly{' '}
            <strong>CF-011</strong> (₹8.91 L revenue, ₹0.77 L profit retained verbatim). In Chart C,
            the prior-year-distorted FY 2024-25 bar (+12,521.77%*) is visually capped so reliable
            bars stay readable.
          </>
        ) : null}
      </DataQualityWarning>

      {/* Chart A — Revenue Trend */}
      <TrendLineChart
        title="Chart A — Revenue Trend (INR Lakhs)"
        subtitle="Primary Accounts filings only (S1171 for FY 2021-22; S1166 excluded)."
        unitLabel="INR Lakhs"
        points={series.revenue}
        strokeColor="var(--chart-rev)"
        valueFormatter={formatLakhs}
      />

      {/* Chart B — Net Profit & Loss Trend */}
      <DivergingBarChart
        title="Chart B — Net Profit & Loss Trend (INR Lakhs)"
        subtitle="Positive profits above zero (green), valid net losses below zero (red), recovery transition marked."
        unitLabel="INR Lakhs"
        points={profitBarPoints}
        valueFormatter={formatLakhs}
      />

      {/* Chart C & D — Revenue Growth % and Net Profit Margin % */}
      <div className="grid-2">
        <DivergingBarChart
          title="Chart C — Year-over-Year Revenue Growth (%)"
          subtitle="M2 YoY growth values verbatim (not recalculated). Missing gap = N/A."
          unitLabel="Percent (%)"
          points={growthBarPoints}
          positiveColor="var(--chart-rev)"
          negativeColor="var(--negative-solid)"
          visualCapAbs={500}
          valueFormatter={formatPercent}
        />
        <TrendLineChart
          title="Chart D — Net Profit Margin Trend (%)"
          subtitle="Derived M2 metric; negative margins indicate valid loss years."
          unitLabel="Percent (%)"
          points={series.margin}
          strokeColor="var(--chart-margin)"
          showZeroLine
          highlightLosses
          valueFormatter={formatMarginPercent}
          compactFormatter={(v) => `${v.toFixed(1)}%`}
        />
      </div>

      {/* Chart E — Aligned Dual-Scale Revenue vs Net Profit Comparison */}
      <ComparisonBarChart overview={overview} />

      {/* Yearly Snapshot Table */}
      <SectionCard
        title="Yearly Financial Snapshot"
        subtitle="Click any financial year to inspect M2 YoY growth and movement details."
        right={
          <StatusBadge
            label={`Trend: ${formatLabel(trends.m2FinancialTrends.overallClassification)}`}
            tone="warning"
          />
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>FY</th>
                <th>Filing ID</th>
                <th>Original Unit</th>
                <th className="text-right">Revenue (Lakhs)</th>
                <th className="text-right">Profit (Lakhs)</th>
                <th className="text-right">Margin (Derived M2)</th>
                <th>Status / Flags</th>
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
                    <td>{row.originalUnit ?? '—'}</td>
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
                      <div className="pill-row">
                        <StatusBadge
                          label={formatLabel(row.calculationStatus)}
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
                        {row.m1IssueIds.map((id) => (
                          <StatusBadge key={id} label={id} tone="warning" />
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {selectedYear && selectedMetricDetail ? (
          <div className="detail-panel">
            <strong>FY {selectedYear} — M2 Metric Detail</strong>
            <div className="detail-grid">
              <div className="detail-kv">
                <div className="k">Revenue Growth (YoY)</div>
                <div>
                  {selectedMetricDetail.revenueGrowth?.growthPercentage !== null &&
                  selectedMetricDetail.revenueGrowth?.growthPercentage !== undefined
                    ? formatPercent(selectedMetricDetail.revenueGrowth.growthPercentage)
                    : 'Not comparable / Missing'}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Revenue Classification</div>
                <div>{formatLabel(selectedMetricDetail.revenueGrowth?.classification)}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Profit Movement</div>
                <div>{formatLabel(selectedMetricDetail.profitGrowth?.classification)}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Margin Classification</div>
                <div>{formatLabel(selectedMetricDetail.profitMargin?.classification)}</div>
              </div>
            </div>
            {selectedMetricDetail.revenueGrowth?.skipReason ? (
              <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                {selectedMetricDetail.revenueGrowth.skipReason}
              </p>
            ) : null}
            {selectedMetricDetail.metric.reliabilityWarning ? (
              <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: 'var(--warning-fg)' }}>
                <strong>Quality warning:</strong> {selectedMetricDetail.metric.reliabilityWarning}
              </p>
            ) : null}
          </div>
        ) : null}
      </SectionCard>

      {/* Expandable narrative details below the visuals */}
      <div className="grid-2">
        <SectionCard title="Profit Movements Summary">
          <KeyFindingsList
            items={trends.profitMovements.map((obs) => (
              <span>
                <strong>{obs.title}</strong>{' '}
                <StatusBadge
                  label={obs.reliabilityQualification}
                  tone={obs.reliabilityQualification === 'low' ? 'warning' : 'positive'}
                />
              </span>
            ))}
          />
          <ExpandableDetails label="View detailed explanation">
            <KeyFindingsList
              items={trends.profitMovements.map((obs) => (
                <span>
                  <strong>{obs.title}:</strong> {obs.observation} {obs.explanation}
                </span>
              ))}
            />
          </ExpandableDetails>
        </SectionCard>

        <SectionCard title="Loss, Recovery & Gap Notes">
          <KeyFindingsList
            items={[
              ...trends.recoveryAndDeterioration.map((obs) => <strong>{obs.title}</strong>),
              ...trends.missingYearEffects.map((obs) => <strong>{obs.title}</strong>),
            ]}
          />
          <ExpandableDetails label="View detailed explanation">
            <KeyFindingsList
              items={[
                ...trends.recoveryAndDeterioration.map((obs) => (
                  <span>
                    <strong>{obs.title}:</strong> {obs.observation}
                  </span>
                )),
                ...trends.missingYearEffects.map((obs) => (
                  <span>
                    <strong>{obs.title}:</strong> {obs.observation} {obs.explanation}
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
      selectedYear
        ? apiClient.getFinancialMetricsByYear(selectedYear)
        : Promise.resolve(null),
    [selectedYear],
  );

  if (mainState.loading) return <LoadingState message="Loading financial performance charts..." />;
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
