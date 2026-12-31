import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateFinancialRiskAssessment } from '../src/services/financialRiskService.ts';
import type { FinancialSummaryOutput } from '../src/types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../src/types/financialIntelligence.types.ts';
import type { DataQualityReport } from '../src/types/quality.types.ts';

const ROOT_DIR = process.cwd();
const SUMMARY_PATH = path.resolve(ROOT_DIR, 'src/data/processed/financial-summary.json');
const QUALITY_REPORT_PATH = path.resolve(ROOT_DIR, 'reports/data-quality-report.json');
const INTELLIGENCE_PATH = path.resolve(
  ROOT_DIR,
  'src/data/processed/financial-intelligence.json',
);
const OUTPUT_DIR = path.resolve(ROOT_DIR, 'src/data/processed');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'financial-risk-assessment.json');

async function main(): Promise<void> {
  const [summaryRaw, reportRaw, intelRaw] = await Promise.all([
    readFile(SUMMARY_PATH, 'utf-8'),
    readFile(QUALITY_REPORT_PATH, 'utf-8'),
    readFile(INTELLIGENCE_PATH, 'utf-8'),
  ]);

  const financialSummary = JSON.parse(summaryRaw) as FinancialSummaryOutput;
  const qualityReport = JSON.parse(reportRaw) as DataQualityReport;
  const financialIntelligence = JSON.parse(intelRaw) as FinancialIntelligenceOutput;

  const result = generateFinancialRiskAssessment({
    financialSummary,
    qualityReport,
    financialIntelligence,
  });

  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(result, null, 2)}\n`, 'utf-8');

  console.log('CorpFile M3 financial risk assessment complete.');
  console.log(`Company: ${result.metadata.company}`);
  console.log(`Methodology version: ${result.metadata.assessmentMethodologyVersion}`);
  console.log(`Overall risk: ${result.overallRiskAssessment.overallRiskClassification} (score: ${result.overallRiskAssessment.compositeScore?.toFixed(2) ?? 'N/A'})`);
  console.log(`Financial health: ${result.companyFinancialHealth.financialHealthClassification}`);
  console.log(`Categories -> profitability: ${result.riskAssessments.profitability.riskLevel}, revenue_stability: ${result.riskAssessments.revenue_stability.riskLevel}, deterioration: ${result.riskAssessments.performance_deterioration.riskLevel}, distress: ${result.riskAssessments.financial_distress.riskLevel}, data_reliability: ${result.riskAssessments.data_reliability.riskLevel}, reporting_disclosure: ${result.riskAssessments.reporting_disclosure.riskLevel}`);
  console.log(`Indicators: ${result.riskIndicators.length} | Deterioration/recovery events: ${result.deteriorationEvents.length} | Evidence refs: ${result.evidenceReferences.length}`);
  console.log('Output written:');
  console.log('  - src/data/processed/financial-risk-assessment.json');
}

main().catch((error: unknown) => {
  console.error('CorpFile M3 assessment failed:', error);
  process.exitCode = 1;
});
