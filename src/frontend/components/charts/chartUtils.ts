import type {
  FilingEvidenceReference,
  FinancialOverview,
  FinancialTrendsPayload,
  RiskCategoryItem,
} from '../../types/frontend.types.ts';
import type { ChartPoint } from '../../utils/formatters.ts';

export interface GrowthBarPoint {
  label: string;
  value: number | null;
  displayLabel: string;
  hasWarning: boolean;
  isExtremeBaselineDistorted: boolean;
  filingId: string | null;
  skipReason: string | null;
  note: string | null;
}

/**
 * Extract M2 revenue growth percentages directly from the API payload
 * (never recalculates growth in the frontend).
 */
export function extractRevenueGrowthSeries(
  overview: FinancialOverview,
  trends: FinancialTrendsPayload,
): GrowthBarPoint[] {
  const growthByYear = new Map<
    string,
    {
      pct: number | null;
      isSuspect: boolean;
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
      isSuspect: obs.reliabilityQualification === 'low',
      filingId: obs.supportingFilingIds[obs.supportingFilingIds.length - 1] ?? null,
      note: obs.reliabilityNote,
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
        isExtremeBaselineDistorted: false,
        filingId: null,
        skipReason: 'No Accounts filing available for this year.',
        note: null,
      };
    }
    if (idx === 0) {
      return {
        label: row.financialYear,
        value: null,
        displayLabel: 'Base FY',
        hasWarning: false,
        isExtremeBaselineDistorted: false,
        filingId: row.filingId,
        skipReason: 'Earliest available reporting year; no prior year for YoY growth.',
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
        isExtremeBaselineDistorted: false,
        filingId: row.filingId,
        skipReason: 'Prior reporting year is missing; YoY growth not computed across gap.',
        note: null,
      };
    }

    const isExtreme = found.isSuspect && Math.abs(found.pct) >= 1000;
    const sign = found.pct > 0 ? '+' : '';
    return {
      label: row.financialYear,
      value: found.pct,
      displayLabel: `${sign}${found.pct.toFixed(1)}%${found.isSuspect ? '*' : ''}`,
      hasWarning: found.isSuspect,
      isExtremeBaselineDistorted: isExtreme,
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

/** Normalize M3 category classifications into display distribution buckets (never fabricated). */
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
    { label: 'Low / Stable / High Rel.', count: counts.low, color: 'var(--positive-solid)' },
    { label: 'Moderate', count: counts.moderate, color: 'var(--warning-solid)' },
    { label: 'High / Volatile / Low Rel.', count: counts.high, color: '#f97316' },
    { label: 'Critical', count: counts.critical, color: 'var(--negative-solid)' },
    { label: 'Insufficient Data', count: counts.insufficient, color: 'var(--chart-missing)' },
  ].filter((s) => s.count > 0);
}

/** Count actual M4 evidence reference roles verbatim. */
export function extractEvidenceRoleDistribution(
  evidence: readonly FilingEvidenceReference[],
): DonutSlice[] {
  const counts: Record<string, number> = {};
  for (const ref of evidence) {
    counts[ref.evidenceRole] = (counts[ref.evidenceRole] ?? 0) + 1;
  }
  const palette: Record<string, { label: string; color: string }> = {
    supporting: { label: 'Supporting', color: 'var(--positive-solid)' },
    quality_flagged: { label: 'Quality Flagged', color: 'var(--warning-solid)' },
    contextual: { label: 'Contextual', color: 'var(--chart-rev)' },
    contradicting: { label: 'Contradicting', color: 'var(--negative-solid)' },
  };
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([role, count]) => ({
      label: palette[role]?.label ?? role,
      count,
      color: palette[role]?.color ?? 'var(--chart-missing)',
    }));
}

/** Count actual M4 evidence value origins verbatim. */
export function extractEvidenceOriginDistribution(
  evidence: readonly FilingEvidenceReference[],
): DonutSlice[] {
  const counts: Record<string, number> = {};
  for (const ref of evidence) {
    counts[ref.valueOrigin] = (counts[ref.valueOrigin] ?? 0) + 1;
  }
  const palette: Record<string, { label: string; color: string }> = {
    source_reported: { label: 'Source Reported', color: 'var(--positive-solid)' },
    derived_from_m2: { label: 'Derived From M2', color: 'var(--chart-margin)' },
    missing: { label: 'Missing Record', color: 'var(--chart-missing)' },
  };
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([origin, count]) => ({
      label: palette[origin]?.label ?? origin,
      count,
      color: palette[origin]?.color ?? 'var(--chart-missing)',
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
      note: s.m1IssueIds.length > 0 ? `Quality flag: ${s.m1IssueIds.join(', ')}` : undefined,
    })),
    profit: overview.yearlySnapshot.map((s) => ({
      label: s.financialYear,
      value: s.profitLakhs,
      status: s.calculationStatus,
      hasWarning: s.m1IssueIds.length > 0,
      filingId: s.filingId,
      note: s.m1IssueIds.length > 0 ? `Quality flag: ${s.m1IssueIds.join(', ')}` : undefined,
    })),
    margin: overview.yearlySnapshot.map((s) => ({
      label: s.financialYear,
      value: s.netProfitMarginPercent,
      status: s.calculationStatus,
      hasWarning: s.m1IssueIds.length > 0,
      filingId: s.filingId,
      note: s.m1IssueIds.length > 0 ? `Quality flag: ${s.m1IssueIds.join(', ')}` : undefined,
    })),
  };
}
