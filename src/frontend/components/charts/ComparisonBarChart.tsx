import type { FinancialOverview } from '../../types/frontend.types.ts';
import { formatLakhs } from '../../utils/formatters.ts';
import { DivergingBarChart } from './DivergingBarChart.tsx';

interface ComparisonBarChartProps {
  overview: FinancialOverview;
}

/**
 * Aligned dual-scale Revenue vs Net Profit comparison.
 * Keeps Revenue and Net Profit on separate readable Y-axes so large revenue values
 * never squash profit/loss differences out of sight.
 */
export function ComparisonBarChart({ overview }: ComparisonBarChartProps) {
  const revPoints = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.revenueLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
    displayLabel: s.revenueLakhs !== null ? `${s.revenueLakhs.toFixed(s.revenueLakhs < 20 ? 2 : 0)}` : 'MISSING',
  }));

  const profitPoints = overview.yearlySnapshot.map((s) => ({
    label: s.financialYear,
    value: s.profitLakhs,
    status: s.calculationStatus,
    hasWarning: s.m1IssueIds.length > 0,
    filingId: s.filingId,
    isRecovery: s.financialYear === '2017-18',
    displayLabel: s.profitLakhs !== null ? `${s.profitLakhs.toFixed(s.profitLakhs < 10 && s.profitLakhs > -10 ? 2 : 1)}` : 'MISSING',
  }));

  return (
    <div className="comparison-stack">
      <DivergingBarChart
        title="Revenue vs. Net Profit — Revenue Panel (INR Lakhs)"
        subtitle="Independent Y-axis scale aligned by FY so profit movements remain clearly legible below."
        unitLabel="Revenue · INR Lakhs"
        points={revPoints}
        positiveColor="var(--chart-rev)"
        negativeColor="var(--negative-solid)"
        valueFormatter={formatLakhs}
      />
      <DivergingBarChart
        title="Revenue vs. Net Profit — Profit & Loss Panel (INR Lakhs)"
        subtitle="Aligned with Revenue panel above; zero line separates profit years from valid net-loss years."
        unitLabel="Profit / Loss · INR Lakhs"
        points={profitPoints}
        positiveColor="var(--positive-solid)"
        negativeColor="var(--negative-solid)"
        valueFormatter={formatLakhs}
      />
    </div>
  );
}
