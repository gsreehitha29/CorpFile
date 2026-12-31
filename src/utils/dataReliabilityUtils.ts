import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type {
  CategoryRiskAssessment,
  DataReliabilityLevel,
  RiskLevel,
} from '../types/financialRisk.types.ts';
import type { DataQualityReport } from '../types/quality.types.ts';

/**
 * Evaluate overall financial data reliability strictly using M1 `data-quality-report.json`
 * as the authoritative issue source. Never invents new data-quality issue IDs.
 */
export function assessDataReliabilityRisk(
  qualityReport: DataQualityReport,
  intelligence: FinancialIntelligenceOutput,
): CategoryRiskAssessment<DataReliabilityLevel> {
  const expectedYears = intelligence.metadata.coverage.expectedYears;
  const presentYears = intelligence.metadata.coverage.presentYears;
  const missingYears = intelligence.metadata.coverage.missingYears;

  if (expectedYears.length === 0 || presentYears.length === 0) {
    return {
      category: 'data_reliability',
      riskLevel: 'insufficient_data',
      summary: 'No reporting coverage metadata or financial filings are available to evaluate data reliability.',
      supportingEvidence: [],
      relatedFinancialYears: [],
      sourceFilingIds: [],
      anomalyReferences: [],
      m1IssueReferences: [],
      limitations: ['No source reporting years present.'],
    };
  }

  const unresolvedIssues = qualityReport.issueBreakdownByStatus.unresolved;
  const resolvedIssues = qualityReport.issueBreakdownByStatus.resolved;
  const criticalCount = qualityReport.statistics.validationErrorsCount;
  const unresolvedUnitAnomalies = unresolvedIssues.filter(
    (i) => i.category === 'unit_anomaly' || i.category === 'missing_unit',
  );
  const chronologyIssues = unresolvedIssues.filter(
    (i) => i.category === 'chronology_anomaly',
  );
  const affectedComparisons = intelligence.revenueGrowth.filter(
    (g) => g.calculationStatus === 'affected_by_data_quality_issue',
  );

  let riskLevel: DataReliabilityLevel;
  if (
    criticalCount > 0 ||
    unresolvedUnitAnomalies.length >= 2 ||
    missingYears.length / expectedYears.length >= 0.35
  ) {
    riskLevel = 'low_reliability';
  } else if (
    unresolvedUnitAnomalies.length >= 1 ||
    missingYears.length >= 1 ||
    chronologyIssues.length >= 1 ||
    qualityReport.statistics.ambiguousRevisionGroups > 0
  ) {
    riskLevel = 'moderate_reliability';
  } else {
    riskLevel = 'high_reliability';
  }

  const supportingEvidence: string[] = [
    `Reporting coverage: ${presentYears.length}/${expectedYears.length} expected financial years present (missing: ${missingYears.join(', ') || 'None'}).`,
    `M1 issue counts: Critical=${criticalCount}, Warnings=${qualityReport.statistics.warningsCount}, Informational=${qualityReport.statistics.informationalCount} (Resolved=${resolvedIssues.length}, Unresolved=${unresolvedIssues.length}).`,
  ];

  if (qualityReport.duplicates.exactDuplicates.length > 0) {
    supportingEvidence.push(
      `Resolved exact duplicate group(s): ${qualityReport.duplicates.exactDuplicates.map((d) => d.filingId).join(', ')}.`,
    );
  }
  if (qualityReport.revisions.groups.length > 0) {
    supportingEvidence.push(
      `Revision group(s): ${qualityReport.revisions.groups.map((r) => `FY ${r.financialYear} (primary: ${r.primaryFilingId ?? 'ambiguous'}, superseded: ${r.supersededFilingIds.join(', ') || 'none'})`).join('; ')}.`,
    );
  }
  if (affectedComparisons.length > 0) {
    supportingEvidence.push(
      `YoY comparisons impacted by unresolved M1 warnings: ${affectedComparisons.map((c) => `${c.financialYear} (${c.relatedIssueIds.join(', ')})`).join(', ')}.`,
    );
  }

  const m1IssueRefs = [
    ...new Set([
      ...unresolvedIssues.map((i) => i.issueId),
      ...resolvedIssues.map((i) => i.issueId),
    ]),
  ];

  const sourceFilingIds = [
    ...new Set(
      [...unresolvedIssues, ...resolvedIssues].flatMap((i) => i.affectedFilingIds),
    ),
  ];

  const limitations: string[] = unresolvedIssues.map(
    (i) => `${i.issueId} (${i.category}): ${i.description}`,
  );

  const summary =
    riskLevel === 'high_reliability'
      ? `High data reliability: all ${expectedYears.length} expected financial years are present with no unresolved anomalies or validation errors.`
      : riskLevel === 'moderate_reliability'
        ? `Moderate data reliability: core records are usable and free of critical errors, but ${unresolvedIssues.length} unresolved M1 issue(s) (missing FY ${missingYears.join(', ') || 'none'}, unit anomalies: ${unresolvedUnitAnomalies.map((i) => i.issueId).join(', ') || 'none'}, chronology anomalies: ${chronologyIssues.map((i) => i.issueId).join(', ') || 'none'}) constrain certain period comparisons.`
        : `Low data reliability: critical validation errors (${criticalCount}), multiple unresolved anomalies, or major coverage gaps prevent reliable multi-year assessment.`;

  return {
    category: 'data_reliability',
    riskLevel,
    summary,
    supportingEvidence,
    relatedFinancialYears: [
      ...new Set([
        ...missingYears,
        ...unresolvedIssues
          .map((i) => i.financialYear)
          .filter((fy): fy is string => fy !== null),
      ]),
    ].sort(),
    sourceFilingIds,
    anomalyReferences: intelligence.financialAnomalies
      .filter((a) => a.relatedM1IssueId !== null)
      .map((a) => a.anomalyId),
    m1IssueReferences: m1IssueRefs,
    limitations,
  };
}

