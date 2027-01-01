import {
  PLAIN_EXPLANATIONS,
  formatEvidenceRoleDisplay,
  formatFilingStatusDisplay,
  formatHealthDisplayLabel,
  formatInrWholeCurrency,
  formatMetricDisplay,
  formatRiskCategoryName,
  formatValueOriginDisplay,
  getCompleteRiskDescription,
  sanitizeCustomerText,
} from '../../utils/businessPresentation.ts';
import type { FinancialOverview, FinancialTrendsPayload } from '../types/frontend.types.ts';

/**
 * Customer-facing business-language presentation helpers for the React dashboard.
 * Delegates shared deterministic wording & currency logic to src/utils/businessPresentation.ts.
 */
export { PLAIN_EXPLANATIONS };

export function sanitizeBusinessText(text: string | null | undefined): string {
  return sanitizeCustomerText(text);
}

export function formatHealthLabel(raw: string | null | undefined): string {
  return formatHealthDisplayLabel(raw);
}

export function formatEvidenceRoleLabel(role: string): string {
  return formatEvidenceRoleDisplay(role);
}

export function formatValueOriginLabel(origin: string): string {
  return formatValueOriginDisplay(origin);
}

export function formatMetricNameLabel(metric: string): string {
  return formatMetricDisplay(metric);
}

export function formatFilingStatusLabel(status: string | null | undefined): string {
  return formatFilingStatusDisplay(status);
}

export function formatInrAmount(value: number | null | undefined): string {
  return formatInrWholeCurrency(value, '₹');
}

export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Event date not available';
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!parts) return isoDate;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const mIdx = Number(parts[2]) - 1;
  const month = months[mIdx] ?? parts[2];
  return `${parts[3]} ${month} ${parts[1]}`;
}

export interface ComparisonReliabilitySummary {
  isUnreliable: boolean;
  previousYear: string | null;
  currentYear: string | null;
  previousRevenueLakhs: number | null;
  currentRevenueLakhs: number | null;
  previousFilingId: string | null;
  currentFilingId: string | null;
  headline: string;
  explanation: string;
  indicatorText: string;
}

/**
 * Data-driven check for whether the latest YoY revenue growth comparison is reliable.
 * Never hardcodes a specific company name or filing ID.
 */
export function getLatestRevenueComparisonReliability(
  overview: FinancialOverview,
  trends?: FinancialTrendsPayload | null,
): ComparisonReliabilitySummary {
  const latestRow = [...overview.yearlySnapshot]
    .filter((s) => s.filingId !== null)
    .pop();
  const yoyObs =
    trends?.revenueTrends.filter(
      (o) => o.topic === 'yoy_change' && o.financialYears.length >= 2,
    ) ?? [];
  const latestObs = latestRow
    ? yoyObs.find((o) => o.financialYears[1] === latestRow.financialYear)
    : yoyObs[yoyObs.length - 1];

  if (!latestObs) {
    return {
      isUnreliable: true,
      previousYear: null,
      currentYear: latestRow?.financialYear ?? null,
      previousRevenueLakhs: null,
      currentRevenueLakhs: latestRow?.revenueLakhs ?? null,
      previousFilingId: null,
      currentFilingId: latestRow?.filingId ?? null,
      headline: 'Not available',
      explanation: 'A consecutive prior reporting year is not available for comparison.',
      indicatorText: 'No consecutive prior year available.',
    };
  }

  const prevFy = latestObs.financialYears[0];
  const currFy = latestObs.financialYears[1];
  const prevRow = overview.yearlySnapshot.find((s) => s.financialYear === prevFy);
  const currRow = overview.yearlySnapshot.find((s) => s.financialYear === currFy);
  const isUnreliable = latestObs.reliabilityQualification === 'low';

  if (isUnreliable) {
    const affectedFy = prevRow && prevRow.m1IssueIds.length > 0 ? prevFy : currFy;
    return {
      isUnreliable: true,
      previousYear: prevFy,
      currentYear: currFy,
      previousRevenueLakhs: prevRow?.revenueLakhs ?? null,
      currentRevenueLakhs: currRow?.revenueLakhs ?? null,
      previousFilingId: prevRow?.filingId ?? latestObs.supportingFilingIds[0] ?? null,
      currentFilingId: currRow?.filingId ?? latestObs.supportingFilingIds[1] ?? null,
      headline: PLAIN_EXPLANATIONS.revenueGrowthUnreliableHeadline,
      explanation: PLAIN_EXPLANATIONS.revenueGrowthUnreliableExplanation,
      indicatorText: `Reporting-unit inconsistency in FY ${affectedFy}.`,
    };
  }

  const pct =
    typeof latestObs.metrics.growthPercentage === 'number'
      ? latestObs.metrics.growthPercentage
      : null;

  return {
    isUnreliable: false,
    previousYear: prevFy,
    currentYear: currFy,
    previousRevenueLakhs: prevRow?.revenueLakhs ?? null,
    currentRevenueLakhs: currRow?.revenueLakhs ?? null,
    previousFilingId: prevRow?.filingId ?? latestObs.supportingFilingIds[0] ?? null,
    currentFilingId: currRow?.filingId ?? latestObs.supportingFilingIds[1] ?? null,
    headline:
      pct !== null ? `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%` : 'Not available',
    explanation: `Year-on-year comparison from FY ${prevFy} to FY ${currFy}.`,
    indicatorText: 'Comparable consecutive filings.',
  };
}

/** Map risk category key to concise business-friendly display name. */
export function getRiskCategoryDisplayName(category: string): string {
  return formatRiskCategoryName(category);
}

/**
 * Return a complete, untruncated plain-language reason for a risk category.
 * Never cuts sentences mid-word with character slicing or ellipses.
 */
export function getShortRiskReason(explanation: string, category?: string): string {
  if (category) {
    return getCompleteRiskDescription(category, explanation);
  }
  const cleaned = sanitizeCustomerText(explanation);
  return cleaned.includes('—') ? cleaned.split('—').slice(1).join('—').trim() : cleaned;
}

/** Extract set of FY labels that represent loss-to-profit recovery events from API data. */
export function getRecoveryYearsFromTrends(
  trends?: FinancialTrendsPayload | null,
): Set<string> {
  const years = new Set<string>();
  if (!trends) return years;
  for (const obs of trends.recoveryAndDeterioration) {
    if (
      obs.title.toLowerCase().includes('recovery') &&
      obs.financialYears.length > 0
    ) {
      years.add(obs.financialYears[obs.financialYears.length - 1]);
    }
  }
  return years;
}
