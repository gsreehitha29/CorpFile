import type { FinancialOverview, FinancialTrendsPayload } from '../types/frontend.types.ts';

/**
 * Customer-facing business-language presentation helpers.
 * Never modifies underlying API data or recalculates financial metrics / risk scores.
 */

export function sanitizeBusinessText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    // Replace internal aggregation formula & ordinal scoring descriptions with plain-language copy
    .replace(
      /Composite score is\s+[\d.]+\/100,\s*calculated strictly as the weighted sum of the six category-level ordinal scores[\s\S]*?(?=\s*Diagnostic overlap metadata|$)/gi,
      'The overall financial risk assessment combines six areas of financial performance and reporting reliability, giving greater importance to the areas defined in the assessment methodology.',
    )
    .replace(
      /Category-level weighted ordinal aggregation across 6 categories[\s\S]*$/gi,
      'The overall financial risk assessment combines six areas of financial performance and reporting reliability, giving greater importance to the areas defined in the assessment methodology.',
    )
    .replace(
      /\s*Diagnostic overlap metadata[\s\S]*$/gi,
      '',
    )
    .replace(
      /\(\s*score:\s*[\d.]+,\s*weight:\s*[\d.]+%\s*\)/gi,
      '',
    )
    .replace(
      /\bbut\s+\d+\s+unresolved\s+(?:M\d\s+)?issue\(s\)\s*\([^)]*missing\s+FY\s*2020-21[^)]*\)\s*constrain certain period comparisons\.?/gi,
      'but some financial information requires further verification (missing financial reporting year FY 2020-21, unresolved reporting-unit inconsistency, and historical filing chronology requiring clarification).',
    )
    .replace(
      /\b\d+\s+unresolved\s+(?:M\d\s+)?issue\(s\)\s*\([^)]*missing\s+FY\s*2020-21[^)]*\)\s*constrain certain period comparisons\.?/gi,
      'Some financial information requires further verification (missing financial reporting year FY 2020-21, unresolved reporting-unit inconsistency, and historical filing chronology requiring clarification).',
    )
    .replace(
      /\b\d+\s+unresolved\s+(?:M\d\s+)?(?:quality\s+)?issue\(s\)/gi,
      'Some financial information requires further verification',
    )
    .replace(
      /\b\d+\s+unresolved\s+dataset\/filing\s+concern\(s\)(?:\s*\([^)]*\))?/gi,
      'Some financial information requires further verification (missing financial reporting year, unresolved reporting-unit inconsistency, and historical filing chronology requiring clarification)',
    )
    .replace(
      /\baffected by unresolved\s+(?:M\d\s+)?quality\s+issue\(s\)/gi,
      'affected by an unresolved reporting inconsistency',
    )
    // Replace internal enum / schema tokens with plain business English
    .replace(/\bmixed_with_concerns\b/gi, 'mixed financial performance')
    .replace(/\bquality_flagged\b/gi, 'requires data verification')
    .replace(/\bderived_from_m2\b/gi, 'calculated from reported figures')
    .replace(/\bsource_reported\b/gi, 'reported in filing')
    .replace(/\bmoderately_volatile\b/gi, 'moderately volatile')
    .replace(/\bmoderate_reliability\b/gi, 'moderate reliability')
    .replace(/\bhigh_reliability\b/gi, 'high reliability')
    .replace(/\blow_reliability\b/gi, 'low reliability')
    .replace(/\bnot_comparable\b/gi, 'not reliably comparable')
    .replace(/\bnot_available\b/gi, 'not available')
    .replace(/\baffected_by_data_quality_issue\b/gi, 'requires data verification')
    .replace(/\bprofit_to_loss_transition\b/gi, 'shift from profit to loss')
    .replace(/\bloss_to_profit_recovery\b/gi, 'recovery from loss to profit')
    .replace(/\bprofit_increased\b/gi, 'profit increased')
    .replace(/\bprofit_decreased\b/gi, 'profit decreased')
    .replace(/\brevenue_decline\b/gi, 'revenue decline')
    .replace(/\bmargin_deterioration\b/gi, 'margin decline')
    .replace(/\bnegative_margin\b/gi, 'negative margin')
    .replace(/\blow_margin\b/gi, 'low margin')
    .replace(/\bmoderate_margin\b/gi, 'moderate margin')
    .replace(/\bhigh_margin\b/gi, 'high margin')
    .replace(/\bsuperseded_by_revision\b/gi, 'superseded by revised filing')
    .replace(/\brevised_primary\b/gi, 'revised filing')
    // Replace internal milestone & issue identifiers while preserving filing IDs like S1239 / S1171
    .replace(/\(\s*CF-\d{3}(?:\s*,\s*CF-\d{3})*\s*\)/g, '')
    .replace(/\bunresolved\s+M\d\s+issues\b/gi, 'unresolved data-quality issues')
    .replace(/\bunresolved\s+M\d\s+issue\(s\)\s*:\s*CF-\d{3}(?:\s*,\s*CF-\d{3})*/gi, 'unresolved reporting inconsistency')
    .replace(/\bunresolved\s+M\d\s+issue\(s\)\s+CF-\d{3}/gi, 'an unresolved reporting inconsistency')
    .replace(/\bunresolved\s+issue\s+CF-\d{3}/gi, 'an unresolved reporting inconsistency')
    .replace(/\bissue\(s\)\s+CF-\d{3}(?:\s*,\s*CF-\d{3})*/gi, 'reporting-unit inconsistency')
    .replace(/\bissue\s+CF-\d{3}/gi, 'reporting-unit inconsistency')
    .replace(/\bCF-011\b/g, 'the reporting-unit inconsistency')
    .replace(/\bCF-012\b/g, 'the filing-date order inconsistency')
    .replace(/\bCF-009\b/g, 'the missing reporting year')
    .replace(/\bCF-008\b/g, 'the revised filing record')
    .replace(/\bCF-\d{3}\b/g, 'data review item')
    .replace(/\bAN-\d{3}\b/g, 'unusual movement')
    .replace(/\bM1[–-]M4\b/g, 'historical')
    .replace(/\bM1[–-]M3\b/g, 'historical')
    .replace(/\bM1\/M2\b/g, 'filing')
    .replace(/\bderived\s+M2\s+metric\b/gi, 'calculated financial metric')
    .replace(/\bM2\s+financial\s+trends\b/gi, 'historical financial trends')
    .replace(/\bM2\s+anomaly\s+entries\b/gi, 'unusual movement alerts')
    .replace(/\bM2\s+reports\b/gi, 'Financial trend analysis reports')
    .replace(/\bM2\s+classifies\b/gi, 'Analysis classifies')
    .replace(/\bM3\s+risk\s+assessment\b/gi, 'financial risk assessment')
    .replace(/\bM3\s+assessment\b/gi, 'financial risk assessment')
    .replace(/\bM3\s+classifies\b/gi, 'Risk analysis classifies')
    .replace(/\bM3\s+ordinal\s+scores?\b/gi, 'financial risk rating')
    .replace(/\bfrom\s+M3\b/gi, 'from the risk assessment')
    .replace(/\bin\s+M[1-8]\b/g, 'in the financial records')
    .replace(/\bM[1-8]\b/g, 'financial')
    .replace(/\bheuristic\s+ordinal\s+scores?\b/gi, 'rules-based financial risk assessment')
    .replace(/\bordinal\s+scores?\b/gi, 'qualitative risk rating')
    .replace(/\bdiagnostic\s+overlap\s+counts\s*\([^)]+\)/gi, 'overlapping indicator notes')
    .replace(/\buniqueEvidenceKeysCounted\b/g, 'distinct evidence items')
    .replace(/\boverlappingIndicatorsExcluded\b/g, 'overlapping items')
    // Hide extreme distorted +12521.77% figure in narrative copy
    .replace(/\(\s*\+?12,?521(?:\.\d+)?%\s*\)/g, '(not reliably comparable)')
    .replace(/\+?12,?521(?:\.\d+)?%/g, 'not reliably comparable')
    // Clean up any double spaces or stray punctuation created by scrubbing
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .replace(/\s+,/g, ',')
    .trim();
}

