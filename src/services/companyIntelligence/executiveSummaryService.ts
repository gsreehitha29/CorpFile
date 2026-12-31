import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../../types/financialRisk.types.ts';
import type {
  DataReliabilityNarrative,
  ExecutiveSummary,
} from './companyIntelligence.types.ts';
import type { EvidenceRegistry } from './evidenceTraceabilityService.ts';

/**
 * Assemble a concise executive summary strictly reusing M3 health/risk classifications
 * and composite score. Introduces zero new classifications or unsupported conclusions.
 */
export function buildExecutiveSummary(
  financialIntelligence: FinancialIntelligenceOutput,
  riskAssessment: FinancialRiskAssessmentOutput,
  dataReliability: DataReliabilityNarrative,
  registry: EvidenceRegistry,
): ExecutiveSummary {
  const { coverage } = financialIntelligence.metadata;
  const reportingPeriodCovered =
    coverage.expectedYears.length > 0
      ? `FY ${coverage.expectedYears[0]} to FY ${coverage.expectedYears[coverage.expectedYears.length - 1]}`
      : 'Unavailable';

  const majorPositiveObservations = riskAssessment.financialStrengths.map(
    (s) => `${s.title}: ${s.description}`,
  );
  const majorNegativeObservations = riskAssessment.financialWeaknesses.map(
    (w) => `${w.title}: ${w.description}`,
  );

  const importantDataReliabilityWarnings: string[] = [];
  for (const m of dataReliability.missingFinancialYears) {
    importantDataReliabilityWarnings.push(
      `Missing Accounts filing for FY ${m.financialYear}${m.m1IssueId ? ` (${m.m1IssueId})` : ''}; never interpreted as zero.`,
    );
  }
  for (const u of dataReliability.unresolvedUnitAnomalies) {
    importantDataReliabilityWarnings.push(
      `Unresolved unit anomaly ${u.m1IssueId} on ${u.filingId} (FY ${u.financialYear ?? 'unknown'}): declared values (${u.declaredRevenue} revenue, ${u.declaredProfit} profit in ${u.declaredUnit ?? 'unknown unit'}) preserved without conversion.`,
    );
  }
  for (const c of dataReliability.chronologyAnomalies) {
    importantDataReliabilityWarnings.push(
      `Chronology anomaly ${c.m1IssueId} (${c.affectedFilingIds.join(', ')}): unusual loan filing-date ordering; does not prove fraud or misconduct.`,
    );
  }

  const keyEvidenceIds = [
    ...new Set(
      registry.references
        .filter((r) => r.isPrimaryRecord && (r.metricOrFieldName === 'revenue' || r.metricOrFieldName === 'profit'))
        .map((r) => r.evidenceId),
    ),
  ];

  const health = riskAssessment.companyFinancialHealth.financialHealthClassification;
  const risk = riskAssessment.overallRiskAssessment.overallRiskClassification;
  const score = riskAssessment.overallRiskAssessment.compositeScore;

  const summaryText = `${riskAssessment.metadata.company} covers ${reportingPeriodCovered} (${coverage.presentYears.length}/${coverage.expectedYears.length} expected Accounts years available; missing: ${coverage.missingYears.join(', ') || 'none'}). Under the approved M3 assessment, overall financial health is classified as "${health}" and overall risk is "${risk}"${score !== null ? ` (composite score: ${score.toFixed(2)}/100)` : ''}. Findings reflect historical normalized filings only and carry explicit data-reliability caveats where unresolved M1 issues apply.`;

  return {
    companyName: riskAssessment.metadata.company,
    reportingPeriodCovered,
    expectedYearsCount: coverage.expectedYears.length,
    availableYearsCount: coverage.presentYears.length,
    missingYears: [...coverage.missingYears],
    overallFinancialHealthFromM3: health,
    overallRiskClassificationFromM3: risk,
    compositeScoreFromM3: score,
    majorPositiveObservations,
    majorNegativeObservations,
    importantDataReliabilityWarnings,
    keyEvidenceIds,
    summaryText,
  };
}
