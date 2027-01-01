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
  formatFilingStatusLabel,
  getLatestRevenueComparisonReliability,
  getRecoveryYearsFromTrends,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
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
  const series = buildOverviewChartSeries(overview);
  const growthSeries = extractRevenueGrowthSeries(overview, trends);
  const recoveryYears = getRecoveryYearsFromTrends(trends);
  const revReliability = getLatestRevenueComparisonReliability(overview, trends);
  const hasFlaggedFiling = overview.yearlySnapshot.some((s) => s.m1IssueIds.length > 0);

  const profitBarPoints = series.profit.map((p) => ({
    ...p,
    isRecovery: recoveryYears.has(p.label),
    displayLabel:
      p.value !== null
        ? `${p.value.toFixed(Math.abs(p.value) < 10 ? 2 : 1)}`
        : 'MISSING',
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
          label={`Latest Revenue (FY ${latest?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latest?.revenueLakhs)}
          subtext={latest?.filingId ? `Filing ${latest.filingId}` : 'Not available'}
          accent
        />
        <MetricCard
          label={`Latest Net Profit (FY ${latest?.financialYear ?? 'N/A'})`}
          value={formatLakhs(latest?.profitLakhs)}
          subtext="Reported in INR lakhs"
        />
        <MetricCard
          label="Net Profit Margin"
          value={formatMarginPercent(latest?.netProfitMarginPercent)}
          subtext="Calculated from reported figures"
          badge={<StatusBadge label="Calculated" tone="info" />}
        />
        <MetricCard
          label="Revenue Growth"
          value={
            <span
              style={{
                fontSize: revReliability.isUnreliable ? '1rem' : undefined,
                lineHeight: 1.2,
              }}
            >
              {revReliability.headline}
            </span>
          }
          subtext={revReliability.indicatorText}
          badge={
            <StatusBadge
              label={revReliability.isUnreliable ? 'Verify Unit' : 'YoY'}
              tone={revReliability.isUnreliable ? 'warning' : 'info'}
            />
          }
        />
      </div>

      {overview.missingAccountsYears.length > 0 || hasFlaggedFiling ? (
        <DataQualityWarning title="Important Reporting Notes">
          {overview.missingAccountsYears.length > 0 ? (
            <p style={{ margin: '0 0 0.35rem' }}>
              Annual accounts for <strong>FY {overview.missingAccountsYears.join(', ')}</strong> are
              missing. Missing periods are never treated as zero and intentionally break trend lines.
            </p>
          ) : null}
          {revReliability.isUnreliable ? (
            <p style={{ margin: 0 }}>
              {revReliability.explanation} Original reported figures are preserved separately:{' '}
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

      {/* Chart A — Revenue Trend */}
      <TrendLineChart
        title="Revenue Trend (INR Lakhs)"
        subtitle="Annual accounts filings shown as reported. Revised filings supersede earlier drafts."
        unitLabel="INR Lakhs"
        points={series.revenue}
        strokeColor="var(--chart-rev)"
        valueFormatter={formatLakhs}
      />

      {/* Chart B — Net Profit & Loss Trend */}
      <DivergingBarChart
        title="Net Profit & Loss Trend (INR Lakhs)"
        subtitle="Positive profits appear above zero (green); net losses appear below zero (red)."
        unitLabel="INR Lakhs"
        points={profitBarPoints}
        valueFormatter={formatLakhs}
      />

      {/* Chart C & D — Reliable Revenue Growth & Net Profit Margin */}
      <div className="grid-2">
        <DivergingBarChart
          title="Year-on-Year Revenue Growth (%)"
          subtitle="Displays reliable consecutive-year comparisons only. Unreliable periods are marked N/C."
          unitLabel="Percent (%)"
          points={growthBarPoints}
          positiveColor="var(--chart-rev)"
          negativeColor="var(--negative-solid)"
          valueFormatter={formatPercent}
        />
        <TrendLineChart
          title="Net Profit Margin Trend (%)"
          subtitle="Calculated from reported figures; negative values represent net-loss years."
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
      <ComparisonBarChart overview={overview} recoveryYears={recoveryYears} />

      {/* Yearly Snapshot Table + Mobile Cards */}
      <SectionCard
        title="Year-by-Year Financial Summary"
        subtitle="Select any financial year to inspect its year-on-year comparison details."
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
                        label={formatFilingStatusLabel(row.calculationStatus)}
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
                    label={formatFilingStatusLabel(row.calculationStatus)}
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
                    <span className="mono">{isMissing ? 'Missing' : formatLakhs(row.revenueLakhs)}</span>
                  </div>
                  <div>
                    <span className="k">Net Profit</span>
                    <span className="mono">{isMissing ? 'Missing' : formatLakhs(row.profitLakhs)}</span>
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
              <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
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
                    obs.reliabilityQualification === 'low'
                      ? 'Requires verification'
                      : 'Comparable'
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
      selectedYear
        ? apiClient.getFinancialMetricsByYear(selectedYear)
        : Promise.resolve(null),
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
