import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateCompanyIntelligenceReport } from '../src/services/companyIntelligence/companyIntelligenceService.ts';
import type { NormalizedFilingsOutput } from '../src/types/filing.types.ts';
import type { FinancialSummaryOutput } from '../src/types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../src/types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../src/types/financialRisk.types.ts';
import type { DataQualityReport } from '../src/types/quality.types.ts';

const ROOT_DIR = process.cwd();
const NORMALIZED_PATH = path.resolve(ROOT_DIR, 'src/data/processed/normalized-filings.json');
const SUMMARY_PATH = path.resolve(ROOT_DIR, 'src/data/processed/financial-summary.json');
const QUALITY_REPORT_PATH = path.resolve(ROOT_DIR, 'reports/data-quality-report.json');
const INTELLIGENCE_PATH = path.resolve(
  ROOT_DIR,
  'src/data/processed/financial-intelligence.json',
);
const RISK_PATH = path.resolve(ROOT_DIR, 'src/data/processed/financial-risk-assessment.json');
const OUTPUT_DIR = path.resolve(ROOT_DIR, 'src/data/processed');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'company-intelligence-report.json');

async function main(): Promise<void> {
  const [normRaw, summaryRaw, qualityRaw, intelRaw, riskRaw] = await Promise.all([
    readFile(NORMALIZED_PATH, 'utf-8'),
    readFile(SUMMARY_PATH, 'utf-8'),
    readFile(QUALITY_REPORT_PATH, 'utf-8'),
    readFile(INTELLIGENCE_PATH, 'utf-8'),
    readFile(RISK_PATH, 'utf-8'),
  ]);

  const report = generateCompanyIntelligenceReport({
    normalizedFilings: JSON.parse(normRaw) as NormalizedFilingsOutput,
    financialSummary: JSON.parse(summaryRaw) as FinancialSummaryOutput,
    qualityReport: JSON.parse(qualityRaw) as DataQualityReport,
    financialIntelligence: JSON.parse(intelRaw) as FinancialIntelligenceOutput,
    riskAssessment: JSON.parse(riskRaw) as FinancialRiskAssessmentOutput,
  });

  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');

  console.log('CorpFile M4 company intelligence report complete.');
  console.log(`Company: ${report.company.name}`);
  console.log(`Report version: ${report.reportMetadata.reportVersion}`);
  console.log(`Health (M3): ${report.executiveSummary.overallFinancialHealthFromM3} | Risk (M3): ${report.executiveSummary.overallRiskClassificationFromM3} (${report.executiveSummary.compositeScoreFromM3?.toFixed(2) ?? 'N/A'})`);
  console.log(`Observations: ${report.performanceNarrative.allObservations.length} | Evidence refs: ${report.evidenceReferences.length} | Report sections: ${report.reportSections.length}`);
  console.log('Output written:');
  console.log('  - src/data/processed/company-intelligence-report.json');
}

main().catch((error: unknown) => {
  console.error('CorpFile M4 report generation failed:', error);
  process.exitCode = 1;
});
