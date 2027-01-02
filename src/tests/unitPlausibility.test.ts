import { describe, expect, it } from 'vitest';
import { findUnitAlternatives, type YearFigures } from '../utils/unitPlausibility.ts';

const year = (
  financialYear: string,
  revenueLakhs: number | null,
  originalUnit: string | null = 'lakhs',
): YearFigures => ({
  financialYear,
  filingId: revenueLakhs === null ? null : `F-${financialYear}`,
  originalUnit,
  revenueLakhs,
  profitLakhs: revenueLakhs === null ? null : revenueLakhs / 10,
});

describe('findUnitAlternatives', () => {
  it('suggests crores when a "lakhs" figure is 100 times too small for its neighbours', () => {
    const [found] = findUnitAlternatives([
      year('2022-23', 638, 'crores'),
      { ...year('2023-24', 8.91), profitLakhs: 0.77 },
      year('2024-25', 1124.6),
    ]);
    expect(found).toMatchObject({
      financialYear: '2023-24',
      statedUnit: 'lakhs',
      likelyUnit: 'crores',
      reportedRevenueLakhs: 8.91,
      revenueLakhsIfCorrected: 891,
      profitLakhsIfCorrected: 77,
    });
  });

  it('stays silent for real growth, even fast growth', () => {
    expect(
      findUnitAlternatives([
        year('2016-17', 18.4, 'rupees'),
        year('2017-18', 96.4),
        year('2018-19', 214.7),
        year('2019-20', 198.3),
      ]),
    ).toEqual([]);
  });

  it('stays silent when no other unit fits either', () => {
    expect(
      findUnitAlternatives([year('2020-21', 600), year('2021-22', 60), year('2022-23', 640)]),
    ).toEqual([]);
  });

  it('needs a year on both sides, and looks past missing years to find one', () => {
    expect(findUnitAlternatives([year('2022-23', 638), year('2023-24', 8.91)])).toEqual([]);
    expect(
      findUnitAlternatives([
        year('2021-22', 638),
        year('2022-23', null, null),
        year('2023-24', 8.91),
        year('2024-25', 1124.6),
      ]),
    ).toHaveLength(1);
  });
});
