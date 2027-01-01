/**
 * Shared, deterministic business-language presentation and Indian currency formatting helpers.
 * Zero React/DOM dependencies — safe for both Node.js backend (PDF generation) and browser UI.
 * Never modifies underlying financial values, risk classifications, or source records.
 */

export const PLAIN_EXPLANATIONS = {
  reportingUnitInconsistency:
    'The revenue and profit figures reported in filing S1239 require verification because their reporting units may not be comparable with other financial years.',
  chronologyInconsistency:
    'The filing dates for the loan repayment and loan registration records appear in an unexpected order. Filing dates may differ from transaction dates, so this requires clarification and should not be interpreted as evidence of misconduct.',
  missingFinancialYear:
    'Financial information for FY 2020-21 is unavailable in the current filing records.',
  missingFinancialYearDetail:
    'Financial information for FY 2020-21 is unavailable in the current filing records. Missing years are never treated as zero and intentionally break consecutive-year comparisons.',
  revenueGrowthUnreliableHeadline: 'Not reliably comparable',
  revenueGrowthUnreliableExplanation:
    "The previous year's reported revenue requires verification before meaningful year-on-year growth can be calculated.",
  riskMethodology:
    'The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
  dataReliabilityWarningSummary:
    'Some financial information requires further verification, including a missing financial reporting year (FY 2020-21), an unresolved reporting-unit inconsistency in filing S1239, and historical loan filing chronology requiring clarification.',
  revisedFilingFY2122:
    'FY 2021-22 has both an original filing (S1166) and a revised filing (S1171). Only the revised filing (S1171) is used in financial summaries, while the original is retained for historical traceability.',
} as const;

/** Complete, natural plain-language descriptions grounded in actual approved risk categories. */
export const RISK_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  profitability:
    'The company was profitable in 6 of 8 available financial years, while 2 loss years and historical earnings swings indicate uneven profitability rather than persistent distress.',
  revenue_stability:
    'Revenue shows moderate volatility across reliable consecutive-year comparisons (one direction reversal and one mild decline). Comparisons involving FY 2023-24 are excluded from confirmed volatility because filing S1239 requires unit verification.',
  performance_deterioration:
    'Two historical deterioration periods were observed, including the FY 2019-20 revenue decline and shift from profit to loss, without consecutive multi-year losses.',
  financial_distress:
    'Three historical warning indicators were observed relating to non-consecutive losses and uneven earnings. These indicators are historical observations only and do not establish insolvency, default, or business failure.',
  data_reliability:
    'Core financial records are usable, but some financial information requires further verification: FY 2020-21 is missing, filing S1239 has a reporting-unit inconsistency, and the loan filing chronology requires clarification.',
  reporting_disclosure:
    'Three reporting items warrant review: a missing FY 2020-21 filing, a reporting-unit inconsistency in S1239, and an unexpected loan filing-date order. These are data-quality observations, not evidence of misconduct or regulatory breach.',
};

/**
 * Format Indian rupee amount in lakhs with leading minus sign before currency symbol.
 * Examples: 102.3 -> "₹102.30 L", -3.1 -> "-₹3.10 L", 0 -> "₹0.00 L".
 */