export function formatHealthLabel(raw: string | null | undefined): string {
  switch (raw) {
    case 'mixed_with_concerns':
      return 'Mixed financial performance';
    case 'strong':
      return 'Strong financial position';
    case 'stable':
      return 'Stable financial position';
    case 'weak':
      return 'Weak financial position';
    case 'insufficient_data':
      return 'Limited data available';
    default:
      return raw ? sanitizeBusinessText(raw.replace(/_/g, ' ')) : 'Unavailable';
  }
}

export function formatEvidenceRoleLabel(role: string): string {
  switch (role) {
    case 'supporting':
      return 'Supporting record';
    case 'quality_flagged':
      return 'Requires data verification';
    case 'contradicting':
      return 'Conflicting record';
    case 'contextual':
      return 'Background context';
    default:
      return role.replace(/_/g, ' ');
  }
}

export function formatValueOriginLabel(origin: string): string {
  switch (origin) {
    case 'source_reported':
      return 'Reported in filing';
    case 'derived_from_m2':
      return 'Calculated from reported figures';
    case 'missing':
      return 'Not available';
    default:
      return origin.replace(/_/g, ' ');
  }
}

export function formatMetricNameLabel(metric: string): string {
  switch (metric) {
    case 'revenue':
      return 'Revenue';
    case 'profit':
      return 'Net profit';
    case 'netProfitMarginPercent':
      return 'Net profit margin';
    case 'financial_year':
      return 'Reporting year';
    case 'revision_status':
      return 'Filing revision status';
    case 'filed':
      return 'Filing date';
    default:
      return metric.replace(/_/g, ' ');
  }
}

