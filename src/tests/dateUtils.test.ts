import { describe, expect, it } from 'vitest';
import {
  compareIsoDates,
  expandFinancialYearRange,
  isValidFinancialYearFormat,
  normalizeDate,
  sortByIsoDate,
} from '../utils/dateUtils.ts';

describe('dateUtils', () => {
  it('normalizes valid YYYY-MM-DD dates unchanged', () => {
    const result = normalizeDate('2019-10-29');
    expect(result).toEqual({
      originalValue: '2019-10-29',
      normalizedIsoDate: '2019-10-29',
      detectedFormat: 'YYYY-MM-DD',
      isValid: true,
      error: null,
    });
  });

  it('normalizes valid DD/MM/YYYY dates into ISO-8601 format', () => {
    const result = normalizeDate('29/10/2019');
    expect(result).toEqual({
      originalValue: '29/10/2019',
      normalizedIsoDate: '2019-10-29',
      detectedFormat: 'DD/MM/YYYY',
      isValid: true,
      error: null,
    });
  });

  it('validates leap year dates correctly', () => {
    expect(normalizeDate('29/02/2020').isValid).toBe(true);
    expect(normalizeDate('29/02/2020').normalizedIsoDate).toBe('2020-02-29');
    expect(normalizeDate('2024-02-29').isValid).toBe(true);

    const nonLeap = normalizeDate('29/02/2019');
    expect(nonLeap.isValid).toBe(false);
    expect(nonLeap.normalizedIsoDate).toBeNull();
    expect(nonLeap.originalValue).toBe('29/02/2019');
  });

  it('rejects invalid calendar dates without silent rollover', () => {
    const feb30 = normalizeDate('2023-02-30');
    expect(feb30.isValid).toBe(false);
    expect(feb30.normalizedIsoDate).toBeNull();
    expect(feb30.originalValue).toBe('2023-02-30');

    const month13 = normalizeDate('15/13/2021');
    expect(month13.isValid).toBe(false);
    expect(month13.normalizedIsoDate).toBeNull();
    expect(month13.originalValue).toBe('15/13/2021');

    const april31 = normalizeDate('2022-04-31');
    expect(april31.isValid).toBe(false);
    expect(april31.normalizedIsoDate).toBeNull();
  });

  it('handles missing, empty, and unsupported date formats cleanly', () => {
    expect(normalizeDate(null)).toMatchObject({
      originalValue: null,
      normalizedIsoDate: null,
      detectedFormat: 'MISSING',
      isValid: false,
    });
    expect(normalizeDate('')).toMatchObject({
      originalValue: '',
      normalizedIsoDate: null,
      detectedFormat: 'MISSING',
      isValid: false,
    });
    expect(normalizeDate('10-29-2019')).toMatchObject({
      originalValue: '10-29-2019',
      normalizedIsoDate: null,
      detectedFormat: 'UNKNOWN',
      isValid: false,
    });
  });

  it('supports chronological sorting with nulls last', () => {
    const items = [
      { id: 'B', date: '2020-01-20' },
      { id: 'D', date: null },
      { id: 'A', date: '2019-06-30' },
      { id: 'C', date: '2021-01-12' },
    ];
    expect(sortByIsoDate(items, (i) => i.date).map((i) => i.id)).toEqual([
      'A',
      'B',
      'C',
      'D',
    ]);
    expect(compareIsoDates('2019-06-30', '2020-01-20')).toBe(-1);
  });

  it('validates and expands financial year ranges', () => {
    expect(isValidFinancialYearFormat('2021-22')).toBe(true);
    expect(isValidFinancialYearFormat('1999-00')).toBe(true);
    expect(isValidFinancialYearFormat('2021-23')).toBe(false);
    expect(isValidFinancialYearFormat('2021')).toBe(false);

    expect(expandFinancialYearRange(['2016-17', '2019-20', '2021-22'])).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
    ]);
  });
});
