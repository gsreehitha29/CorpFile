import type {
  FinancialUnit,
  NormalizedFinancialMetrics,
  NormalizedMonetaryValue,
  NormalizedUnit,
} from '../types/financial.types.ts';

export const TARGET_FINANCIAL_UNIT: NormalizedUnit = 'lakhs';

const SUPPORTED_UNIT_FACTORS: Record<FinancialUnit, number> = {
  rupees: 1 / 100_000,
  lakhs: 1,
  crores: 100,
};

/** Parse and validate a monetary unit string into a canonical FinancialUnit. */
export function parseFinancialUnit(rawUnit: unknown): {
  unit: FinancialUnit | null;
  error: string | null;
} {
  if (rawUnit === null || rawUnit === undefined) {
    return { unit: null, error: 'Financial unit is missing.' };
  }
  if (typeof rawUnit !== 'string') {
    return {
      unit: null,
      error: `Expected financial unit to be a string, received ${typeof rawUnit}.`,
    };
  }
  const normalized = rawUnit.trim().toLowerCase();
  if (normalized === '') {
    return { unit: null, error: 'Financial unit is empty.' };
  }
  if (normalized === 'rupees' || normalized === 'lakhs' || normalized === 'crores') {
    return { unit: normalized, error: null };
  }
  return {
    unit: null,
    error: `Unsupported financial unit: "${rawUnit}". Supported units are rupees, lakhs, and crores.`,
  };
}

/** Return the multiplicative conversion factor from the given unit to INR lakhs. */
export function getConversionFactorToLakhs(unit: FinancialUnit): number {
  return SUPPORTED_UNIT_FACTORS[unit];
}

/**
 * Normalize a financial figure into INR lakhs without rounding intermediate calculations.
 * Negative values (such as net losses) are valid and preserved accurately.
 * Missing values or unsupported units are never guessed or defaulted.
 */
export function normalizeToLakhs(
  rawValue: unknown,
  rawUnit: unknown,
): NormalizedMonetaryValue {
  const originalUnit =
    rawUnit === null || rawUnit === undefined
      ? null
      : typeof rawUnit === 'string'
        ? rawUnit
        : String(rawUnit);

  const originalValue =
    rawValue === null || rawValue === undefined
      ? null
      : typeof rawValue === 'number' || typeof rawValue === 'string'
        ? rawValue
        : String(rawValue);

  if (rawValue === null || rawValue === undefined) {
    return {
      originalValue: null,
      originalUnit,
      normalizedValue: null,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      conversionFactor: null,
      isValid: false,
      error: 'Financial value is missing.',
    };
  }

  if (typeof rawValue !== 'number') {
    return {
      originalValue,
      originalUnit,
      normalizedValue: null,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      conversionFactor: null,
      isValid: false,
      error: `Expected numeric financial value, received ${typeof rawValue}.`,
    };
  }

  if (!Number.isFinite(rawValue)) {
    return {
      originalValue,
      originalUnit,
      normalizedValue: null,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      conversionFactor: null,
      isValid: false,
      error: `Financial value must be a finite number, received ${String(rawValue)}.`,
    };
  }

  const parsedUnit = parseFinancialUnit(rawUnit);
  if (parsedUnit.unit === null) {
    return {
      originalValue,
      originalUnit,
      normalizedValue: null,
      normalizedUnit: TARGET_FINANCIAL_UNIT,
      conversionFactor: null,
      isValid: false,
      error: parsedUnit.error,
    };
  }

  let normalizedValue: number;
  const factor = getConversionFactorToLakhs(parsedUnit.unit);

  switch (parsedUnit.unit) {
    case 'rupees':
      normalizedValue = rawValue / 100_000;
      break;
    case 'lakhs':
      normalizedValue = rawValue;
      break;
    case 'crores':
      normalizedValue = rawValue * 100;
      break;
  }

  return {
    originalValue: rawValue,
    originalUnit,
    normalizedValue,
    normalizedUnit: TARGET_FINANCIAL_UNIT,
    conversionFactor: factor,
    isValid: true,
    error: null,
  };
}

/** Normalize both revenue and profit metrics for an Accounts filing. */
export function normalizeFinancialMetrics(
  rawRevenue: unknown,
  rawProfit: unknown,
  rawUnit: unknown,
): NormalizedFinancialMetrics {
  return {
    revenue: normalizeToLakhs(rawRevenue, rawUnit),
    profit: normalizeToLakhs(rawProfit, rawUnit),
    unit: TARGET_FINANCIAL_UNIT,
  };
}
