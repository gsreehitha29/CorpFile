import { describe, expect, it } from 'vitest';
import { processFilingsDataset } from '../services/normalizationService.ts';
import type { RawFilingsDataset } from '../types/filing.types.ts';

function makeDataset(filings: RawFilingsDataset['filings']): RawFilingsDataset {
  return { company: 'Synthetic Test Co', filings };
}

describe('validation & revision handling', () => {
  it('selects explicit revised filing and preserves original record', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'R1',
          form: 'Accounts',
          filed: '2022-10-27',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 402.9,
          profit: 31.5,
        },
        {
          id: 'R2',
          form: 'Accounts',
          filed: '2022-12-15',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 412.9,
          profit: 29.8,
          note: 'Revised',
        },
      ]),
      'synthetic.json',
    );

    expect(result.normalizedFilings.filings).toHaveLength(2);
    expect(result.financialSummary.summary).toHaveLength(1);
    expect(result.financialSummary.summary[0].sourceFilingId).toBe('R2');
    expect(result.financialSummary.summary[0].revenueLakhs).toBe(412.9);
    expect(result.financialSummary.summary[0].supersededFilingIds).toEqual(['R1']);

    const original = result.normalizedFilings.filings.find(
      (f) => f.originalFilingId === 'R1',
    );
    expect(original?.recordType).toBe('financial');
    if (original?.recordType === 'financial') {
      expect(original.revision.status).toBe('superseded_by_revision');
      expect(original.revision.supersededByFilingId).toBe('R2');
    }
  });

  it('flags ambiguous multiple Accounts filings when no explicit revision indicator exists', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'A1',
          form: 'Accounts',
          filed: '2022-10-27',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 400,
          profit: 30,
        },
        {
          id: 'A2',
          form: 'Accounts',
          filed: '2022-11-20',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 410,
          profit: 31,
        },
      ]),
      'synthetic.json',
    );

    expect(result.financialSummary.summary).toHaveLength(0);
    expect(result.qualityReport.statistics.ambiguousRevisionGroups).toBe(1);
    expect(
      result.qualityReport.issues.warnings.some((i) => i.category === 'ambiguous_revision'),
    ).toBe(true);
  });

  it('marks revision group ambiguous when revised filing has a missing date', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'R1',
          form: 'Accounts',
          filed: '2022-10-27',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 402.9,
          profit: 31.5,
        },
        {
          id: 'R2',
          form: 'Accounts',
          filed: null,
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 412.9,
          profit: 29.8,
          note: 'Revised',
        },
      ]),
      'synthetic.json',
    );

    expect(result.normalizedFilings.filings).toHaveLength(2);
    expect(result.financialSummary.summary).toHaveLength(0);
    expect(result.qualityReport.revisions.groups).toHaveLength(1);
    expect(result.qualityReport.revisions.groups[0].isAmbiguous).toBe(true);
    expect(result.qualityReport.revisions.groups[0].primaryFilingId).toBeNull();
    expect(result.qualityReport.revisions.groups[0].reason).toMatch(/date verification/i);
  });

  it('marks revision group ambiguous when original filing has a missing date', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'R1',
          form: 'Accounts',
          filed: null,
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 402.9,
          profit: 31.5,
        },
        {
          id: 'R2',
          form: 'Accounts',
          filed: '2022-12-15',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 412.9,
          profit: 29.8,
          note: 'Revised',
        },
      ]),
      'synthetic.json',
    );

    expect(result.normalizedFilings.filings).toHaveLength(2);
    expect(result.financialSummary.summary).toHaveLength(0);
    expect(result.qualityReport.revisions.groups).toHaveLength(1);
    expect(result.qualityReport.revisions.groups[0].isAmbiguous).toBe(true);
    expect(result.qualityReport.revisions.groups[0].primaryFilingId).toBeNull();
    expect(result.qualityReport.revisions.groups[0].reason).toMatch(/date verification/i);
  });

  it('marks revision group ambiguous when a filing in revision comparison has an invalid date', () => {
    const invalidRevised = processFilingsDataset(
      makeDataset([
        {
          id: 'R1',
          form: 'Accounts',
          filed: '2022-10-27',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 402.9,
          profit: 31.5,
        },
        {
          id: 'R2',
          form: 'Accounts',
          filed: '2022-02-30',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 412.9,
          profit: 29.8,
          note: 'Revised',
        },
      ]),
      'synthetic.json',
    );

    expect(invalidRevised.normalizedFilings.filings).toHaveLength(2);
    expect(invalidRevised.financialSummary.summary).toHaveLength(0);
    expect(invalidRevised.qualityReport.revisions.groups[0].isAmbiguous).toBe(true);
    expect(invalidRevised.qualityReport.revisions.groups[0].primaryFilingId).toBeNull();
    expect(invalidRevised.qualityReport.revisions.groups[0].reason).toMatch(
      /invalid.*date|date verification/i,
    );

    const invalidOriginal = processFilingsDataset(
      makeDataset([
        {
          id: 'R1',
          form: 'Accounts',
          filed: '31/04/2022',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 402.9,
          profit: 31.5,
        },
        {
          id: 'R2',
          form: 'Accounts',
          filed: '2022-12-15',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 412.9,
          profit: 29.8,
          note: 'Revised',
        },
      ]),
      'synthetic.json',
    );

    expect(invalidOriginal.normalizedFilings.filings).toHaveLength(2);
    expect(invalidOriginal.financialSummary.summary).toHaveLength(0);
    expect(invalidOriginal.qualityReport.revisions.groups[0].isAmbiguous).toBe(true);
    expect(invalidOriginal.qualityReport.revisions.groups[0].primaryFilingId).toBeNull();
    expect(invalidOriginal.qualityReport.revisions.groups[0].reason).toMatch(
      /date verification/i,
    );
  });

  it('flags missing reporting year without fabricating zero revenue or profit', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'Y1',
          form: 'Accounts',
          filed: '2020-10-20',
          financial_year: '2019-20',
          unit: 'lakhs',
          revenue: 100,
          profit: 10,
        },
        {
          id: 'Y3',
          form: 'Accounts',
          filed: '2022-10-20',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 200,
          profit: 20,
        },
      ]),
      'synthetic.json',
    );

    expect(result.financialSummary.coverage.missingYears).toEqual(['2020-21']);
    expect(result.financialSummary.summary.map((s) => s.financialYear)).toEqual([
      '2019-20',
      '2021-22',
    ]);
    expect(
      result.qualityReport.issues.warnings.some(
        (i) => i.category === 'missing_financial_year' && i.financialYear === '2020-21',
      ),
    ).toBe(true);
  });

  it('detects missing revenue, missing profit, and invalid financial units', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'M1',
          form: 'Accounts',
          filed: '2023-10-20',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: null,
          profit: null,
        },
        {
          id: 'U1',
          form: 'Accounts',
          filed: '2024-10-20',
          financial_year: '2023-24',
          unit: 'dollars',
          revenue: 500,
          profit: 50,
        },
      ]),
      'synthetic.json',
    );

    expect(result.qualityReport.missingFinancialValues).toHaveLength(1);
    expect(result.qualityReport.missingFinancialValues[0].missingFields).toEqual([
      'revenue',
      'profit',
    ]);
    expect(result.qualityReport.unitInconsistencies).toHaveLength(1);
    expect(result.qualityReport.unitInconsistencies[0].filingId).toBe('U1');
    expect(result.qualityReport.statistics.validationErrorsCount).toBeGreaterThanOrEqual(3);
  });

  it('detects loan repayment preceding loan registration without altering dates', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'L1',
          form: 'Loan registered',
          filed: '2020-01-20',
          financial_year: null,
          lender: 'Example Bank',
          amount_inr: 5000000,
        },
        {
          id: 'L2',
          form: 'Loan repaid',
          filed: '2019-06-30',
          financial_year: null,
          lender: 'Example Bank',
          amount_inr: 5000000,
        },
      ]),
      'synthetic.json',
    );

    expect(result.qualityReport.chronologyAnomalies).toHaveLength(1);
    expect(result.qualityReport.chronologyAnomalies[0].affectedFilingIds).toEqual([
      'L1',
      'L2',
    ]);

    const reg = result.normalizedFilings.filings.find((f) => f.originalFilingId === 'L1');
    const rep = result.normalizedFilings.filings.find((f) => f.originalFilingId === 'L2');
    expect(reg?.normalizedFiledDate).toBe('2020-01-20');
    expect(rep?.normalizedFiledDate).toBe('2019-06-30');
  });

  it('flags suspected unit mislabeling without altering declared values', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'A1',
          form: 'Accounts',
          filed: '2023-10-29',
          financial_year: '2022-23',
          unit: 'crores',
          revenue: 6.38,
          profit: 0.54,
        },
        {
          id: 'A2',
          form: 'Accounts',
          filed: '2024-10-30',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: 8.91,
          profit: 0.77,
        },
        {
          id: 'A3',
          form: 'Accounts',
          filed: '2025-10-30',
          financial_year: '2024-25',
          unit: 'lakhs',
          revenue: 1124.6,
          profit: 102.3,
        },
      ]),
      'synthetic.json',
    );

    const anomaly = result.qualityReport.issues.warnings.find(
      (i) => i.category === 'unit_anomaly',
    );
    expect(anomaly).toBeDefined();
    expect(anomaly?.affectedFilingIds).toEqual(['A2']);
    // Must retain the declared value (8.91), never silently multiply by 100
    const fy2324 = result.financialSummary.summary.find(
      (s) => s.financialYear === '2023-24',
    );
    expect(fy2324?.revenueLakhs).toBe(8.91);
    expect(fy2324?.profitLakhs).toBe(0.77);
  });

  it('treats negative profit as valid loss rather than a validation error', () => {
    const result = processFilingsDataset(
      makeDataset([
        {
          id: 'LOSS1',
          form: 'Accounts',
          filed: '2021-01-12',
          financial_year: '2019-20',
          unit: 'lakhs',
          revenue: 198.3,
          profit: -22.6,
        },
      ]),
      'synthetic.json',
    );

    expect(result.qualityReport.statistics.validationErrorsCount).toBe(0);
    expect(result.financialSummary.summary[0].profitLakhs).toBe(-22.6);
    expect(result.financialSummary.summary[0].isLossYear).toBe(true);
    expect(result.normalizedFilings.filings[0].validationStatus).toBe('valid');
  });
});