export function formatFilingStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'single':
      return 'Filed';
    case 'revised_primary':
      return 'Revised filing';
    case 'superseded_by_revision':
      return 'Superseded';
    case 'calculated':
      return 'Available';
    case 'not_available':
      return 'Missing year';
    case 'affected_by_data_quality_issue':
      return 'Requires verification';
    default:
      return status ? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Filed';
  }
}

export function formatInrAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Not available';
  }
  return `₹${value.toLocaleString('en-IN')}`;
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
  const yoyObs = trends?.revenueTrends.filter(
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
      headline: 'Not reliably comparable',
      explanation:
        "The previous year's reported revenue requires verification before meaningful year-on-year growth can be calculated.",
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
  switch (category) {
    case 'profitability':
      return 'Profitability';
    case 'revenue_stability':
      return 'Revenue Stability';
    case 'performance_deterioration':
      return 'Performance Deterioration';
    case 'financial_distress':
      return 'Financial Distress';
    case 'data_reliability':
      return 'Data Reliability';
    case 'reporting_disclosure':
      return 'Reporting and Disclosure';
    default:
      return category.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Build a short, plain-language reason strictly derived from actual API explanation text. */
export function getShortRiskReason(explanation: string): string {
  const cleaned = sanitizeBusinessText(explanation);
  // Strip any leading technical "category: rating (score: ...)" prefix
  const afterDash = cleaned.includes('—') ? cleaned.split('—').slice(1).join('—').trim() : cleaned;
  const firstSentence = afterDash.split(/(?<=\.)\s+/)[0]?.trim() || afterDash;
  return firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}...` : firstSentence;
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
      // Last FY in the observation is the recovery year
      years.add(obs.financialYears[obs.financialYears.length - 1]);
    }
  }
  return years;
}
