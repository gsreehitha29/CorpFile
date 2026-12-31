import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadFilingsDataset } from '../src/services/dataLoader.ts';
import { processFilingsDataset } from '../src/services/normalizationService.ts';

const ROOT_DIR = process.cwd();
const SOURCE_PATH = path.resolve(ROOT_DIR, 'public/data/filings.json');
const PROCESSED_DIR = path.resolve(ROOT_DIR, 'src/data/processed');
const REPORTS_DIR = path.resolve(ROOT_DIR, 'reports');

const NORMALIZED_OUTPUT_PATH = path.join(PROCESSED_DIR, 'normalized-filings.json');
const FINANCIAL_SUMMARY_PATH = path.join(PROCESSED_DIR, 'financial-summary.json');
const QUALITY_REPORT_PATH = path.join(REPORTS_DIR, 'data-quality-report.json');

async function main(): Promise<void> {
  const { dataset } = await loadFilingsDataset(SOURCE_PATH);
  const relativeSource = 'public/data/filings.json';
  const result = processFilingsDataset(dataset, relativeSource);

  await mkdir(PROCESSED_DIR, { recursive: true });
  await mkdir(REPORTS_DIR, { recursive: true });

  await Promise.all([
    writeFile(
      NORMALIZED_OUTPUT_PATH,
      `${JSON.stringify(result.normalizedFilings, null, 2)}\n`,
      'utf-8',
    ),
    writeFile(
      FINANCIAL_SUMMARY_PATH,
      `${JSON.stringify(result.financialSummary, null, 2)}\n`,
      'utf-8',
    ),
    writeFile(
      QUALITY_REPORT_PATH,
      `${JSON.stringify(result.qualityReport, null, 2)}\n`,
      'utf-8',
    ),
  ]);

  const stats = result.qualityReport.statistics;
  console.log('CorpFile M1 data processing complete.');
  console.log(`Company: ${dataset.company}`);
  console.log(`Raw records: ${stats.totalRawRecords} | Unique IDs: ${stats.uniqueFilingIds}`);
  console.log(`Canonical records: ${result.normalizedFilings.metadata.canonicalRecordCount}`);
  console.log(`Archived exact duplicates: ${result.normalizedFilings.metadata.archivedExactDuplicateCount}`);
  console.log(`Primary Accounts FYs: ${stats.selectedPrimaryAccountsCount} | Missing FYs: ${result.financialSummary.coverage.missingYears.join(', ') || 'None'}`);
  console.log(
    `Issues -> Critical: ${stats.validationErrorsCount}, Warnings: ${stats.warningsCount}, Informational: ${stats.informationalCount}`,
  );
  console.log(`Outputs written:`);
  console.log(`  - src/data/processed/normalized-filings.json`);
  console.log(`  - src/data/processed/financial-summary.json`);
  console.log(`  - reports/data-quality-report.json`);
}

main().catch((error: unknown) => {
  console.error('CorpFile processing failed:', error);
  process.exitCode = 1;
});