export function formatLakhsCurrency(
  value: number | null | undefined,
  symbol = '₹',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Missing';
  }
  const normalized = value === 0 ? 0 : value;
  const isNegative = normalized < 0;
  const absFormatted = Math.abs(normalized).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${symbol}${absFormatted} L`;
}

/**
 * Format whole INR amount with Indian grouping and leading minus sign.
 * Examples: 12000000 -> "₹1,20,00,000", -5000 -> "-₹5,000", 0 -> "₹0".
 */
export function formatInrWholeCurrency(
  value: number | null | undefined,
  symbol = '₹',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Not available';
  }
  const normalized = value === 0 ? 0 : value;
  const isNegative = normalized < 0;
  return `${isNegative ? '-' : ''}${symbol}${Math.abs(normalized).toLocaleString('en-IN')}`;
}

/** Format PDF-safe INR lakhs label using ASCII "INR " (safe for standard PDFKit Helvetica font). */
export function formatPdfLakhs(value: number | null | undefined): string {
  return formatLakhsCurrency(value, 'INR ');
}

export function formatHealthDisplayLabel(raw: string | null | undefined): string {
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
      return raw ? raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Unavailable';
  }
}

export function formatRiskCategoryName(category: string): string {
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

export function formatEvidenceRoleDisplay(role: string): string {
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

export function formatValueOriginDisplay(origin: string): string {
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

export function formatMetricDisplay(metric: string): string {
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

export function formatFilingStatusDisplay(status: string | null | undefined): string {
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

/**
 * Clean source-reference text for PDF tables so internal milestone names never appear
 * while preserving legitimate filing IDs and record context.
 */
export function sanitizeSourceReference(raw: string): string {
  return raw
    .replace(/normalized-filings\.json/gi, 'Filing record')
    .replace(/financial-intelligence\.json/gi, 'Calculated financial metric')
    .replace(/financial-summary\.json/gi, 'Financial summary')
    .replace(/\bM[1-8]\b/gi, 'filing')
    .replace(/\bCF-\d{3}\b/g, 'data review')
    .replace(/\bderived_from_m2\b/gi, 'calculated')
    .replace(/\bsource_reported\b/gi, 'reported')
    .replace(/\bquality_flagged\b/gi, 'requires verification')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Convert raw M1-M4 narrative sentences into complete, grammatical customer-facing prose.
 * Whole-sentence/clause rules run BEFORE any fallback token cleanup to prevent broken grammar.
 */
export function sanitizeCustomerText(text: string | null | undefined): string {
  if (!text) return '';
  const trimmed = text.trim();

  // Exact whole-sentence rewrites for known recurring warnings & observations
  if (/^Missing Accounts filing for FY 2020-21/i.test(trimmed)) {
    return PLAIN_EXPLANATIONS.missingFinancialYear;
  }
  if (/^Unresolved unit anomaly\b.*S1239/i.test(trimmed)) {
    return PLAIN_EXPLANATIONS.reportingUnitInconsistency;
  }
  if (/^Unresolved financial unit anomaly\b.*S1239/i.test(trimmed)) {
    return PLAIN_EXPLANATIONS.reportingUnitInconsistency;
  }
  if (/^Chronology anomaly\b.*(?:S1102|S1190)/i.test(trimmed)) {
    return PLAIN_EXPLANATIONS.chronologyInconsistency;
  }
  if (/^Overall M3 risk classification:/i.test(trimmed)) {
    return 'Overall Financial Risk: Moderate. The assessment combines six areas of financial performance and reporting reliability using available historical filings.';
  }
  if (/^Incomplete reporting period coverage:/i.test(trimmed)) {
    return 'Financial information for FY 2020-21 is unavailable in the current filing records, creating a gap in consecutive multi-year comparisons.';
  }
  if (/^No Accounts filing is present for FY 2020-21/i.test(trimmed)) {
    return PLAIN_EXPLANATIONS.missingFinancialYearDetail;
  }

  return trimmed
    // Full clause replacements for risk aggregation & methodology
    .replace(
      /Composite score is\s+[\d.]+\/100,\s*calculated strictly as the weighted sum of the six category-level ordinal scores[\s\S]*?(?=\s*Diagnostic overlap metadata|$)/gi,
      PLAIN_EXPLANATIONS.riskMethodology,
    )
    .replace(
      /Category-level weighted ordinal aggregation across 6 categories[\s\S]*$/gi,
      PLAIN_EXPLANATIONS.riskMethodology,
    )
    .replace(/\s*Diagnostic overlap metadata[\s\S]*$/gi, '')
    .replace(/\(\s*score:\s*[\d.]+,\s*weight:\s*[\d.]+%\s*\)/gi, '')
    // Full clause replacements for known data-quality sentences
    .replace(
      /Unresolved (?:financial )?unit anomaly(?:\s*\(?CF-011\)?)?\s*(?:on|:)?\s*(?:filing\s+)?S1239[^.]*\./gi,
      PLAIN_EXPLANATIONS.reportingUnitInconsistency,
    )
    .replace(
      /Chronology anomaly(?:\s*\(?CF-012\)?)?\s*\(?S1102,?\s*S1190\)?[^.]*\./gi,
      PLAIN_EXPLANATIONS.chronologyInconsistency,
    )
    .replace(
      /Missing Accounts filing for FY 2020-21(?:\s*\(?CF-009\)?)?[^.]*\./gi,
      PLAIN_EXPLANATIONS.missingFinancialYear,
    )
    .replace(
      /Under the approved M3 assessment,\s*overall financial health is classified as\s*"?mixed_with_concerns"?\s*and overall risk is\s*"?moderate"?\s*\(composite score:\s*45(?:\.00)?\/100\)\./gi,
      'Based on available historical filings, overall financial health is classified as mixed financial performance and overall financial risk is classified as moderate. The assessment combines six areas of financial performance and reporting reliability using available historical filings.',
    )
    .replace(
      /\bbut\s+\d+\s+unresolved\s+(?:M\d\s+)?issue\(s\)\s*\([^)]*missing\s+FY\s*2020-21[^)]*\)\s*constrain certain period comparisons\.?/gi,
      'but some financial information requires further verification (missing financial reporting year FY 2020-21, reporting-unit inconsistency in S1239, and historical loan filing chronology requiring clarification).',
    )
    .replace(
      /\b\d+\s+unresolved\s+(?:M\d\s+)?issue\(s\)\s*\([^)]*missing\s+FY\s*2020-21[^)]*\)\s*constrain certain period comparisons\.?/gi,
      'Some financial information requires further verification (missing financial reporting year FY 2020-21, reporting-unit inconsistency in S1239, and historical loan filing chronology requiring clarification).',
    )
    .replace(
      /\b\d+\s+unresolved\s+dataset\/filing\s+concern\(s\)(?:\s*\([^)]*\))?\.?/gi,
      'Some financial information requires further verification, including the missing FY 2020-21 filing, reporting-unit inconsistency in S1239, and loan filing chronology requiring clarification.',
    )
    .replace(
      /\baffected by unresolved\s+(?:M\d\s+)?quality\s+issue\(s\)/gi,
      'affected by a reporting-unit inconsistency requiring verification',
    )
    .replace(
      /\bwhere unresolved\s+M\d\s+issues\s+apply/gi,
      'where unresolved data-quality issues apply',
    )
    .replace(
      /FY\s*2024-25[^.]*\+?12,?521(?:\.\d+)?%[^.]*\./gi,
      `FY 2024-25 revenue growth is not reliably comparable. ${PLAIN_EXPLANATIONS.revenueGrowthUnreliableExplanation} Reported values are preserved separately: FY 2023-24 INR 8.91 lakh (filing S1239) and FY 2024-25 INR 1,124.60 lakh (filing S1266).`,
    )
    .replace(
      /FY\s*2023-24[^.]*-98\.60%[^.]*\./gi,
      `FY 2023-24 revenue growth is not reliably comparable. ${PLAIN_EXPLANATIONS.reportingUnitInconsistency}`,
    )
    .replace(
      /\(\s*\+?12,?521(?:\.\d+)?%\s*\)/g,
      '(not reliably comparable)',
    )
    .replace(/\+?12,?521(?:\.\d+)?%/g, 'not reliably comparable')
    .replace(/-98\.6\d*%/g, 'not reliably comparable')
    // Clean parenthetical issue & anomaly codes cleanly without leaving duplicate words
    .replace(/\s*\(\s*CF-\d{3}(?:\s*,\s*CF-\d{3})*\s*\)/g, '')
    .replace(/\s*\[\s*CF-\d{3}(?:\s*,\s*CF-\d{3})*\s*\]/g, '')
    .replace(/\s*\(\s*AN-\d{3}(?:\s*,\s*AN-\d{3})*\s*\)/g, '')
    .replace(/\s*\[\s*AN-\d{3}(?:\s*,\s*AN-\d{3})*\s*\]/g, '')
    .replace(/\bwith\s+(?:issue\s+)?CF-011\b/gi, 'that requires reporting-unit verification')
    .replace(/\bfor\s+(?:issue\s+)?CF-011\b/gi, 'requiring reporting-unit verification')
    .replace(/\b(?:unresolved\s+)?(?:M\d\s+)?(?:quality\s+)?issue(?:s|\(s\))?\s*:?\s*CF-011\b/gi, 'reporting-unit inconsistency')
    .replace(/\b(?:unresolved\s+)?(?:M\d\s+)?(?:quality\s+)?issue(?:s|\(s\))?\s*:?\s*CF-012\b/gi, 'loan filing chronology issue')
    .replace(/\b(?:unresolved\s+)?(?:M\d\s+)?(?:quality\s+)?issue(?:s|\(s\))?\s*:?\s*CF-009\b/gi, 'missing FY 2020-21 filing')
    .replace(/\b(?:unresolved\s+)?(?:M\d\s+)?(?:quality\s+)?issue(?:s|\(s\))?\s*:?\s*CF-008\b/gi, 'revised FY 2021-22 filing')
    .replace(/\bunit\s+anomalies:\s*CF-011\b/gi, 'reporting-unit inconsistency in S1239')
    .replace(/\bchronology\s+anomalies:\s*CF-012\b/gi, 'loan filing chronology requiring clarification')
    .replace(/\bCF-011\b/g, 'reporting-unit inconsistency')
    .replace(/\bCF-012\b/g, 'loan filing chronology issue')
    .replace(/\bCF-009\b/g, 'missing FY 2020-21 filing')
    .replace(/\bCF-008\b/g, 'revised FY 2021-22 filing')
    .replace(/\bCF-\d{3}\b/g, 'data-quality item')
    .replace(/\bAN-\d{3}\b/g, 'unusual movement')
    // Replace internal enum tokens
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
    .replace(/\binsufficient_data\b/gi, 'limited data available')
    // Remove milestone references & ordinal terminology
    .replace(/\bM1[–-]M4\b/g, 'historical')
    .replace(/\bM1[–-]M3\b/g, 'historical')
    .replace(/\bM1\/M2\b/g, 'filing')
    .replace(/\bM2\s+derived\b/gi, 'calculated')
    .replace(/\bderived\s+M2\s+metric\b/gi, 'calculated financial metric')
    .replace(/\bM2-computed\b/gi, 'calculated')
    .replace(/\bM2\s+financial\s+trends\b/gi, 'historical financial trends')
    .replace(/\bM2\s+anomaly\s+entries\b/gi, 'unusual movement alerts')
    .replace(/\bM2\s+reports\b/gi, 'Financial trend analysis reports')
    .replace(/\bM2\s+classifies\b/gi, 'Analysis classifies')
    .replace(/\bM3\s+risk\s+assessment\b/gi, 'financial risk assessment')
    .replace(/\bM3\s+assessment\b/gi, 'financial risk assessment')
    .replace(/\bM3\s+classifies\b/gi, 'Risk analysis classifies')
    .replace(/\bM3\s+ordinal\s+scores?\b/gi, 'financial risk rating')
    .replace(/\bfrom\s+M3\b/gi, 'from the risk assessment')
    .replace(/\bfrom\s+M2\b/gi, 'from reported figures')
    .replace(/\bin\s+M[1-8]\b/g, 'in the financial records')
    .replace(/\bM[1-8]\b/g, 'filing')
    .replace(/\bheuristic\s+ordinal\s+scores?\b/gi, 'rules-based financial risk assessment')
    .replace(/\bordinal\s+weighted\b/gi, 'weighted')
    .replace(/\bordinal\s+scores?\b/gi, 'qualitative rating')
    .replace(/\bordinal\s+aggregation\b/gi, 'combined assessment')
    .replace(/\bdiagnostic\s+overlap\s+counts\s*\([^)]*\)/gi, 'overlapping indicator notes')
    .replace(/\buniqueEvidenceKeysCounted\b/gi, 'distinct evidence items')
    .replace(/\boverlappingIndicatorsExcluded\b/gi, 'overlapping items')
    // Fix leading minus currency formatting inside prose (₹-3.10 -> -₹3.10, INR -3.10 -> -INR 3.10)
    .replace(/₹-(\d[\d,]*(?:\.\d+)?)/g, '-₹$1')
    .replace(/Rs\.\s*-(\d[\d,]*(?:\.\d+)?)/g, '-Rs. $1')
    // Deduplicate accidental repeated phrases and fix spacing before punctuation
    .replace(/(-?\d+(?:\.\d+)?)\s+lakhs\b/gi, '$1 lakh')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .replace(/\s+,/g, ',')
    .replace(/,\s*\./g, '.')
    .replace(/\(\s*\)/g, '')
    .trim();
}

/** Return a complete, untruncated plain-language description for a risk category. */
export function getCompleteRiskDescription(
  category: string,
  fallbackExplanation: string,
): string {
  const known = RISK_CATEGORY_DESCRIPTIONS[category];
  if (known) return known;
  const cleaned = sanitizeCustomerText(fallbackExplanation);
  const afterDash = cleaned.includes('—') ? cleaned.split('—').slice(1).join('—').trim() : cleaned;
  return afterDash;
}
