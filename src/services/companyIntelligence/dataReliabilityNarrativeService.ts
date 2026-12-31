import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../../types/financialRisk.types.ts';
import type { DataQualityReport } from '../../types/quality.types.ts';
import type { DataReliabilityNarrative } from './companyIntelligence.types.ts';

/**
 * Assemble the dedicated data reliability & reporting limitations narrative.
 * Preserves all existing M1 issue IDs without inventing new IDs or modifying source values.
 */
export function buildDataReliabilityNarrative(
  qualityReport: DataQualityReport,
  financialIntelligence: FinancialIntelligenceOutput,
  riskAssessment: FinancialRiskAssessmentOutput,
): DataReliabilityNarrative {
  const missingFinancialYears = financialIntelligence.metadata.coverage.missingYears.map(
    (fy) => {
      const issue = qualityReport.issues.all.find(
        (i) => i.category === 'missing_financial_year' && i.financialYear === fy,
      );
      return {
        financialYear: fy,
        m1IssueId: issue?.issueId ?? null,
        explanation: `FY ${fy} has no Accounts filing in the dataset. It is never treated as zero revenue or profit, and consecutive YoY comparisons across this gap are marked unavailable.`,
      };
    },
  );

  const unresolvedUnitAnomalies = qualityReport.issueBreakdownByStatus.unresolved
    .filter((i) => i.category === 'unit_anomaly' || i.category === 'missing_unit')
    .map((issue) => {
      const orig =
        issue.originalValue && typeof issue.originalValue === 'object'
          ? (issue.originalValue as Record<string, unknown>)
          : {};
      return {
        filingId: issue.affectedFilingIds[0] ?? 'unknown',
        financialYear: issue.financialYear,
        m1IssueId: issue.issueId,
        declaredUnit: typeof orig.unit === 'string' ? orig.unit : null,
        declaredRevenue:
          typeof orig.revenue === 'number' || typeof orig.revenue === 'string'
            ? orig.revenue
            : null,
        declaredProfit:
          typeof orig.profit === 'number' || typeof orig.profit === 'string'
            ? orig.profit
            : null,
        explanation: `${issue.description} Declared values were retained without silent unit conversion and remain flagged pending source verification.`,
      };
    });

  const revisedAndSupersededFilings = qualityReport.revisions.groups
    .filter((g) => !g.isAmbiguous)
    .map((group) => {
      const issue = qualityReport.issues.all.find(
        (i) => i.category === 'revised_filing' && i.financialYear === group.financialYear,
      );
      return {
        financialYear: group.financialYear,
        primaryFilingId: group.primaryFilingId,
        supersededFilingIds: [...group.supersededFilingIds],
        m1IssueId: issue?.issueId ?? null,
        explanation: `FY ${group.financialYear} uses revised primary filing ${group.primaryFilingId}. Superseded filing(s) (${group.supersededFilingIds.join(', ')}) are preserved for auditability and are never double-counted.`,
      };
    });

  const ambiguousFilingGroups = qualityReport.revisions.groups
    .filter((g) => g.isAmbiguous)
    .map((group) => {
      const issue = qualityReport.issues.all.find(
        (i) => i.category === 'ambiguous_revision' && i.financialYear === group.financialYear,
      );
      return {
        financialYear: group.financialYear,
        filingIds: [...group.filingIds],
        m1IssueId: issue?.issueId ?? null,
        explanation: group.reason,
      };
    });

  const exactDuplicatesResolved = qualityReport.duplicates.exactDuplicates.map((dup) => {
    const issue = qualityReport.issues.all.find(
      (i) => i.category === 'duplicate_exact' && i.affectedFilingIds.includes(dup.filingId),
    );
    return {
      filingId: dup.filingId,
      canonicalRawIndex: dup.canonicalRawRecordIndex,
      archivedRawIndices: [...dup.duplicateRawRecordIndices],
      m1IssueId: issue?.issueId ?? null,
      explanation: dup.reason,
    };
  });

  const chronologyAnomalies = qualityReport.chronologyAnomalies.map((ca) => ({
    m1IssueId: ca.issueId,
    affectedFilingIds: [...ca.affectedFilingIds],
    explanation: `${ca.description} Filing dates may not represent actual transaction dates; this anomaly is documented as a data-quality inconsistency and must not be interpreted as proof of fraud or misconduct.`,
  }));

  const coveredCategories = new Set([
    'missing_financial_year',
    'unit_anomaly',
    'missing_unit',
    'revised_filing',
    'ambiguous_revision',
    'duplicate_exact',
    'chronology_anomaly',
  ]);

  const otherQualityObservations = qualityReport.issues.all
    .filter((i) => !coveredCategories.has(i.category))
    .map((i) => ({
      m1IssueId: i.issueId,
      category: i.category,
      severity: i.severity,
      explanation: i.description,
    }));

  const affectedComparisons: DataReliabilityNarrative['affectedComparisons'] = [];
  for (const rg of financialIntelligence.revenueGrowth) {
    if (
      rg.calculationStatus === 'not_available' ||
      rg.calculationStatus === 'affected_by_data_quality_issue'
    ) {
      affectedComparisons.push({
        financialYear: rg.financialYear,
        comparisonType: 'revenueGrowth',
        status: rg.calculationStatus,
        m1IssueIds: [...rg.relatedIssueIds],
        reason: rg.skipReason ?? rg.reliabilityWarning ?? 'Affected by data limitation.',
      });
    }
  }
  for (const pg of financialIntelligence.profitGrowth) {
    if (
      pg.calculationStatus === 'not_available' ||
      pg.calculationStatus === 'affected_by_data_quality_issue'
    ) {
      affectedComparisons.push({
        financialYear: pg.financialYear,
        comparisonType: 'profitGrowth',
        status: pg.calculationStatus,
        m1IssueIds: [...pg.relatedIssueIds],
        reason: pg.skipReason ?? pg.reliabilityWarning ?? 'Affected by data limitation.',
      });
    }
  }
  for (const pm of financialIntelligence.profitMargins) {
    if (
      pm.calculationStatus === 'not_available' ||
      pm.calculationStatus === 'affected_by_data_quality_issue'
    ) {
      affectedComparisons.push({
        financialYear: pm.financialYear,
        comparisonType: 'profitMargins',
        status: pm.calculationStatus,
        m1IssueIds: [...pm.relatedIssueIds],
        reason: pm.skipReason ?? pm.reliabilityWarning ?? 'Affected by data limitation.',
      });
    }
  }

  return {
    overallReliabilityClassification: riskAssessment.riskAssessments.data_reliability.riskLevel,
    summary: riskAssessment.riskAssessments.data_reliability.summary,
    missingFinancialYears,
    unresolvedUnitAnomalies,
    revisedAndSupersededFilings,
    exactDuplicatesResolved,
    ambiguousFilingGroups,
    chronologyAnomalies,
    otherQualityObservations,
    affectedComparisons,
  };
}
