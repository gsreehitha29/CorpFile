import type { DateNormalizationResult, DetectedDateFormat } from '../types/filing.types.ts';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FINANCIAL_YEAR_PATTERN = /^(\d{4})-(\d{2})$/;

/** Determine whether a Gregorian calendar year is a leap year. */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Return the number of calendar days in a given 1-indexed month and year. */
export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/** Validate that year/month/day form a real Gregorian calendar date without rollover. */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1000 || year > 9999) {
    return false;
  }
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Detect the format of a raw date string without mutating it. */
export function detectDateFormat(value: string | null | undefined): DetectedDateFormat {
  if (value === null || value === undefined || value.trim() === '') {
    return 'MISSING';
  }
  const trimmed = value.trim();
  if (ISO_DATE_PATTERN.test(trimmed)) {
    return 'YYYY-MM-DD';
  }
  if (DMY_DATE_PATTERN.test(trimmed)) {
    return 'DD/MM/YYYY';
  }
  return 'UNKNOWN';
}

/**
 * Parse and validate a date string in YYYY-MM-DD or DD/MM/YYYY format.
 * Preserves the original value and never silently corrects invalid calendar dates.
 */
export function normalizeDate(rawDate: unknown): DateNormalizationResult {
  if (rawDate === null || rawDate === undefined) {
    return {
      originalValue: null,
      normalizedIsoDate: null,
      detectedFormat: 'MISSING',
      isValid: false,
      error: 'Date value is missing.',
    };
  }

  if (typeof rawDate !== 'string') {
    return {
      originalValue: String(rawDate),
      normalizedIsoDate: null,
      detectedFormat: 'UNKNOWN',
      isValid: false,
      error: `Expected date to be a string, received ${typeof rawDate}.`,
    };
  }

  const trimmed = rawDate.trim();
  if (trimmed === '') {
    return {
      originalValue: rawDate,
      normalizedIsoDate: null,
      detectedFormat: 'MISSING',
      isValid: false,
      error: 'Date string is empty.',
    };
  }

  const isoMatch = ISO_DATE_PATTERN.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);

    if (!isValidCalendarDate(year, month, day)) {
      return {
        originalValue: rawDate,
        normalizedIsoDate: null,
        detectedFormat: 'YYYY-MM-DD',
        isValid: false,
        error: `Invalid calendar date: "${rawDate}".`,
      };
    }

    return {
      originalValue: rawDate,
      normalizedIsoDate: formatIsoDate(year, month, day),
      detectedFormat: 'YYYY-MM-DD',
      isValid: true,
      error: null,
    };
  }

  const dmyMatch = DMY_DATE_PATTERN.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);

    if (!isValidCalendarDate(year, month, day)) {
      return {
        originalValue: rawDate,
        normalizedIsoDate: null,
        detectedFormat: 'DD/MM/YYYY',
        isValid: false,
        error: `Invalid calendar date: "${rawDate}".`,
      };
    }

    return {
      originalValue: rawDate,
      normalizedIsoDate: formatIsoDate(year, month, day),
      detectedFormat: 'DD/MM/YYYY',
      isValid: true,
      error: null,
    };
  }

  return {
    originalValue: rawDate,
    normalizedIsoDate: null,
    detectedFormat: 'UNKNOWN',
    isValid: false,
    error: `Unsupported date format: "${rawDate}". Expected YYYY-MM-DD or DD/MM/YYYY.`,
  };
}

/** Compare two ISO-8601 date strings (YYYY-MM-DD) chronologically. Nulls sort last. */
export function compareIsoDates(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

/** Sort items by an ISO date selector in ascending (or descending) chronological order. */
export function sortByIsoDate<T>(
  items: readonly T[],
  getIsoDate: (item: T) => string | null,
  direction: 'asc' | 'desc' = 'asc',
): T[] {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...items].sort((left, right) => {
    const cmp = compareIsoDates(getIsoDate(left), getIsoDate(right));
    return cmp * multiplier;
  });
}

/** Validate Indian financial year notation such as "2021-22" (including century rollover "1999-00"). */
export function isValidFinancialYearFormat(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const match = FINANCIAL_YEAR_PATTERN.exec(value.trim());
  if (!match) {
    return false;
  }
  const startYear = Number(match[1]);
  const endSuffix = Number(match[2]);
  const expectedSuffix = (startYear + 1) % 100;
  return endSuffix === expectedSuffix;
}

/** Extract the 4-digit start year from a valid financial year string (e.g. "2021-22" -> 2021). */
export function parseFinancialYearStart(fy: string): number | null {
  if (!isValidFinancialYearFormat(fy)) {
    return null;
  }
  return Number(fy.trim().slice(0, 4));
}

/** Format a 4-digit start year as an Indian financial year string (e.g. 2021 -> "2021-22"). */
export function formatFinancialYear(startYear: number): string {
  const endSuffix = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endSuffix}`;
}

/** Generate the contiguous sequence of financial years from minYear through maxYear inclusive. */
export function expandFinancialYearRange(years: readonly string[]): string[] {
  const startYears = years
    .map(parseFinancialYearStart)
    .filter((year): year is number => year !== null);

  if (startYears.length === 0) {
    return [];
  }

  const minYear = Math.min(...startYears);
  const maxYear = Math.max(...startYears);
  const sequence: string[] = [];

  for (let year = minYear; year <= maxYear; year += 1) {
    sequence.push(formatFinancialYear(year));
  }

  return sequence;
}
