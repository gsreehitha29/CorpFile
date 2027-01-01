import type { FinancialOverview } from '../../types/frontend.types.ts';
import { formatLakhs } from '../../utils/formatters.ts';
import { DivergingBarChart } from './DivergingBarChart.tsx';

interface ComparisonBarChartProps {
  overview: FinancialOverview;
  recoveryYears?: ReadonlySet<string>;
}

/**
 * Aligned dual-scale Revenue vs Net Profit comparison.
 * Keeps Revenue and Net Profit on separate readable Y-axes so large revenue values
 * never squash profit/loss differences out of sight.
 */
export function ComparisonBarChart({
  overview,
  recoveryYears,
}: ComparisonBarChartProps) {
  const revPoints = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.revenueLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
    displayLabel:
      s.revenueLakhs !== null
        ? `${s.revenueLakhs.toFixed(s.revenueLakhs < 20 ? 2 : 0)}`
        : 'MISSING',
  }));

  const profitPoints = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.profitLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
    isRecovery: recoveryYears ? recoveryYears.has(s.financialYear) : false,
    displayLabel:
      s.profitLakhs !== null
        ? `${s.profitLakhs.toFixed(s.profitLakhs < 10 && s.profitLakhs > -10 ? 2 : 1)}`
        : 'MISSING',
  }));

  return (
    <div className="comparison-stack">
      <DivergingBarChart
        title="Revenue vs. Net Profit — Revenue (INR Lakhs)"
        subtitle="Independent scale aligned by financial year so profit differences remain clearly visible below."
        unitLabel="Revenue · INR Lakhs"
        points={revPoints}
        positiveColor="var(--chart-rev)"
        negativeColor="var(--negative-solid)"
        valueFormatter={formatLakhs}
      />
      <DivergingBarChart
        title="Revenue vs. Net Profit — Profit & Loss (INR Lakhs)"
        subtitle="Aligned with the revenue panel above; zero line separates profit years from net-loss years."
        unitLabel="Profit / Loss · INR Lakhs"
        points={profitPoints}
        positiveColor="var(--positive-solid)"
        negativeColor="var(--negative-solid)"
        valueFormatter={formatLakhs}
      />
    </div>
  );
}