/**
 * Assess reporting and disclosure concerns strictly from filing evidence.
 * Explicitly distinguishes confirmed facts, observed data inconsistencies, and
 * potential reporting concerns. Never alleges fraud, concealment, or violations.
 */
export function assessReportingDisclosureRisk(
  qualityReport: DataQualityReport,
  intelligence: FinancialIntelligenceOutput,
): CategoryRiskAssessment<RiskLevel> {
  const allIssues = qualityReport.issues.all;
  if (intelligence.metadata.coverage.expectedYears.length === 0 && allIssues.length === 0) {
    return {
      category: 'reporting_disclosure',
      riskLevel: 'insufficient_data',
      summary: 'No filing or quality-report evidence is available to assess reporting and disclosure risk.',
      supportingEvidence: [],
      relatedFinancialYears: [],
      sourceFilingIds: [],
      anomalyReferences: [],
      m1IssueReferences: [],
      limitations: ['No filing metadata available.'],
      distinctions: [],
    };
  }

  const missingAccounts = allIssues.filter((i) => i.category === 'missing_financial_year');
  const missingAnnualReturns = allIssues.filter((i) => i.category === 'missing_annual_return');
  const unitAnomalies = allIssues.filter((i) => i.category === 'unit_anomaly');
  const chronologyAnomalies = allIssues.filter((i) => i.category === 'chronology_anomaly');
  const ambiguousRevisions = allIssues.filter((i) => i.category === 'ambiguous_revision');
  const revisionsResolved = allIssues.filter((i) => i.category === 'revised_filing');
  const duplicatesResolved = allIssues.filter((i) => i.category === 'duplicate_exact');

  const unresolvedCount =
    missingAccounts.length +
    unitAnomalies.length +
    chronologyAnomalies.length +
    ambiguousRevisions.length;

  let riskLevel: RiskLevel;
  if (ambiguousRevisions.length >= 2 || unresolvedCount >= 5) {
    riskLevel = 'high';
  } else if (unresolvedCount >= 2) {
    riskLevel = 'moderate';
  } else if (unresolvedCount === 1 || missingAnnualReturns.length > 0) {
    riskLevel = 'low';
  } else {
    riskLevel = 'low';
  }

  const distinctions: NonNullable<CategoryRiskAssessment<RiskLevel>['distinctions']> = [];

  for (const issue of missingAccounts) {
    distinctions.push({
      nature: 'potential_reporting_concern',
      statement: `Accounts filing for FY ${issue.financialYear} is absent from the available dataset (${issue.issueId}). Absence in this dataset does not confirm non-filing with a regulator.`,
      m1IssueIds: [issue.issueId],
      filingIds: [...issue.affectedFilingIds],
    });
  }
  for (const issue of unitAnomalies) {
    distinctions.push({
      nature: 'observed_data_inconsistency',
      statement: `Suspected unit mismatch on ${issue.affectedFilingIds.join(', ')} (${issue.issueId}, FY ${issue.financialYear}). Declared values remain unmodified pending source verification.`,
      m1IssueIds: [issue.issueId],
      filingIds: [...issue.affectedFilingIds],
    });
  }
  for (const issue of chronologyAnomalies) {
    distinctions.push({
      nature: 'observed_data_inconsistency',
      statement: `Unusual loan filing chronology (${issue.issueId}: ${issue.affectedFilingIds.join(', ')}). Filing dates may differ from actual transaction dates; this does not prove misconduct or fraud.`,
      m1IssueIds: [issue.issueId],
      filingIds: [...issue.affectedFilingIds],
    });
  }
  for (const issue of missingAnnualReturns) {
    distinctions.push({
      nature: 'potential_reporting_concern',
      statement: `${issue.description} (${issue.issueId}). Dataset completeness may vary from statutory archives.`,
      m1IssueIds: [issue.issueId],
      filingIds: [],
    });
  }
  for (const issue of revisionsResolved) {
    distinctions.push({
      nature: 'confirmed_fact',
      statement: `Revised Accounts filing resolved cleanly for FY ${issue.financialYear} (${issue.issueId}: ${issue.affectedFilingIds.join(', ')}) with original preserved.`,
      m1IssueIds: [issue.issueId],
      filingIds: [...issue.affectedFilingIds],
    });
  }
  for (const issue of duplicatesResolved) {
    distinctions.push({
      nature: 'confirmed_fact',
      statement: `Exact duplicate filing ID resolved cleanly (${issue.issueId}: ${issue.affectedFilingIds.join(', ')}) with original records archived.`,
      m1IssueIds: [issue.issueId],
      filingIds: [...issue.affectedFilingIds],
    });
  }

  const supportingEvidence = distinctions.map(
    (d) => `[${d.nature}] ${d.statement}`,
  );

  const m1Refs = [
    ...new Set(
      [
        ...missingAccounts,
        ...missingAnnualReturns,
        ...unitAnomalies,
        ...chronologyAnomalies,
        ...ambiguousRevisions,
        ...revisionsResolved,
        ...duplicatesResolved,
      ].map((i) => i.issueId),
    ),
  ];

  const sourceFilingIds = [
    ...new Set(
      [
        ...unitAnomalies,
        ...chronologyAnomalies,
        ...ambiguousRevisions,
        ...revisionsResolved,
        ...duplicatesResolved,
      ].flatMap((i) => i.affectedFilingIds),
    ),
  ];

  const summary =
    riskLevel === 'low'
      ? 'Low reporting/disclosure risk based on available filing records, with no major unresolved inconsistencies.'
      : `Moderate reporting/disclosure risk: ${unresolvedCount} unresolved dataset/filing concern(s) (${m1Refs.filter((id) => missingAccounts.concat(unitAnomalies, chronologyAnomalies, ambiguousRevisions).some((x) => x.issueId === id)).join(', ')}). These observations represent data inconsistencies or potential reporting gaps, not proof of intentional concealment, regulatory breach, or fraud.`;

  return {
    category: 'reporting_disclosure',
    riskLevel,
    summary,
    supportingEvidence,
    relatedFinancialYears: [
      ...new Set(
        [...missingAccounts, ...unitAnomalies, ...ambiguousRevisions, ...revisionsResolved]
          .map((i) => i.financialYear)
          .filter((fy): fy is string => fy !== null),
      ),
    ].sort(),
    sourceFilingIds,
    anomalyReferences: intelligence.financialAnomalies
      .filter((a) => a.relatedM1IssueId !== null)
      .map((a) => a.anomalyId),
    m1IssueReferences: m1Refs,
    limitations: [
      'Assessment reflects only the provided synthetic filings dataset. Filing dates may not match actual transaction or approval dates.',
      'No claims of fraud, concealment, or statutory non-compliance are made.',
    ],
    distinctions,
  };
}
