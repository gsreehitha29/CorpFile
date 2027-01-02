import type {
  CompanyInfoPayload,
  FinancialOverview,
  NormalizedFilingRecord,
} from '../types/frontend.types.ts';
import { findUnitAlternatives } from '../../utils/unitPlausibility.ts';
import { PLAIN_EXPLANATIONS, formatDisplayDate, formatInrAmount } from './businessCopy.ts';
import { formatLakhs } from './formatters.ts';

export interface CompanyFact {
  label: string;
  value: string;
  note: string;
  filingIds: string[];
}

export interface ReviewItem {
  title: string;
  detail: string;
  /** What the reader should do about it. */
  action: string;
  filingIds: string[];
}

type Details = Record<string, unknown>;

const byDate = (a: NormalizedFilingRecord, b: NormalizedFilingRecord) =>
  (a.normalizedFiledDate ?? '9999').localeCompare(b.normalizedFiledDate ?? '9999');

const idOf = (record: NormalizedFilingRecord) => record.originalFilingId ?? 'Unknown';

const detailsOf = (record: NormalizedFilingRecord): Details =>
  record.recordType === 'non_financial' ? (record.eventDetails as Details) : {};

/** Who runs and owns the company, and what it has raised, as far as the filings show. */
export function buildCompanyFacts(records: readonly NormalizedFilingRecord[]): CompanyFact[] {
  const filings = [...records].sort(byDate);
  const ofType = (type: string) => filings.filter((f) => f.filingCategory === type);
  const facts: CompanyFact[] = [];

  const directors = new Map<string, string>();
  const boardFilings: string[] = [];
  for (const filing of filings) {
    const details = detailsOf(filing);
    if (filing.filingCategory === 'Incorporation' && Array.isArray(details.directors)) {
      details.directors.forEach((name) => directors.set(String(name), idOf(filing)));
    } else if (filing.filingCategory === 'Director joined') {
      directors.set(String(details.name), idOf(filing));
    } else if (filing.filingCategory === 'Director left') {
      directors.delete(String(details.name));
    } else {
      continue;
    }
    boardFilings.push(idOf(filing));
  }
  if (directors.size > 0) {
    facts.push({
      label: 'Current directors',
      value: [...directors.keys()].join(', '),
      note: 'After every joining and leaving filed so far',
      filingIds: boardFilings,
    });
  }

  const lastReturn = ofType('Annual return').pop();
  if (lastReturn) {
    facts.push({
      label: 'Shareholders',
      value: String(detailsOf(lastReturn).shareholders ?? 'Not stated'),
      note: `From the last annual return, FY ${lastReturn.financialYear}`,
      filingIds: [idOf(lastReturn)],
    });
  }

  const allotments = ofType('Share allotment');
  if (allotments.length > 0) {
    const raised = allotments.reduce((sum, f) => sum + Number(detailsOf(f).raised_inr ?? 0), 0);
    const shares = allotments.reduce((sum, f) => sum + Number(detailsOf(f).shares ?? 0), 0);
    facts.push({
      label: 'Raised from new shares',
      value: formatInrAmount(raised),
      note: `${shares.toLocaleString('en-IN')} shares, filed ${formatDisplayDate(allotments[0].normalizedFiledDate)}`,
      filingIds: allotments.map(idOf),
    });
  }

  const loans = ofType('Loan registered');
  const repaid = ofType('Loan repaid');
  if (loans.length > 0) {
    const details = detailsOf(loans[0]);
    const closed = repaid.some(
      (f) =>
        detailsOf(f).lender === details.lender && detailsOf(f).amount_inr === details.amount_inr,
    );
    facts.push({
      label: 'Bank loan',
      value: formatInrAmount(Number(details.amount_inr)),
      note: closed
        ? `${String(details.lender)}. A repayment is filed, but dated before the loan`
        : `${String(details.lender)}. No repayment filed`,
      filingIds: [...loans, ...repaid].map(idOf),
    });
  }

  return facts;
}

