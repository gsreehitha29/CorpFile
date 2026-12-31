import { describe, expect, it } from 'vitest';
import { normalizeFinancialMetrics, normalizeToLakhs } from '../utils/currencyUtils.ts';

describe('currencyUtils', () => {
  it('converts rupees to INR lakhs accurately without rounding', () => {
    const result = normalizeToLakhs(1840000, 'rupees');
    expect(result.isValid).toBe(true);
    expect(result.normalizedValue).toBe(18.4);
    expect(result.originalValue).toBe(1840000);
    expect(result.originalUnit).toBe('rupees');
    expect(result.normalizedUnit).toBe('lakhs');
  });

  it('preserves unrounded precision for rupees conversion', () => {
    const result = normalizeToLakhs(123456, 'rupees');
    expect(result.isValid).toBe(true);
    expect(result.normalizedValue).toBe(1.23456);
  });

  it('converts crores to INR lakhs accurately', () => {
    const revenue = normalizeToLakhs(6.38, 'crores');
    const profit = normalizeToLakhs(0.54, 'crores');
    expect(revenue.normalizedValue).toBe(638);
    expect(profit.normalizedValue).toBe(54);
  });

  it('keeps lakhs values unchanged', () => {
    const result = normalizeToLakhs(214.7, 'lakhs');
    expect(result.isValid).toBe(true);
    expect(result.normalizedValue).toBe(214.7);
    expect(result.conversionFactor).toBe(1);
  });

  it('handles case-insensitive unit strings with surrounding whitespace', () => {
    const result = normalizeToLakhs(2, ' Crores ');
    expect(result.isValid).toBe(true);
    expect(result.normalizedValue).toBe(200);
  });

  it('retains negative profit as a valid financial value (loss)', () => {
    const rupeeLoss = normalizeToLakhs(-310000, 'rupees');
    expect(rupeeLoss.isValid).toBe(true);
    expect(rupeeLoss.normalizedValue).toBe(-3.1);
    expect(rupeeLoss.error).toBeNull();

    const lakhLoss = normalizeToLakhs(-22.6, 'lakhs');
    expect(lakhLoss.isValid).toBe(true);
    expect(lakhLoss.normalizedValue).toBe(-22.6);
  });

  it('rejects unsupported or missing units without guessing', () => {
    const unsupported = normalizeToLakhs(500, 'millions');
    expect(unsupported.isValid).toBe(false);
    expect(unsupported.normalizedValue).toBeNull();
    expect(unsupported.error).toContain('Unsupported financial unit');

    const missingUnit = normalizeToLakhs(500, null);
    expect(missingUnit.isValid).toBe(false);
    expect(missingUnit.normalizedValue).toBeNull();
  });

  it('rejects missing, non-numeric, or non-finite values', () => {
    expect(normalizeToLakhs(null, 'lakhs').isValid).toBe(false);
    expect(normalizeToLakhs('100', 'lakhs').isValid).toBe(false);
    expect(normalizeToLakhs(Number.NaN, 'lakhs').isValid).toBe(false);
    expect(normalizeToLakhs(Number.POSITIVE_INFINITY, 'lakhs').isValid).toBe(false);
  });

  it('normalizes revenue and profit together', () => {
    const metrics = normalizeFinancialMetrics(1840000, -310000, 'rupees');
    expect(metrics.unit).toBe('lakhs');
    expect(metrics.revenue.normalizedValue).toBe(18.4);
    expect(metrics.profit.normalizedValue).toBe(-3.1);
  });
});
