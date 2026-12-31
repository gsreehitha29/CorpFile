import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateFinancialIntelligence } from '../src/services/financialIntelligenceService.ts';
import type { FinancialSummaryOutput } from '../src/types/financial.types.ts';
import type { DataQualityReport } from '../src/types/quality.types.ts';

const ROOT_DIR = process.cwd();
const SUMMARY_PATH = path.resolve(ROOT_DIR, 'src/data/processed/financial-summary.json');
const QUALITY_REPORT_PATH = path.resolve(ROOT_DIR, 'reports/data-quality-report.json');
const OUTPUT_DIR = path.resolve(ROOT_DIR, 'src/data/processed');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'financial-intelligence.json');

async function main(): Promise<void> {
  const [summaryRaw, reportRaw] = await Promise.all([
    readFile(SUMMARY_PATH, 'utf-8'),
    readFile(QUALITY_REPORT_PATH, 'utf-8'),
  ]);

  const financialSummary = JSON.parse(summaryRaw) as FinancialSummaryOutput;
  const qualityReport = JSON.parse(reportRaw) as DataQualityReport;

  const result = generateFinancialIntelligence(
    { financialSummary, qualityReport },
    {
      financialSummaryPath: 'src/data/processed/financial-summary.json',
      qualityReportPath: 'reports/data-quality-report.json',
    },
  );

  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`, 'utf-8');

  console.log('CorpFile M2 financial intelligence analysis complete.');
  console.log(`Company: ${result.metadata.company}`);
  console.log(`Analysis version: ${result.metadata.analysisVersion}`);
  console.log(`Primary years analyzed: ${result.metadata.coverage.presentYears.length} | Missing years: ${result.metadata.coverage.missingYears.join(', ') || 'None'}`);
  console.log(`Overall trend: ${result.financialTrends.overallClassification}`);
  console.log(`Loss/recovery events: ${result.lossRecoveryEvents.length}`);
  console.log(`Anomalies detected: ${result.financialAnomalies.length}`);
  console.log(`Data limitations: ${result.dataLimitations.length}`);
  console.log('Output written:');
  console.log('  - src/data/processed/financial-intelligence.json');
}

main().catch((error: unknown) => {
  console.error('CorpFile M2 analysis failed:', error);
  process.exitCode = 1;
});
