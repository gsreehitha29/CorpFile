import { useState } from 'react';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { TrendLineChart } from '../components/TrendLineChart.tsx';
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
  type ChartPoint,
} from '../utils/formatters.ts';

interface FinancialPerformanceViewProps {
  overview: FinancialOverview;
  trends: FinancialTrendsPayload;
  selectedYear?: string | null;
  selectedMetricDetail?: FinancialMetricByYearPayload | null;
  onSelectYear?: (fy: string) => void;
}

/** Pure presentational view exported for deterministic SSR component tests. */
export function FinancialPerformanceView({
  overview,
  trends,
  selectedYear,
  selectedMetricDetail,
  onSelectYear,
}: FinancialPerformanceViewProps) {
  const revPoints: ChartPoint[] = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.revenueLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
  }));

  const profitPoints: ChartPoint[] = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.profitLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
  }));

  const marginPoints: ChartPoint[] = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.netProfitMarginPercent,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
  }));

  const hasUnitAnomaly = overview.yearlySnapshot.some((s) => s.m1IssueIds.includes('CF-011'));

  return (
    <>
      <div className="callout callout-warning">
        <strong>Data Integrity Notice:</strong>{' '}
        {overview.missingAccountsYears.length > 0 ? (
          <>
            Missing FY <strong>{overview.missingAccountsYears.join(', ')}</strong> is rendered as
            unavailable (dashed vertical gap)—never zero—and chart lines intentionally break across
            missing periods.{' '}
          </>
        ) : null}
        {hasUnitAnomaly ? (
          <>
            Filing <strong>S1239 (FY 2023-24)</strong> carries unresolved unit anomaly{' '}
            <strong>CF-011</strong>; declared values (₹8.91 L revenue, ₹0.77 L profit) are displayed
            unmodified and highlighted in amber.
          </>
        ) : null}
      </div>

      <TrendLineChart
        title="Revenue Trend (INR Lakhs)"
        subtitle="Primary Accounts filings only (S1171 used for FY 2021-22; S1166 excluded)."
        unitLabel="INR Lakhs"
        points={revPoints}
        strokeColor="#2563eb"
        valueFormatter={(v) => formatLakhs(v)}
      />

      <div className="grid-2">
        <TrendLineChart
          title="Net Profit Trend (INR Lakhs)"
          subtitle="Negative profit values are valid net losses, not errors."
          unitLabel="INR Lakhs"
          points={profitPoints}
          strokeColor="#059669"
          showZeroLine
          valueFormatter={(v) => formatLakhs(v)}
        />
        <TrendLineChart
          title="Net Profit Margin Trend (%)"
          subtitle="Derived M2 metric sourced from API responses (not recalculated in UI)."
          unitLabel="Percent (%)"
          points={marginPoints}
          strokeColor="#7c3aed"
          showZeroLine
          valueFormatter={(v) => formatMarginPercent(v)}
        />
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Yearly Financial Snapshot</h3>
            <p className="card-subtitle">
              Click any financial year to inspect its M2 YoY growth and movement details via{' '}
              <span className="mono">GET /financial/metrics/:financialYear</span>.
            </p>
          </div>
          <StatusBadge
            label={`M2 Trend: ${formatLabel(trends.m2FinancialTrends.overallClassification)}`}
            tone="warning"
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Financial Year</th>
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
                    <td>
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
                    <td className="mono">{row.filingId ?? 'Missing'}</td>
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
              <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: '#92400e' }}>
                <strong>Quality warning:</strong> {selectedMetricDetail.metric.reliabilityWarning}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Profit Movements & Classifications</h3>
          </div>
          <ul className="bullet-list">
            {trends.profitMovements.map((obs) => (
              <li key={obs.observationId}>
                <strong>{obs.title}:</strong> {obs.observation}{' '}
                <StatusBadge
                  label={obs.reliabilityQualification}
                  tone={obs.reliabilityQualification === 'low' ? 'warning' : 'positive'}
                />
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Loss & Recovery Indicators</h3>
          </div>
          <ul className="bullet-list">
            {trends.recoveryAndDeterioration.map((obs) => (
              <li key={obs.observationId}>
                <strong>{obs.title}:</strong> {obs.observation}
              </li>
            ))}
            {trends.missingYearEffects.map((obs) => (
              <li key={obs.observationId}>
                <strong>{obs.title}:</strong> {obs.observation}
              </li>
            ))}
          </ul>
        </section>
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

  if (mainState.loading) return <LoadingState message="Loading financial performance data..." />;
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
