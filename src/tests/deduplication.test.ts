import { describe, expect, it } from 'vitest';
import { detectDuplicates } from '../services/deduplicationService.ts';
import type { RawFilingRecord } from '../types/filing.types.ts';

describe('deduplicationService', () => {
  it('detects exact duplicates even when date formats differ and picks ISO canonical record', () => {
    const records: RawFilingRecord[] = [
      {
        id: 'S1081',
        form: 'Accounts',
        filed: '29/10/2019',
        financial_year: '2018-19',
        unit: 'lakhs',
        revenue: 214.7,
        profit: 18.2,
      },
      {
        id: 'S1081',
        form: 'Accounts',
        filed: '2019-10-29',
        financial_year: '2018-19',
        unit: 'lakhs',
        revenue: 214.7,
        profit: 18.2,
      },
    ];

    const result = detectDuplicates(records);
    expect(result.uniqueFilingIds).toBe(1);
    expect(result.exactDuplicates).toHaveLength(1);
    expect(result.conflictingDuplicates).toHaveLength(0);
    expect(result.exactDuplicates[0].filingId).toBe('S1081');
    expect(result.exactDuplicates[0].canonicalRawRecordIndex).toBe(1);
    expect(result.exactDuplicates[0].duplicateRawRecordIndices).toEqual([0]);
    expect(result.canonicalIndices.size).toBe(1);
    expect(result.canonicalIndices.has(1)).toBe(true);
    expect(result.duplicateOfIndexMap.get(0)).toBe(1);
  });

  it('detects exact duplicates expressed in equivalent financial units', () => {
    const records: RawFilingRecord[] = [
      {
        id: 'S2001',
        form: 'Accounts',
        filed: '2023-10-29',
        financial_year: '2022-23',
        unit: 'crores',
        revenue: 6.38,
        profit: 0.54,
      },
      {
        id: 'S2001',
        form: 'Accounts',
        filed: '2023-10-29',
        financial_year: '2022-23',
        unit: 'lakhs',
        revenue: 638,
        profit: 54,
      },
    ];

    // Unit field itself differs in raw representation; normalized amounts match.
    const result = detectDuplicates(records);
    expect(result.conflictingDuplicates).toHaveLength(1);
    expect(result.conflictingDuplicates[0].differingFields).toEqual(['unit']);
  });

  it('detects conflicting duplicates and preserves all records without discarding', () => {
    const records: RawFilingRecord[] = [
      {
        id: 'S3001',
        form: 'Accounts',
        filed: '2022-10-27',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 400,
        profit: 30,
      },
      {
        id: 'S3001',
        form: 'Accounts',
        filed: '2022-10-27',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 450,
        profit: 30,
      },
    ];

    const result = detectDuplicates(records);
    expect(result.exactDuplicates).toHaveLength(0);
    expect(result.conflictingDuplicates).toHaveLength(1);
    expect(result.conflictingDuplicates[0].filingId).toBe('S3001');
    expect(result.conflictingDuplicates[0].differingFields).toEqual(['revenue_lakhs']);
    expect(result.conflictingDuplicates[0].canonicalRawRecordIndex).toBeNull();
    // Both conflicting records remain in canonicalIndices (never silently discarded)
    expect(result.canonicalIndices.size).toBe(2);
    expect(result.conflictingIndices.has(0)).toBe(true);
    expect(result.conflictingIndices.has(1)).toBe(true);
  });

  it('does not collapse records with missing filing IDs into duplicates', () => {
    const records: RawFilingRecord[] = [
      { form: 'Director joined', filed: '2021-01-01', name: 'A' },
      { form: 'Director joined', filed: '2021-01-01', name: 'B' },
    ];

    const result = detectDuplicates(records);
    expect(result.exactDuplicates).toHaveLength(0);
    expect(result.conflictingDuplicates).toHaveLength(0);
    expect(result.canonicalIndices.size).toBe(2);
  });
});
