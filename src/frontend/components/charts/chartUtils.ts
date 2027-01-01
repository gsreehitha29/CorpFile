import type {
  FilingEvidenceReference,
  FinancialOverview,
  FinancialTrendsPayload,
  RiskCategoryItem,
} from '../../types/frontend.types.ts';
import {
  formatEvidenceRoleLabel,
  formatValueOriginLabel,
  sanitizeBusinessText,
} from '../../utils/businessCopy.ts';
import type { ChartPoint } from '../../utils/formatters.ts';

export interface GrowthBarPoint {
  label: string;
  value: number | null;
  displayLabel: string;
  hasWarning: boolean;
  isUnreliableComparison: boolean;
  filingId: string | null;
  skipReason: string | null;
  note: string | null;
}

/**
 * Extract consecutive year-on-year revenue growth percentages directly from the API.
 * Data-driven safety rule: comparisons flagged with low reliability (e.g. reporting-unit
 * inconsistency in the prior or current filing) are NOT plotted as misleading growth bars;
 * they return value=null with a clear plain-language verification note.
 */
export function extractRevenueGrowthSeries(
  overview: FinancialOverview,
  trends: FinancialTrendsPayload,
): GrowthBarPoint[] {
  const growthByYear = new Map<
    string,
    {
      pct: number | null;
      isLowReliability: boolean;
      filingId: string | null;
      note: string | null;
    }
  >();

  for (const obs of trends.revenueTrends) {
    if (obs.topic !== 'yoy_change' || obs.financialYears.length < 2) {
      continue;
    }
    const currFy = obs.financialYears[1];
    const pct =
      typeof obs.metrics.growthPercentage === 'number'
        ? obs.metrics.growthPercentage
        : null;
    growthByYear.set(currFy, {
      pct,
      isLowReliability: obs.reliabilityQualification === 'low',
      filingId: obs.supportingFilingIds[obs.supportingFilingIds.length - 1] ?? null,
      note: obs.reliabilityNote ? sanitizeBusinessText(obs.reliabilityNote) : null,
    });
  }

  return overview.yearlySnapshot.map((row, idx) => {
    const isMissing = row.filingId === null;
    if (isMissing) {
      return {
        label: row.financialYear,
        value: null,
        displayLabel: 'Missing',
        hasWarning: false,
        isUnreliableComparison: false,
        filingId: null,
        skipReason: 'No annual accounts filing is available for this year.',
        note: null,
      };
    }
    if (idx === 0) {
      return {
        label: row.financialYear,
        value: null,
        displayLabel: 'Base FY',
        hasWarning: false,
        isUnreliableComparison: false,
        filingId: row.filingId,
        skipReason: 'Earliest available reporting year; no prior year for comparison.',
        note: null,
      };
    }

    const found = growthByYear.get(row.financialYear);
    if (!found || found.pct === null) {
      return {
        label: row.financialYear,
        value: null,
        displayLabel: 'N/A',
        hasWarning: false,
        isUnreliableComparison: false,
        filingId: row.filingId,
        skipReason: 'Prior reporting year is missing; growth is not calculated across a gap.',
        note: null,
      };
    }

    if (found.isLowReliability) {
      return {
        label: row.financialYear,
        value: null,
        displayLabel: 'Unreliable',
        hasWarning: true,
        isUnreliableComparison: true,
        filingId: found.filingId ?? row.filingId,
        skipReason:
          'Reported revenue requires unit verification before meaningful year-on-year growth can be calculated.',
        note: found.note,
      };
    }

    const sign = found.pct > 0 ? '+' : '';
    return {
      label: row.financialYear,
      value: found.pct,
      displayLabel: `${sign}${found.pct.toFixed(1)}%`,
      hasWarning: false,
      isUnreliableComparison: false,
      filingId: found.filingId ?? row.filingId,
      skipReason: null,
      note: found.note,
    };
  });
}

export interface DonutSlice {
  label: string;
  count: number;
  color: string;
}

