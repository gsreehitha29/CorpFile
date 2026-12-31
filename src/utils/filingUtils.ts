import type {
  NonFinancialEventDetails,
  RawAccountsFiling,
  RawFilingRecord,
} from '../types/filing.types.ts';
import { normalizeToLakhs, parseFinancialUnit } from './currencyUtils.ts';
import { normalizeDate } from './dateUtils.ts';

const REVISION_INDICATOR_PATTERN = /\b(revised|revision|amended|amendment|restated|restatement)\b/i;

/** Type guard identifying Accounts (financial statement) records. */
export function isAccountsFiling(record: RawFilingRecord): record is RawAccountsFiling {
  return typeof record.form === 'string' && record.form.trim() === 'Accounts';
}

/** Safely extract a trimmed non-empty string note field from a raw record. */
export function extractNoteString(record: RawFilingRecord): string | null {
  if (typeof record.note !== 'string') {
    return null;
  }
  const trimmed = record.note.trim();
  return trimmed === '' ? null : trimmed;
}

/** Check whether a filing note explicitly declares a revision. */
export function hasExplicitRevisionIndicator(note: string | null): boolean {
  if (note === null) {
    return false;
  }
  return REVISION_INDICATOR_PATTERN.test(note);
}

/** Extract numeric sequence component from a filing ID such as "S1190" -> 1190. */
export function parseFilingIdNumber(filingId: string | null): number | null {
  if (filingId === null) {
    return null;
  }
  const match = /(\d+)$/.exec(filingId.trim());
  return match ? Number(match[1]) : null;
}

/** Produce a deterministic JSON string with recursively sorted object keys. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  const entries = sortedKeys.map(
    (key) => `${JSON.stringify(key)}:${stableStringify(obj[key])}`,
  );
  return `{${entries.join(',')}}`;
}

/**
 * Extract a comparable normalized snapshot of a raw filing for duplicate detection.
 * Dates are normalized to ISO-8601 when valid, financial units are lowercased,
 * and Accounts revenue/profit are converted to INR lakhs before comparison.
 */
export function buildComparableFilingSnapshot(
  record: RawFilingRecord,
): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  const excludedKeys = new Set(['filed', 'unit', 'revenue', 'profit']);

  snapshot.id = typeof record.id === 'string' ? record.id.trim() : (record.id ?? null);
  snapshot.form = typeof record.form === 'string' ? record.form.trim() : (record.form ?? null);

  const normalizedDate = normalizeDate(record.filed);
  snapshot.filed = normalizedDate.isValid
    ? normalizedDate.normalizedIsoDate
    : (record.filed ?? null);

  snapshot.financial_year =
    typeof record.financial_year === 'string'
      ? record.financial_year.trim()
      : (record.financial_year ?? null);

  if (isAccountsFiling(record)) {
    const parsedUnit = parseFinancialUnit(record.unit);
    const rev = normalizeToLakhs(record.revenue, record.unit);
    const prof = normalizeToLakhs(record.profit, record.unit);

    snapshot.unit = parsedUnit.unit ?? (typeof record.unit === 'string' ? record.unit.trim().toLowerCase() : (record.unit ?? null));
    snapshot.revenue_lakhs = rev.isValid ? rev.normalizedValue : (record.revenue ?? null);
    snapshot.profit_lakhs = prof.isValid ? prof.normalizedValue : (record.profit ?? null);
  }

  for (const key of Object.keys(record).sort()) {
    if (key in snapshot || excludedKeys.has(key)) {
      continue;
    }
    const val = record[key];
    if (val !== undefined) {
      snapshot[key] = typeof val === 'string' ? val.trim() : val;
    }
  }

  return snapshot;
}

/**
 * Extract non-financial event-specific attributes without forcing Accounts
 * properties onto non-financial records.
 */
export function extractNonFinancialEventDetails(
  record: RawFilingRecord,
): NonFinancialEventDetails {
  const details: NonFinancialEventDetails = {};

  if ('directors' in record) {
    details.directors = Array.isArray(record.directors)
      ? record.directors.map((d) => String(d))
      : (record.directors as null | undefined);
  }
  if ('capital_inr' in record) {
    details.capital_inr = record.capital_inr as number | null | undefined;
  }
  if ('shareholders' in record) {
    details.shareholders = record.shareholders as number | null | undefined;
  }
  if ('shares' in record) {
    details.shares = record.shares as number | null | undefined;
  }
  if ('raised_inr' in record) {
    details.raised_inr = record.raised_inr as number | null | undefined;
  }
  if ('lender' in record) {
    details.lender = record.lender as string | null | undefined;
  }
  if ('amount_inr' in record) {
    details.amount_inr = record.amount_inr as number | null | undefined;
  }
  if ('name' in record) {
    details.name = record.name as string | null | undefined;
  }

  return details;
}

/** Deep-clone a JSON-serializable object to prevent accidental mutation of source records. */
export function cloneRawRecord(record: RawFilingRecord): RawFilingRecord {
  return JSON.parse(JSON.stringify(record)) as RawFilingRecord;
}
