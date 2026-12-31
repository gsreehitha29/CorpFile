import type { FinancialSummaryRecord } from '../types/financial.types.ts';
import type {
  FinancialAnomaly,
  FinancialIntelligenceConfig,
  ProfitGrowthRecord,
  ProfitMarginRecord,
  RevenueGrowthRecord,
} from '../types/financialIntelligence.types.ts';
import type { QualityIssue } from '../types/quality.types.ts';
import {
  areConsecutiveFinancialYears,
  buildOrderedTimelineYears,
  DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
  getUnresolvedFinancialIssuesForRecord,
} from './financialMetrics.ts';

function createAnomalyFactory() {
  let counter = 1;
  return (anomaly: Omit<FinancialAnomaly, 'anomalyId'>): FinancialAnomaly => {
    const anomalyId = `AN-${String(counter).padStart(3, '0')}`;
    counter += 1;
    return { anomalyId, ...anomaly };
  };
}

/**
 * Detect explainable mathematical anomalies and propagate unresolved M1 financial issues.
 * Never modifies source values and never makes claims of fraud or misrepresentation.
 */
export function detectFinancialAnomalies(
  records: readonly FinancialSummaryRecord[],
  expectedYears: readonly string[],
  revenueGrowth: readonly RevenueGrowthRecord[],
  profitGrowth: readonly ProfitGrowthRecord[],
  margins: readonly ProfitMarginRecord[],
  unresolvedIssueById: ReadonlyMap<string, QualityIssue>,
  config: FinancialIntelligenceConfig = DEFAULT_FINANCIAL_INTELLIGENCE_CONFIG,
): FinancialAnomaly[] {
  const byYear = new Map(records.map((r) => [r.financialYear, r]));
  const marginByYear = new Map(margins.map((m) => [m.financialYear, m]));
  const timeline = buildOrderedTimelineYears(records, expectedYears);
  const createAnomaly = createAnomalyFactory();
  const anomalies: FinancialAnomaly[] = [];

  // 1. Propagate unresolved M1 financial quality issues directly (e.g., unit_anomaly CF-011)
  for (const record of records) {
    const unresolvedIssues = getUnresolvedFinancialIssuesForRecord(record, unresolvedIssueById);
    for (const issue of unresolvedIssues) {
      const isUnitIssue = issue.category === 'unit_anomaly' || issue.category === 'missing_unit';
      anomalies.push(
        createAnomaly({
          anomalyType: isUnitIssue ? 'scale_consistency_anomaly' : 'unresolved_m1_quality_issue',
          category: 'potential_data_quality_issue',
          severity: isUnitIssue ? 'high' : 'medium',
          financialYear: record.financialYear,
          affectedFilingIds: record.sourceFilingId ? [record.sourceFilingId] : [],
          previousValue: null,
          currentValue: {
            unit: record.originalFinancialUnit,
            revenueLakhs: record.revenueLakhs,
            profitLakhs: record.profitLakhs,
          },
          detectionRule: `Unresolved M1 issue propagation (${issue.category})`,
          explanation: `Filing ${record.sourceFilingId ?? 'unknown'} carries unresolved M1 issue ${issue.issueId}: ${issue.description} Values were retained as declared; verify the source filing before treating derived growth metrics as business performance.`,
          relatedM1IssueId: issue.issueId,
          reliabilityStatus: 'requires_verification',
        }),
      );
    }
  }

  // 2. Revenue growth anomalies (sudden decline or increase)
  for (const rg of revenueGrowth) {
    if (rg.growthPercentage === null || rg.previousFinancialYear === null) {
      continue;
    }
    const currRecord = byYear.get(rg.financialYear);
    const hasUnresolvedIssue = rg.relatedIssueIds.length > 0;
    const primaryIssueId = rg.relatedIssueIds[0] ?? null;
    const affectedIds = [rg.previousFilingId, rg.currentFilingId].filter(
      (id): id is string => id !== null,
    );

    if (rg.growthPercentage <= config.anomalyThresholds.revenueDeclinePercent) {
      anomalies.push(
        createAnomaly({
          anomalyType: 'sudden_revenue_decline',
          category: hasUnresolvedIssue
            ? 'potential_data_quality_issue'
            : 'mathematical_anomaly',
          severity: rg.growthPercentage <= -80 ? 'critical' : 'high',
          financialYear: rg.financialYear,
          affectedFilingIds: affectedIds,
          previousValue: rg.previousRevenueLakhs,
          currentValue: rg.currentRevenueLakhs,
          detectionRule: `YoY revenue growth <= ${config.anomalyThresholds.revenueDeclinePercent}%`,
          explanation: `Revenue changed by ${rg.growthPercentage.toFixed(2)}% from FY ${rg.previousFinancialYear} (${rg.previousRevenueLakhs} lakhs) to FY ${rg.financialYear} (${rg.currentRevenueLakhs} lakhs).${hasUnresolvedIssue ? ` Linked to unresolved M1 issue ${primaryIssueId}; this sharp decline may reflect a source-data issue rather than an actual business collapse.` : ' Flagged for review; anomaly does not by itself prove data error or misrepresentation.'}`,
          relatedM1IssueId: primaryIssueId,
          reliabilityStatus: hasUnresolvedIssue ? 'suspect' : 'reliable',
        }),
      );
    } else if (rg.growthPercentage >= config.anomalyThresholds.revenueIncreasePercent) {
      const prevIssues = getUnresolvedFinancialIssuesForRecord(
        byYear.get(rg.previousFinancialYear),
        unresolvedIssueById,
      );
      const isReboundFromSuspectYear = prevIssues.length > 0;
      const severity = rg.growthPercentage >= 1000 ? 'critical' : 'medium';

      anomalies.push(
        createAnomaly({
          anomalyType: 'sudden_revenue_increase',
          category: isReboundFromSuspectYear || hasUnresolvedIssue
            ? 'potential_data_quality_issue'
            : 'mathematical_anomaly',
          severity,
          financialYear: rg.financialYear,
          affectedFilingIds: affectedIds,
          previousValue: rg.previousRevenueLakhs,
          currentValue: rg.currentRevenueLakhs,
          detectionRule: `YoY revenue growth >= ${config.anomalyThresholds.revenueIncreasePercent}%`,
          explanation: `Revenue increased by ${rg.growthPercentage.toFixed(2)}% from FY ${rg.previousFinancialYear} (${rg.previousRevenueLakhs} lakhs) to FY ${rg.financialYear} (${rg.currentRevenueLakhs} lakhs).${isReboundFromSuspectYear ? ` Because prior FY ${rg.previousFinancialYear} carries unresolved M1 issue ${prevIssues[0].issueId}, this extreme rebound is likely distorted by the baseline value rather than purely reflecting operational growth.` : ' Early-stage base effects or genuine expansion can cause large percentage jumps; verify context.'}`,
          relatedM1IssueId: primaryIssueId,
          reliabilityStatus: isReboundFromSuspectYear || hasUnresolvedIssue ? 'suspect' : 'reliable',
        }),
      );
    }
    void currRecord;
  }

  // 3. Adjacent-year V-shaped unusual revenue fluctuation (drop followed by sharp rebound)
  for (let i = 1; i < timeline.length - 1; i += 1) {
    const prevFy = timeline[i - 1];
    const currFy = timeline[i];
    const nextFy = timeline[i + 1];
    if (
      !areConsecutiveFinancialYears(prevFy, currFy) ||
      !areConsecutiveFinancialYears(currFy, nextFy)
    ) {
      continue;
    }
    const prev = byYear.get(prevFy);
    const curr = byYear.get(currFy);
    const next = byYear.get(nextFy);
    if (
      prev?.revenueLakhs == null ||
      curr?.revenueLakhs == null ||
      next?.revenueLakhs == null ||
      prev.revenueLakhs <= 0 ||
      curr.revenueLakhs <= 0 ||
      next.revenueLakhs <= 0
    ) {
      continue;
    }

    const dropPct = ((curr.revenueLakhs - prev.revenueLakhs) / prev.revenueLakhs) * 100;
    const reboundPct = ((next.revenueLakhs - curr.revenueLakhs) / curr.revenueLakhs) * 100;

    if (
      dropPct <= config.anomalyThresholds.revenueDeclinePercent &&
      reboundPct >= config.anomalyThresholds.revenueIncreasePercent
    ) {
      const currIssues = getUnresolvedFinancialIssuesForRecord(curr, unresolvedIssueById);
      const relatedIssueId = currIssues[0]?.issueId ?? null;
      anomalies.push(
        createAnomaly({
          anomalyType: 'unusual_revenue_fluctuation',
          category: relatedIssueId ? 'potential_data_quality_issue' : 'mathematical_anomaly',
          severity: 'high',
          financialYear: currFy,
          affectedFilingIds: [prev.sourceFilingId, curr.sourceFilingId, next.sourceFilingId].filter(
            (id): id is string => id !== null,
          ),
          previousValue: { previousFy: prevFy, previousRevenueLakhs: prev.revenueLakhs },
          currentValue: {
            revenueLakhs: curr.revenueLakhs,
            nextFy,
            nextRevenueLakhs: next.revenueLakhs,
          },
          detectionRule: `Adjacent-year drop <= ${config.anomalyThresholds.revenueDeclinePercent}% followed by rebound >= ${config.anomalyThresholds.revenueIncreasePercent}%`,
          explanation: `FY ${currFy} revenue (${curr.revenueLakhs} lakhs) sits sharply below both prior FY ${prevFy} (${prev.revenueLakhs} lakhs, ${dropPct.toFixed(2)}%) and following FY ${nextFy} (${next.revenueLakhs} lakhs, +${reboundPct.toFixed(2)}%).${relatedIssueId ? ` Matches unresolved M1 issue ${relatedIssueId}.` : ''}`,
          relatedM1IssueId: relatedIssueId,
          reliabilityStatus: relatedIssueId ? 'requires_verification' : 'suspect',
        }),
      );
    }
  }

  // 4. Profit anomalies (sharp deterioration, sudden increase, unexpected loss transition)
  for (const pg of profitGrowth) {
    if (pg.previousFinancialYear === null || pg.currentProfitLakhs === null || pg.previousProfitLakhs === null) {
      continue;
    }
    const hasUnresolvedIssue = pg.relatedIssueIds.length > 0;
    const primaryIssueId = pg.relatedIssueIds[0] ?? null;
    const affectedIds = [pg.previousFilingId, pg.currentFilingId].filter(
      (id): id is string => id !== null,
    );

    if (pg.classification === 'profit_to_loss_transition') {
      anomalies.push(
        createAnomaly({
          anomalyType: 'unexpected_loss',
          category: hasUnresolvedIssue ? 'potential_data_quality_issue' : 'mathematical_anomaly',
          severity: 'medium',
          financialYear: pg.financialYear,
          affectedFilingIds: affectedIds,
          previousValue: pg.previousProfitLakhs,
          currentValue: pg.currentProfitLakhs,
          detectionRule: 'Consecutive-year transition from positive profit to negative profit (loss)',
          explanation: `Net profit swung from +${pg.previousProfitLakhs} lakhs in FY ${pg.previousFinancialYear} to ${pg.currentProfitLakhs} lakhs in FY ${pg.financialYear} (absolute change: ${pg.absoluteChangeLakhs} lakhs). Losses are valid financial outcomes and not data validation errors.`,
          relatedM1IssueId: primaryIssueId,
          reliabilityStatus: hasUnresolvedIssue ? 'suspect' : 'reliable',
        }),
      );
    } else if (
      pg.growthPercentage !== null &&
      pg.growthPercentage <= config.anomalyThresholds.profitDeclinePercent
    ) {
      anomalies.push(
        createAnomaly({
          anomalyType: 'sharp_profit_deterioration',
          category: hasUnresolvedIssue ? 'potential_data_quality_issue' : 'mathematical_anomaly',
          severity: pg.growthPercentage <= -80 ? 'high' : 'medium',
          financialYear: pg.financialYear,
          affectedFilingIds: affectedIds,
          previousValue: pg.previousProfitLakhs,
          currentValue: pg.currentProfitLakhs,
          detectionRule: `YoY profit growth <= ${config.anomalyThresholds.profitDeclinePercent}%`,
          explanation: `Profit declined by ${pg.growthPercentage.toFixed(2)}% from FY ${pg.previousFinancialYear} (${pg.previousProfitLakhs} lakhs) to FY ${pg.financialYear} (${pg.currentProfitLakhs} lakhs).${hasUnresolvedIssue ? ` Linked to unresolved M1 issue ${primaryIssueId}.` : ''}`,
          relatedM1IssueId: primaryIssueId,
          reliabilityStatus: hasUnresolvedIssue ? 'suspect' : 'reliable',
        }),
      );
    } else if (
      pg.growthPercentage !== null &&
      pg.growthPercentage >= config.anomalyThresholds.profitIncreasePercent
    ) {
      const prevIssues = getUnresolvedFinancialIssuesForRecord(
        byYear.get(pg.previousFinancialYear),
        unresolvedIssueById,
      );
      const isDistortedBaseline = prevIssues.length > 0;
      anomalies.push(
        createAnomaly({
          anomalyType: 'sudden_profit_increase',
          category: isDistortedBaseline || hasUnresolvedIssue
            ? 'potential_data_quality_issue'
            : 'mathematical_anomaly',
          severity: pg.growthPercentage >= 1000 ? 'high' : 'low',
          financialYear: pg.financialYear,
          affectedFilingIds: affectedIds,
          previousValue: pg.previousProfitLakhs,
          currentValue: pg.currentProfitLakhs,
          detectionRule: `YoY profit growth >= ${config.anomalyThresholds.profitIncreasePercent}%`,
          explanation: `Profit increased by ${pg.growthPercentage.toFixed(2)}% from FY ${pg.previousFinancialYear} (${pg.previousProfitLakhs} lakhs) to FY ${pg.financialYear} (${pg.currentProfitLakhs} lakhs).${isDistortedBaseline ? ` Baseline FY ${pg.previousFinancialYear} carries unresolved M1 issue ${prevIssues[0].issueId}; growth percentage may be distorted.` : ' Review for small-base effect or operational expansion.'}`,
          relatedM1IssueId: primaryIssueId,
          reliabilityStatus: isDistortedBaseline || hasUnresolvedIssue ? 'suspect' : 'reliable',
        }),
      );
    }
  }

  // 5. Unusual net profit margin shifts across consecutive FYs
  for (let i = 1; i < timeline.length; i += 1) {
    const prevFy = timeline[i - 1];
    const currFy = timeline[i];
    if (!areConsecutiveFinancialYears(prevFy, currFy)) {
      continue;
    }
    const prevM = marginByYear.get(prevFy);
    const currM = marginByYear.get(currFy);
    if (
      prevM?.netProfitMarginPercent == null ||
      currM?.netProfitMarginPercent == null
    ) {
      continue;
    }
    const shift = currM.netProfitMarginPercent - prevM.netProfitMarginPercent;
    if (Math.abs(shift) >= config.anomalyThresholds.marginShiftPercentagePoints) {
      const combinedIds = [...new Set([...prevM.relatedIssueIds, ...currM.relatedIssueIds])];
      anomalies.push(
        createAnomaly({
          anomalyType: 'unusual_margin_change',
          category: combinedIds.length > 0 ? 'potential_data_quality_issue' : 'mathematical_anomaly',
          severity: Math.abs(shift) >= 20 ? 'high' : 'medium',
          financialYear: currFy,
          affectedFilingIds: [prevM.sourceFilingId, currM.sourceFilingId].filter(
            (id): id is string => id !== null,
          ),
          previousValue: prevM.netProfitMarginPercent,
          currentValue: currM.netProfitMarginPercent,
          detectionRule: `Absolute margin shift >= ${config.anomalyThresholds.marginShiftPercentagePoints} percentage points`,
          explanation: `Net profit margin shifted by ${shift >= 0 ? '+' : ''}${shift.toFixed(2)} percentage points from FY ${prevFy} (${prevM.netProfitMarginPercent.toFixed(2)}%) to FY ${currFy} (${currM.netProfitMarginPercent.toFixed(2)}%).`,
          relatedM1IssueId: combinedIds[0] ?? null,
          reliabilityStatus: combinedIds.length > 0 ? 'suspect' : 'reliable',
        }),
      );
    }
  }

  return anomalies;
}