/** Normalize risk category classifications into display distribution buckets. */
export function extractRiskDistribution(
  categories: readonly RiskCategoryItem[],
): DonutSlice[] {
  const counts = {
    low: 0,
    moderate: 0,
    high: 0,
    critical: 0,
    insufficient: 0,
  };

  for (const cat of categories) {
    switch (cat.classification) {
      case 'low':
      case 'stable':
      case 'high_reliability':
        counts.low += 1;
        break;
      case 'moderate':
      case 'moderately_volatile':
      case 'moderate_reliability':
        counts.moderate += 1;
        break;
      case 'high':
      case 'highly_volatile':
      case 'declining':
      case 'low_reliability':
        counts.high += 1;
        break;
      case 'critical':
        counts.critical += 1;
        break;
      default:
        counts.insufficient += 1;
        break;
    }
  }

  return [
    { label: 'Low / Stable', count: counts.low, color: 'var(--positive-solid)' },
    { label: 'Moderate', count: counts.moderate, color: 'var(--warning-solid)' },
    { label: 'High / Volatile', count: counts.high, color: '#f97316' },
    { label: 'Critical', count: counts.critical, color: 'var(--negative-solid)' },
    { label: 'Limited Data', count: counts.insufficient, color: 'var(--chart-missing)' },
  ].filter((s) => s.count > 0);
}

/** Count evidence reference roles with business-friendly labels. */
export function extractEvidenceRoleDistribution(
  evidence: readonly FilingEvidenceReference[],
): DonutSlice[] {
  const counts: Record<string, number> = {};
  for (const ref of evidence) {
    counts[ref.evidenceRole] = (counts[ref.evidenceRole] ?? 0) + 1;
  }
  const colors: Record<string, string> = {
    supporting: 'var(--positive-solid)',
    quality_flagged: 'var(--warning-solid)',
    contextual: 'var(--chart-rev)',
    contradicting: 'var(--negative-solid)',
  };
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([role, count]) => ({
      label: formatEvidenceRoleLabel(role),
      count,
      color: colors[role] ?? 'var(--chart-missing)',
    }));
}

/** Count evidence value origins with business-friendly labels. */
export function extractEvidenceOriginDistribution(
  evidence: readonly FilingEvidenceReference[],
): DonutSlice[] {
  const counts: Record<string, number> = {};
  for (const ref of evidence) {
    counts[ref.valueOrigin] = (counts[ref.valueOrigin] ?? 0) + 1;
  }
  const colors: Record<string, string> = {
    source_reported: 'var(--positive-solid)',
    derived_from_m2: 'var(--chart-margin)',
    missing: 'var(--chart-missing)',
  };
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([origin, count]) => ({
      label: formatValueOriginLabel(origin),
      count,
      color: colors[origin] ?? 'var(--chart-missing)',
    }));
}

/** Build ChartPoint arrays for Revenue, Profit, and Margin from FinancialOverview. */
export function buildOverviewChartSeries(overview: FinancialOverview): {
  revenue: ChartPoint[];
  profit: ChartPoint[];
  margin: ChartPoint[];
} {
  return {
    revenue: overview.yearlySnapshot.map((s) => ({
      label: s.financialYear,
      value: s.revenueLakhs,
      status: s.calculationStatus,
      hasWarning: s.m1IssueIds.length > 0,
      filingId: s.filingId,
      note:
        s.m1IssueIds.length > 0
          ? 'Requires verification (reporting-unit inconsistency)'
          : undefined,
    })),
    profit: overview.yearlySnapshot.map((s) => ({
      label: s.financialYear,
      value: s.profitLakhs,
      status: s.calculationStatus,
      hasWarning: s.m1IssueIds.length > 0,
      filingId: s.filingId,
      note:
        s.m1IssueIds.length > 0
          ? 'Requires verification (reporting-unit inconsistency)'
          : undefined,
    })),
    margin: overview.yearlySnapshot.map((s) => ({
      label: s.financialYear,
      value: s.netProfitMarginPercent,
      status: s.calculationStatus,
      hasWarning: s.m1IssueIds.length > 0,
      filingId: s.filingId,
      note:
        s.m1IssueIds.length > 0
          ? 'Requires verification (reporting-unit inconsistency)'
          : undefined,
    })),
  };
}