/** The problems a careful reader should clear before relying on the figures, most serious first. */
export function buildReviewItems(
  company: CompanyInfoPayload,
  overview: FinancialOverview,
  records: readonly NormalizedFilingRecord[],
): ReviewItem[] {
  const items: ReviewItem[] = [];

  for (const alt of findUnitAlternatives(overview.yearlySnapshot)) {
    items.push({
      title: `FY ${alt.financialYear} figures may be in the wrong unit`,
      detail:
        `${PLAIN_EXPLANATIONS.reportingUnitInconsistency} It states ${formatLakhs(alt.reportedRevenueLakhs)} of revenue, ` +
        `between ${formatLakhs(alt.previousRevenueLakhs)} and ${formatLakhs(alt.nextRevenueLakhs)} in the years around it. ` +
        `If the filing meant ${alt.likelyUnit}, revenue would be ${formatLakhs(alt.revenueLakhsIfCorrected)}, which fits the trend.`,
      action: `Check the unit on the signed accounts. We show the figure as filed and have not changed it.`,
      filingIds: [alt.filingId],
    });
  }

  if (company.missingFinancialYears.length > 0) {
    items.push({
      title: `No accounts for FY ${company.missingFinancialYears.join(', ')}`,
      detail: `${PLAIN_EXPLANATIONS.missingFinancialYear} Growth cannot be worked out across the gap.`,
      action: 'Ask the company for the accounts, or confirm they were never filed.',
      filingIds: [],
    });
  }

  const loan = records.find((f) => f.filingCategory === 'Loan registered');
  const repayment = records.find((f) => f.filingCategory === 'Loan repaid');
  if (
    loan?.normalizedFiledDate &&
    repayment?.normalizedFiledDate &&
    repayment.normalizedFiledDate < loan.normalizedFiledDate
  ) {
    items.push({
      title: 'A loan shows as repaid before it was registered',
      detail: PLAIN_EXPLANATIONS.chronologyInconsistency,
      action: 'Ask the lender for the sanction and closure dates.',
      filingIds: [idOf(repayment), idOf(loan)],
    });
  }

  const years = overview.yearlySnapshot.map((y) => y.financialYear);
  const withReturn = new Set(
    records.filter((f) => f.filingCategory === 'Annual return').map((f) => f.financialYear),
  );
  const noReturn = years.filter((fy) => !withReturn.has(fy));
  if (records.length > 0 && noReturn.length > 0) {
    items.push({
      title: `No annual return for ${noReturn.length} of ${years.length} years`,
      detail: `Missing for FY ${noReturn.join(', ')}. The shareholder count may be out of date.`,
      action: 'Confirm whether these were filed but left out of this data.',
      filingIds: [],
    });
  }

  return items;
}

export interface Highlights {
  strengths: string[];
  concerns: string[];
}

/**
 * Plain sentences worked out from the yearly figures. Profit signs and margins hold whatever
 * unit a filing used, so flagged years count here; revenue changes skip them.
 */
export function buildHighlights(overview: FinancialOverview): Highlights {
  const strengths: string[] = [];
  const concerns: string[] = [];
  const reported = overview.yearlySnapshot.filter((y) => y.profitLakhs !== null);
  const profitable = reported.filter((y) => y.profitLakhs! > 0);

  const lastLoss = reported.map((y) => y.profitLakhs! > 0).lastIndexOf(false);
  const streak = reported.slice(lastLoss + 1);
  if (streak.length >= 2) {
    strengths.push(
      `Profitable in the last ${streak.length} years with accounts, from FY ${streak[0].financialYear}.`,
    );
    const margins = streak.flatMap((y) => y.netProfitMarginPercent ?? []);
    if (margins.length >= 2) {
      strengths.push(
        `Kept between ${Math.min(...margins).toFixed(1)}% and ${Math.max(...margins).toFixed(1)}% of revenue as profit in those years.`,
      );
    }
  }
  if (profitable.length > 0) {
    const best = profitable.reduce((a, b) =>
      b.m1IssueIds.length === 0 && b.profitLakhs! > a.profitLakhs! ? b : a,
    );
    strengths.push(
      `Highest profit was ${formatLakhs(best.profitLakhs)}, in FY ${best.financialYear}.`,
    );
  }

  for (const year of reported.filter((y) => y.profitLakhs! < 0)) {
    const index = overview.yearlySnapshot.indexOf(year);
    const before = overview.yearlySnapshot[index - 1];
    const revenueFell =
      before?.revenueLakhs != null &&
      before.m1IssueIds.length === 0 &&
      year.m1IssueIds.length === 0 &&
      year.revenueLakhs! < before.revenueLakhs;
    concerns.push(
      `Lost ${formatLakhs(Math.abs(year.profitLakhs!))} in FY ${year.financialYear}` +
        (revenueFell
          ? `, when revenue fell from ${formatLakhs(before.revenueLakhs)} to ${formatLakhs(year.revenueLakhs)}.`
          : '.'),
    );
  }
  return { strengths, concerns };
}

/** One or two sentences a business owner can repeat. Uses reported figures only. */
export function buildHeadline(overview: FinancialOverview): string {
  const reported = overview.yearlySnapshot.filter((y) => y.revenueLakhs !== null);
  if (reported.length < 2) return 'There are not enough annual accounts to describe a trend yet.';
  const first = reported[0];
  const last = reported[reported.length - 1];
  const losses = reported.filter((y) => (y.profitLakhs ?? 0) < 0);
  const verb = last.revenueLakhs! >= first.revenueLakhs! ? 'grew' : 'fell';
  const lossText =
    losses.length === 0
      ? 'It made a profit in every year with accounts.'
      : `It made a loss in ${losses.length} of ${reported.length} years with accounts, most recently FY ${losses[losses.length - 1].financialYear}.`;
  return `Revenue ${verb} from ${formatLakhs(first.revenueLakhs)} in FY ${first.financialYear} to ${formatLakhs(last.revenueLakhs)} in FY ${last.financialYear}. ${lossText}`;
}
