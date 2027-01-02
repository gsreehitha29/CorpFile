/**
 * "What if the unit on this filing is wrong?"
 *
 * A filing that says "8.91 lakhs" between years of 638 and 1,124.60 lakhs is probably stated
 * in crores. We cannot prove that from the data, so this module never changes a figure. It
 * only reports an alternative reading, and only when exactly one other unit would fit.
 */
const LAKHS_PER_UNIT = { rupees: 1 / 100_000, lakhs: 1, crores: 100 } as const;
type Unit = keyof typeof LAKHS_PER_UNIT;

/** A year may be up to this many times smaller/larger than its neighbours and still "fit". */
const TOLERANCE = 2;

export interface YearFigures {
  financialYear: string;
  filingId: string | null;
  originalUnit: string | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
}

export interface UnitAlternative {
  financialYear: string;
  filingId: string;
  statedUnit: Unit;
  likelyUnit: Unit;
  reportedRevenueLakhs: number;
  revenueLakhsIfCorrected: number;
  profitLakhsIfCorrected: number | null;
  previousYear: string;
  previousRevenueLakhs: number;
  nextYear: string;
  nextRevenueLakhs: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function isUnit(value: string | null): value is Unit {
  return value !== null && value in LAKHS_PER_UNIT;
}

export function findUnitAlternatives(years: readonly YearFigures[]): UnitAlternative[] {
  const reported = years.filter((y) => y.revenueLakhs !== null && y.revenueLakhs > 0);
  const found: UnitAlternative[] = [];

  reported.forEach((year, i) => {
    const prev = reported[i - 1];
    const next = reported[i + 1];
    // Needs a neighbour on both sides: one side alone cannot separate a slip from real growth.
    if (!prev || !next || !year.filingId || !isUnit(year.originalUnit)) return;

    const stated = year.originalUnit;
    const revenue = year.revenueLakhs!;
    const low = Math.min(prev.revenueLakhs!, next.revenueLakhs!) / TOLERANCE;
    const high = Math.max(prev.revenueLakhs!, next.revenueLakhs!) * TOLERANCE;
    const fits = (value: number) => value >= low && value <= high;
    if (fits(revenue)) return;

    const factorFor = (unit: Unit) => LAKHS_PER_UNIT[unit] / LAKHS_PER_UNIT[stated];
    const candidates = (Object.keys(LAKHS_PER_UNIT) as Unit[]).filter(
      (unit) => unit !== stated && fits(revenue * factorFor(unit)),
    );
    if (candidates.length !== 1) return;

    const factor = factorFor(candidates[0]);
    found.push({
      financialYear: year.financialYear,
      filingId: year.filingId,
      statedUnit: stated,
      likelyUnit: candidates[0],
      reportedRevenueLakhs: revenue,
      revenueLakhsIfCorrected: round2(revenue * factor),
      profitLakhsIfCorrected: year.profitLakhs === null ? null : round2(year.profitLakhs * factor),
      previousYear: prev.financialYear,
      previousRevenueLakhs: prev.revenueLakhs!,
      nextYear: next.financialYear,
      nextRevenueLakhs: next.revenueLakhs!,
    });
  });

  return found;
}
