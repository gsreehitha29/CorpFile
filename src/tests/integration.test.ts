import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadFilingsDataset } from '../services/dataLoader.ts';
import { processFilingsDataset } from '../services/normalizationService.ts';

const SOURCE_PATH = path.resolve(process.cwd(), 'public/data/filings.json');

describe('integration: actual public/data/filings.json dataset', () => {
  it('loads and processes all 19 raw filings deterministically with verified checkpoints', async () => {
    const { dataset } = await loadFilingsDataset(SOURCE_PATH);
    expect(dataset.company).toBe('Tarangini Packaging Private Limited');
    expect(dataset.filings).toHaveLength(19);

    const run1 = processFilingsDataset(dataset, 'public/data/filings.json');
    const run2 = processFilingsDataset(dataset, 'public/data/filings.json');
    expect(run1).toEqual(run2);

    const { normalizedFilings, financialSummary, qualityReport } = run1;

    // Raw & canonical counts
    expect(normalizedFilings.metadata.totalRawRecords).toBe(19);
    expect(normalizedFilings.metadata.uniqueFilingIds).toBe(18);
    expect(normalizedFilings.metadata.canonicalRecordCount).toBe(18);
    expect(normalizedFilings.metadata.archivedExactDuplicateCount).toBe(1);
    expect(normalizedFilings.filings).toHaveLength(18);
    expect(normalizedFilings.archivedExactDuplicates).toHaveLength(1);

    // Every non-financial record stays cleanly separated without financial fields
    const nonFinancials = normalizedFilings.filings.filter(
      (f) => f.recordType === 'non_financial',
    );
    expect(nonFinancials).toHaveLength(9);
    for (const nf of nonFinancials) {
      expect('normalizedFinancials' in nf).toBe(false);
    }

    // Duplicate checkpoint: S1081 exact duplicate with different date formats
    expect(qualityReport.duplicates.exactDuplicates).toHaveLength(1);
    expect(qualityReport.duplicates.conflictingDuplicateIds).toHaveLength(0);
    expect(qualityReport.duplicates.exactDuplicates[0].filingId).toBe('S1081');
    const s1081Archived = normalizedFilings.archivedExactDuplicates[0];
    expect(s1081Archived.originalFilingId).toBe('S1081');
    expect(s1081Archived.originalFiledDate).toBe('29/10/2019');
    expect(s1081Archived.normalizedFiledDate).toBe('2019-10-29');

    // Revised filing checkpoint: S1166 (original) vs S1171 (revised) for FY 2021-22
    expect(qualityReport.revisions.groups).toHaveLength(1);
    expect(qualityReport.revisions.groups[0].financialYear).toBe('2021-22');
    expect(qualityReport.revisions.groups[0].primaryFilingId).toBe('S1171');
    expect(qualityReport.revisions.groups[0].supersededFilingIds).toEqual(['S1166']);
    expect(qualityReport.revisions.groups[0].isAmbiguous).toBe(false);

    // Missing FY checkpoint: 2020-21
    expect(financialSummary.coverage.missingYears).toEqual(['2020-21']);
    expect(financialSummary.coverage.presentYears).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);

    // Financial summary normalization checkpoints (INR lakhs)
    const byFy = new Map(financialSummary.summary.map((s) => [s.financialYear, s]));
    expect(byFy.size).toBe(8);

    // 2016-17 rupees -> lakhs (loss year)
    expect(byFy.get('2016-17')).toMatchObject({
      sourceFilingId: 'S1014',
      revenueLakhs: 18.4,
      profitLakhs: -3.1,
      originalFinancialUnit: 'rupees',
      isLossYear: true,
    });

    // 2017-18 lakhs
    expect(byFy.get('2017-18')).toMatchObject({
      sourceFilingId: 'S1042',
      revenueLakhs: 96.4,
      profitLakhs: 4.1,
      originalFinancialUnit: 'lakhs',
    });

    // 2018-19 deduplicated S1081
    expect(byFy.get('2018-19')).toMatchObject({
      sourceFilingId: 'S1081',
      revenueLakhs: 214.7,
      profitLakhs: 18.2,
    });

    // 2019-20 loss year
    expect(byFy.get('2019-20')).toMatchObject({
      sourceFilingId: 'S1129',
      revenueLakhs: 198.3,
      profitLakhs: -22.6,
      isLossYear: true,
    });

    // 2021-22 revised S1171 selected
    expect(byFy.get('2021-22')).toMatchObject({
      sourceFilingId: 'S1171',
      revenueLakhs: 412.9,
      profitLakhs: 29.8,
      revisionStatus: 'revised_primary',
      supersededFilingIds: ['S1166'],
    });

    // 2022-23 crores -> lakhs
    expect(byFy.get('2022-23')).toMatchObject({
      sourceFilingId: 'S1204',
      revenueLakhs: 638,
      profitLakhs: 54,
      originalFinancialUnit: 'crores',
    });

    // 2023-24 S1239 retains stated unit (lakhs) and is flagged as unit anomaly
    expect(byFy.get('2023-24')).toMatchObject({
      sourceFilingId: 'S1239',
      revenueLakhs: 8.91,
      profitLakhs: 0.77,
      originalFinancialUnit: 'lakhs',
      validationStatus: 'valid_with_warnings',
    });
    expect(
      qualityReport.issues.warnings.some(
        (i) => i.category === 'unit_anomaly' && i.affectedFilingIds.includes('S1239'),
      ),
    ).toBe(true);

    // 2024-25 lakhs
    expect(byFy.get('2024-25')).toMatchObject({
      sourceFilingId: 'S1266',
      revenueLakhs: 1124.6,
      profitLakhs: 102.3,
      originalFinancialUnit: 'lakhs',
    });

    // Chronology anomaly checkpoint: S1102 (2020-01-20) vs S1190 (2019-06-30)
    expect(qualityReport.chronologyAnomalies).toHaveLength(1);
    expect(qualityReport.chronologyAnomalies[0].affectedFilingIds).toEqual([
      'S1102',
      'S1190',
    ]);

    const s1102 = normalizedFilings.filings.find((f) => f.originalFilingId === 'S1102');
    const s1190 = normalizedFilings.filings.find((f) => f.originalFilingId === 'S1190');
    expect(s1102?.normalizedFiledDate).toBe('2020-01-20');
    expect(s1190?.normalizedFiledDate).toBe('2019-06-30');

    // No critical validation errors (invalid dates, negative profit is NOT an error)
    expect(qualityReport.statistics.invalidDatesCount).toBe(0);
    expect(qualityReport.statistics.validationErrorsCount).toBe(0);
    expect(qualityReport.processingSummary.allOriginalRecordsPreserved).toBe(true);
    expect(qualityReport.processingSummary.noValuesFabricated).toBe(true);
    expect(qualityReport.processingSummary.noDatesSilentlyModified).toBe(true);
  });
});
