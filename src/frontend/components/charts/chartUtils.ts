import type {
  FilingEvidenceReference,
  FinancialOverview,
  FinancialTrendsPayload,
} from '../../types/frontend.types.ts';
import {
  formatEvidenceRoleLabel,
  formatValueOriginLabel,
  sanitizeBusinessText,
} from '../../utils/businessCopy.ts';
import type { ChartPoint } from '../../utils/formatters.ts';
import { findUnitAlternatives, type UnitAlternative } from '../../../utils/unitPlausibility.ts';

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
      typeof obs.metrics.growthPercentage === 'number' ? obs.metrics.growthPercentage : null;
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

export interface LabelledCount {
  label: string;
  count: number;
}

function countBy<T>(items: readonly T[], labelOf: (item: T) => string): LabelledCount[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(labelOf(item), (counts.get(labelOf(item)) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count }));
}

export function countEvidenceByRole(evidence: readonly FilingEvidenceReference[]): LabelledCount[] {
  return countBy(evidence, (ref) => formatEvidenceRoleLabel(ref.evidenceRole));
}

export function countEvidenceByOrigin(
  evidence: readonly FilingEvidenceReference[],
): LabelledCount[] {
  return countBy(evidence, (ref) => formatValueOriginLabel(ref.valueOrigin));
}

/** Build ChartPoint arrays for revenue, profit and margin from the financial overview. */
export function buildOverviewChartSeries(overview: FinancialOverview): {
  revenue: ChartPoint[];
  profit: ChartPoint[];
  margin: ChartPoint[];
} {
  const alternatives = new Map(
    findUnitAlternatives(overview.yearlySnapshot).map((a) => [a.financialYear, a]),
  );
  const series = (
    valueOf: (row: FinancialOverview['yearlySnapshot'][number]) => number | null,
    likelyOf?: (alt: UnitAlternative) => number | null,
  ): ChartPoint[] =>
    overview.yearlySnapshot.map((row) => {
      const alt = alternatives.get(row.financialYear);
      return {
        label: row.financialYear,
        value: valueOf(row),
        status: row.calculationStatus,
        hasWarning: row.m1IssueIds.length > 0,
        filingId: row.filingId,
        note: row.m1IssueIds.length > 0 ? 'The unit on this filing needs checking' : undefined,
        likelyValue: (alt && likelyOf?.(alt)) ?? undefined,
      };
    });

  return {
    revenue: series(
      (r) => r.revenueLakhs,
      (a) => a.revenueLakhsIfCorrected,
    ),
    profit: series(
      (r) => r.profitLakhs,
      (a) => a.profitLakhsIfCorrected,
    ),
    // A ratio is the same in any unit, so there is no alternative to show.
    margin: series((r) => r.netProfitMarginPercent),
  };
}

/** One decimal below 100, none above, so labels stay short enough for a phone. */
export function shortNumber(value: number): string {
  return value.toLocaleString('en-IN', {
    maximumFractionDigits: Math.abs(value) < 100 ? 1 : 0,
  });
}
