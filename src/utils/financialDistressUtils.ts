import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type {
  CategoryRiskAssessment,
  DeteriorationEvent,
  RiskIndicator,
  RiskLevel,
} from '../types/financialRisk.types.ts';

function nextIdFactory(prefix: string) {
  let count = 1;
  return () => `${prefix}-${String(count++).padStart(3, '0')}`;
}

/**
 * Build structured deterioration & recovery events strictly from valid M2 comparisons.
 * Events involving unresolved M1 quality warnings are flagged with `low` evidence reliability.
 */
export function buildDeteriorationEvents(
  intelligence: FinancialIntelligenceOutput,
): DeteriorationEvent[] {
  const nextId = nextIdFactory('DE');
  const events: DeteriorationEvent[] = [];

  const anomaliesByYear = new Map<string, string[]>();
  for (const a of intelligence.financialAnomalies) {
    const existing = anomaliesByYear.get(a.financialYear);
    if (existing) {
      existing.push(a.anomalyId);
    } else {
      anomaliesByYear.set(a.financialYear, [a.anomalyId]);
    }
  }

  // 1. Revenue declines (only valid consecutive comparisons; skip missing-year gaps)
  for (const rg of intelligence.revenueGrowth) {
    if (
      rg.calculationStatus === 'not_available' ||
      rg.calculationStatus === 'not_comparable' ||
      rg.classification !== 'decline' ||
      rg.previousFinancialYear === null
    ) {
      continue;
    }

    const hasQualityIssue = rg.relatedIssueIds.length > 0;
    const isSevere = rg.growthPercentage !== null && rg.growthPercentage <= -30;
    const severity: DeteriorationEvent['severity'] = hasQualityIssue
      ? 'moderate'
      : isSevere
        ? 'high'
        : 'low';

    events.push({
      eventId: nextId(),
      financialYear: rg.financialYear,
      eventType: 'revenue_decline',
      severity,
      description: `Revenue declined by ${rg.growthPercentage?.toFixed(2)}% from FY ${rg.previousFinancialYear} (${rg.previousRevenueLakhs} lakhs) to FY ${rg.financialYear} (${rg.currentRevenueLakhs} lakhs).${hasQualityIssue ? ` Evidence reliability is low due to unresolved M1 issue(s): ${rg.relatedIssueIds.join(', ')}.` : ''}`,
      supportingFinancialMetrics: {
        previousFinancialYear: rg.previousFinancialYear,
        previousRevenueLakhs: rg.previousRevenueLakhs,
        currentRevenueLakhs: rg.currentRevenueLakhs,
        growthPercentage: rg.growthPercentage,
      },
      sourceFilingIds: [rg.previousFilingId, rg.currentFilingId].filter(
        (id): id is string => id !== null,
      ),
      relatedAnomalyIds: (anomaliesByYear.get(rg.financialYear) ?? []).filter((id) => {
        const a = intelligence.financialAnomalies.find((x) => x.anomalyId === id);
        return (
          a?.anomalyType === 'sudden_revenue_decline' ||
          a?.anomalyType === 'unusual_revenue_fluctuation' ||
          a?.anomalyType === 'scale_consistency_anomaly'
        );
      }),
      relatedM1IssueIds: [...rg.relatedIssueIds],
      evidenceReliability: hasQualityIssue ? 'low' : 'high',
      dedupKey: hasQualityIssue ? `m1:${rg.relatedIssueIds[0]}` : `rev_decline:${rg.financialYear}`,
    });
  }

  // 2. Profit declines & profit-to-loss transitions & consecutive losses & recoveries
  for (const pg of intelligence.profitGrowth) {
    if (
      pg.calculationStatus === 'not_available' ||
      pg.calculationStatus === 'not_comparable' ||
      pg.previousFinancialYear === null
    ) {
      continue;
    }

    const hasQualityIssue = pg.relatedIssueIds.length > 0;
    const sourceIds = [pg.previousFilingId, pg.currentFilingId].filter(
      (id): id is string => id !== null,
    );

    if (pg.classification === 'profit_to_loss_transition') {
      events.push({
        eventId: nextId(),
        financialYear: pg.financialYear,
        eventType: 'profit_to_loss_transition',
        severity: hasQualityIssue ? 'moderate' : 'high',
        description: `Profitability shifted from net profit (${pg.previousProfitLakhs} lakhs in FY ${pg.previousFinancialYear}) to net loss (${pg.currentProfitLakhs} lakhs in FY ${pg.financialYear}).`,
        supportingFinancialMetrics: {
          previousFinancialYear: pg.previousFinancialYear,
          previousProfitLakhs: pg.previousProfitLakhs,
          currentProfitLakhs: pg.currentProfitLakhs,
          absoluteChangeLakhs: pg.absoluteChangeLakhs,
        },
        sourceFilingIds: sourceIds,
        relatedAnomalyIds: (anomaliesByYear.get(pg.financialYear) ?? []).filter((id) => {
          const a = intelligence.financialAnomalies.find((x) => x.anomalyId === id);
          return a?.anomalyType === 'unexpected_loss';
        }),
        relatedM1IssueIds: [...pg.relatedIssueIds],
        evidenceReliability: hasQualityIssue ? 'low' : 'high',
        dedupKey: hasQualityIssue ? `m1:${pg.relatedIssueIds[0]}` : `profit_swing:${pg.financialYear}`,
      });
    } else if (
      pg.classification === 'profit_decreased' ||
      pg.classification === 'loss_increased'
    ) {
      events.push({
        eventId: nextId(),
        financialYear: pg.financialYear,
        eventType: 'profit_decline',
        severity: hasQualityIssue ? 'moderate' : pg.classification === 'loss_increased' ? 'high' : 'low',
        description: `Profit moved unfavorably (${pg.classification}) from ${pg.previousProfitLakhs} lakhs in FY ${pg.previousFinancialYear} to ${pg.currentProfitLakhs} lakhs in FY ${pg.financialYear} (change: ${pg.absoluteChangeLakhs} lakhs).${hasQualityIssue ? ` Evidence reliability is low due to unresolved M1 issue(s): ${pg.relatedIssueIds.join(', ')}.` : ''}`,
        supportingFinancialMetrics: {
          previousFinancialYear: pg.previousFinancialYear,
          previousProfitLakhs: pg.previousProfitLakhs,
          currentProfitLakhs: pg.currentProfitLakhs,
          absoluteChangeLakhs: pg.absoluteChangeLakhs,
          growthPercentage: pg.growthPercentage,
        },
        sourceFilingIds: sourceIds,
        relatedAnomalyIds: (anomaliesByYear.get(pg.financialYear) ?? []).filter((id) => {
          const a = intelligence.financialAnomalies.find((x) => x.anomalyId === id);
          return a?.anomalyType === 'sharp_profit_deterioration';
        }),
        relatedM1IssueIds: [...pg.relatedIssueIds],
        evidenceReliability: hasQualityIssue ? 'low' : 'high',
        dedupKey: hasQualityIssue ? `m1:${pg.relatedIssueIds[0]}` : `profit_decline:${pg.financialYear}`,
      });
    } else if (pg.classification === 'loss_to_profit_recovery') {
      events.push({
        eventId: nextId(),
        financialYear: pg.financialYear,
        eventType: 'loss_to_profit_recovery',
        severity: 'low',
        description: `Consecutive-year recovery from net loss (${pg.previousProfitLakhs} lakhs in FY ${pg.previousFinancialYear}) to net profit (${pg.currentProfitLakhs} lakhs in FY ${pg.financialYear}). Single-year recovery does not by itself confirm permanent stability.`,
        supportingFinancialMetrics: {
          previousFinancialYear: pg.previousFinancialYear,
          previousProfitLakhs: pg.previousProfitLakhs,
          currentProfitLakhs: pg.currentProfitLakhs,
          absoluteChangeLakhs: pg.absoluteChangeLakhs,
        },
        sourceFilingIds: sourceIds,
        relatedAnomalyIds: [],
        relatedM1IssueIds: [...pg.relatedIssueIds],
        evidenceReliability: hasQualityIssue ? 'low' : 'high',
        dedupKey: `recovery:${pg.financialYear}`,
      });
    }
  }

  // 3. Consecutive loss streaks from M2 lossRecoveryEvents
  for (const lr of intelligence.lossRecoveryEvents) {
    if (lr.eventType !== 'consecutive_loss_period') {
      continue;
    }
    events.push({
      eventId: nextId(),
      financialYear: lr.financialYear,
      eventType: 'consecutive_loss',
      severity: 'high',
      description: lr.explanation,
      supportingFinancialMetrics: {
        previousFinancialYear: lr.previousFinancialYear,
        previousProfitLakhs: lr.previousProfitLakhs,
        currentProfitLakhs: lr.currentProfitLakhs,
      },
      sourceFilingIds: [...lr.sourceFilingIds],
      relatedAnomalyIds: [],
      relatedM1IssueIds: [],
      evidenceReliability: lr.reliabilityWarning ? 'low' : 'high',
      dedupKey: `consecutive_loss:${lr.financialYear}`,
    });
  }

  // 4. Significant margin deterioration from M2 anomalies
  for (const anomaly of intelligence.financialAnomalies) {
    if (
      anomaly.anomalyType === 'unusual_margin_change' &&
      typeof anomaly.previousValue === 'number' &&
      typeof anomaly.currentValue === 'number' &&
      anomaly.currentValue < anomaly.previousValue
    ) {
      events.push({
        eventId: nextId(),
        financialYear: anomaly.financialYear,
        eventType: 'margin_deterioration',
        severity: Math.abs(anomaly.currentValue - anomaly.previousValue) >= 15 ? 'high' : 'moderate',
        description: anomaly.explanation,
        supportingFinancialMetrics: {
          previousMarginPercent: anomaly.previousValue,
          currentMarginPercent: anomaly.currentValue,
          shiftPercentagePoints: anomaly.currentValue - anomaly.previousValue,
        },
        sourceFilingIds: [...anomaly.affectedFilingIds],
        relatedAnomalyIds: [anomaly.anomalyId],
        relatedM1IssueIds: anomaly.relatedM1IssueId ? [anomaly.relatedM1IssueId] : [],
        evidenceReliability: anomaly.reliabilityStatus === 'reliable' ? 'high' : 'low',
        dedupKey: anomaly.relatedM1IssueId
          ? `m1:${anomaly.relatedM1IssueId}`
          : `profit_swing:${anomaly.financialYear}`,
      });
    }
  }

  return events;
}

/** Assess financial performance deterioration using reliable events (down-weighting suspect ones). */
export function assessPerformanceDeteriorationRisk(
  intelligence: FinancialIntelligenceOutput,
  deteriorationEvents: readonly DeteriorationEvent[],
): CategoryRiskAssessment<RiskLevel> {
  const presentYears = intelligence.financialMetrics.filter((m) => !m.isMissingPeriod);
  if (presentYears.length < 2) {
    return {
      category: 'performance_deterioration',
      riskLevel: 'insufficient_data',
      summary: 'Insufficient reporting years to evaluate performance deterioration.',
      supportingEvidence: [],
      relatedFinancialYears: presentYears.map((m) => m.financialYear),
      sourceFilingIds: presentYears
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      anomalyReferences: [],
      m1IssueReferences: [],
      limitations: ['At least 2 financial years are required to assess deterioration.'],
    };
  }

  const reliableDeteriorations = deteriorationEvents.filter(
    (e) => e.eventType !== 'loss_to_profit_recovery' && e.evidenceReliability === 'high',
  );
  const lowReliabilityDeteriorations = deteriorationEvents.filter(
    (e) => e.eventType !== 'loss_to_profit_recovery' && e.evidenceReliability === 'low',
  );

  // Deduplicate by dedupKey so profit_to_loss_transition + margin_deterioration in same FY count once
  const uniqueReliableKeys = new Set(reliableDeteriorations.map((e) => e.dedupKey));
  const hasConsecutiveLoss = reliableDeteriorations.some(
    (e) => e.eventType === 'consecutive_loss',
  );

  let riskLevel: RiskLevel;
  if (hasConsecutiveLoss && uniqueReliableKeys.size >= 3) {
    riskLevel = 'critical';
  } else if (hasConsecutiveLoss || uniqueReliableKeys.size >= 3) {
    riskLevel = 'high';
  } else if (uniqueReliableKeys.size >= 1) {
    riskLevel = 'moderate';
  } else {
    riskLevel = 'low';
  }

  const supportingEvidence = [
    `Reliable deterioration event clusters (deduplicated): ${uniqueReliableKeys.size} (${[...uniqueReliableKeys].join(', ') || 'None'}).`,
  ];
  if (lowReliabilityDeteriorations.length > 0) {
    supportingEvidence.push(
      `Low-reliability deterioration events excluded from escalation due to unresolved M1 data-quality warnings: ${lowReliabilityDeteriorations.map((e) => `${e.financialYear} (${e.eventType}, ${e.relatedM1IssueIds.join(', ')})`).join('; ')}.`,
    );
  }
  const recoveries = deteriorationEvents.filter((e) => e.eventType === 'loss_to_profit_recovery');
  if (recoveries.length > 0) {
    supportingEvidence.push(
      `Observed consecutive-year recovery event(s): ${recoveries.map((r) => r.financialYear).join(', ')}.`,
    );
  }

  const limitations: string[] = [];
  if (intelligence.metadata.coverage.missingYears.length > 0) {
    limitations.push(
      `Missing FY ${intelligence.metadata.coverage.missingYears.join(', ')} prevented deterioration evaluation across that gap.`,
    );
  }
  if (lowReliabilityDeteriorations.length > 0) {
    limitations.push(
      'Events tagged low evidence reliability are tied to unresolved M1 anomalies and must be verified against original filings.',
    );
  }

  const summary =
    riskLevel === 'low'
      ? 'No reliable performance deterioration events were detected across contiguous comparisons.'
      : riskLevel === 'moderate'
        ? `Moderate performance deterioration risk: ${uniqueReliableKeys.size} reliable deterioration cluster(s) observed (e.g., ${reliableDeteriorations.map((e) => `${e.financialYear} ${e.eventType}`).join(', ')}), without consecutive multi-year losses.`
        : `Elevated performance deterioration risk: ${uniqueReliableKeys.size} reliable deterioration cluster(s) detected${hasConsecutiveLoss ? ', including consecutive loss period(s)' : ''}.`;

  return {
    category: 'performance_deterioration',
    riskLevel,
    summary,
    supportingEvidence,
    relatedFinancialYears: [...new Set(deteriorationEvents.map((e) => e.financialYear))].sort(),
    sourceFilingIds: [...new Set(deteriorationEvents.flatMap((e) => e.sourceFilingIds))],
    anomalyReferences: [...new Set(deteriorationEvents.flatMap((e) => e.relatedAnomalyIds))],
    m1IssueReferences: [...new Set(deteriorationEvents.flatMap((e) => e.relatedM1IssueIds))],
    limitations,
  };
}

/**
 * Identify observable financial warning indicators (never proof of insolvency,
 * default, or business failure). Deduplication keys prevent overlapping alerts
 * from inflating the composite risk assessment.
 */
export function identifyDistressIndicators(
  intelligence: FinancialIntelligenceOutput,
  deteriorationEvents: readonly DeteriorationEvent[],
): {
  indicators: RiskIndicator[];
  assessment: CategoryRiskAssessment<RiskLevel>;
} {
  const nextId = nextIdFactory('RI');
  const indicators: RiskIndicator[] = [];

  const presentMetrics = intelligence.financialMetrics.filter((m) => !m.isMissingPeriod);
  if (presentMetrics.length === 0) {
    return {
      indicators: [],
      assessment: {
        category: 'financial_distress',
        riskLevel: 'insufficient_data',
        summary: 'No available financial records to evaluate warning indicators.',
        supportingEvidence: [],
        relatedFinancialYears: [],
        sourceFilingIds: [],
        anomalyReferences: [],
        m1IssueReferences: [],
        limitations: ['No financial records available.'],
      },
    };
  }

  // 1. Repeated negative net profit
  const lossYears = presentMetrics.filter((m) => m.isLossYear === true);
  if (lossYears.length >= 2) {
    indicators.push({
      indicatorId: nextId(),
      indicatorName: 'Repeated negative net profit',
      description: `Company recorded valid net losses in ${lossYears.length} distinct reporting years across the available history. This is an observable warning indicator, not evidence of insolvency or default.`,
      financialYear: lossYears[lossYears.length - 1].financialYear,
      relatedFinancialYears: lossYears.map((m) => m.financialYear),
      severity: intelligence.financialTrends.profitTrend.consecutiveLossStreaks.length > 0
        ? 'high'
        : 'moderate',
      evidence: lossYears
        .map((m) => `FY ${m.financialYear}: ${m.profitLakhs} INR lakhs (${m.sourceFilingId})`)
        .join('; '),
      sourceFilingIds: lossYears
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      relatedAnomalyIds: intelligence.financialAnomalies
        .filter((a) => a.anomalyType === 'unexpected_loss')
        .map((a) => a.anomalyId),
      relatedM1IssueIds: [],
      dataLimitations:
        intelligence.metadata.coverage.missingYears.length > 0
          ? [`Missing FY ${intelligence.metadata.coverage.missingYears.join(', ')} interrupts assessment of intervening profitability.`]
          : [],
      dedupKey: 'repeated_losses',
    });
  }

  // 2. Profitability instability (profit-to-loss swing)
  const profitToLoss = deteriorationEvents.filter(
    (e) => e.eventType === 'profit_to_loss_transition' && e.evidenceReliability === 'high',
  );
  if (profitToLoss.length > 0) {
    indicators.push({
      indicatorId: nextId(),
      indicatorName: 'Profitability instability',
      description:
        'Observed transition from positive net profit to a net loss across consecutive reporting periods indicates earnings volatility.',
      financialYear: profitToLoss[0].financialYear,
      relatedFinancialYears: profitToLoss.map((e) => e.financialYear),
      severity: 'moderate',
      evidence: profitToLoss.map((e) => e.description).join(' | '),
      sourceFilingIds: [...new Set(profitToLoss.flatMap((e) => e.sourceFilingIds))],
      relatedAnomalyIds: [...new Set(profitToLoss.flatMap((e) => e.relatedAnomalyIds))],
      relatedM1IssueIds: [],
      dataLimitations: [],
      dedupKey: `profit_swing:${profitToLoss[0].financialYear}`,
    });
  }

  // 3. Persistent low profitability (2+ consecutive low/negative margin years)
  const consecutiveLowYears: string[] = [];
  let streak: string[] = [];
  for (const m of intelligence.profitMargins) {
    if (m.classification === 'low_margin' || m.classification === 'negative_margin') {
      streak.push(m.financialYear);
    } else {
      if (streak.length >= 2) {
        consecutiveLowYears.push(...streak);
      }
      streak = [];
    }
  }
  if (streak.length >= 2) {
    consecutiveLowYears.push(...streak);
  }
  if (consecutiveLowYears.length >= 2) {
    indicators.push({
      indicatorId: nextId(),
      indicatorName: 'Persistent low profitability',
      description: `Two or more consecutive reporting years recorded low (<5%) or negative net profit margins: ${consecutiveLowYears.join(', ')}.`,
      financialYear: consecutiveLowYears[consecutiveLowYears.length - 1],
      relatedFinancialYears: consecutiveLowYears,
      severity: 'moderate',
      evidence: intelligence.profitMargins
        .filter((m) => consecutiveLowYears.includes(m.financialYear))
        .map((m) => `FY ${m.financialYear}: ${m.netProfitMarginPercent?.toFixed(2)}% (${m.classification})`)
        .join('; '),
      sourceFilingIds: intelligence.profitMargins
        .filter((m) => consecutiveLowYears.includes(m.financialYear))
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      relatedAnomalyIds: [],
      relatedM1IssueIds: [],
      dataLimitations: [],
      dedupKey: 'persistent_low_margin',
    });
  }

  // 4. Significant reliable revenue contraction (<= -20%)
  const reliableContractions = intelligence.revenueGrowth.filter(
    (g) =>
      g.calculationStatus === 'calculated' &&
      g.growthPercentage !== null &&
      g.growthPercentage <= -20,
  );
  for (const rc of reliableContractions) {
    indicators.push({
      indicatorId: nextId(),
      indicatorName: 'Significant revenue contraction',
      description: `Reliable consecutive-year revenue contraction of ${rc.growthPercentage!.toFixed(2)}% in FY ${rc.financialYear}.`,
      financialYear: rc.financialYear,
      relatedFinancialYears: [rc.previousFinancialYear!, rc.financialYear],
      severity: rc.growthPercentage! <= -40 ? 'high' : 'moderate',
      evidence: `${rc.previousRevenueLakhs} lakhs (FY ${rc.previousFinancialYear}) -> ${rc.currentRevenueLakhs} lakhs (FY ${rc.financialYear}).`,
      sourceFilingIds: [rc.previousFilingId, rc.currentFilingId].filter(
        (id): id is string => id !== null,
      ),
      relatedAnomalyIds: [],
      relatedM1IssueIds: [],
      dataLimitations: [],
      dedupKey: `rev_decline:${rc.financialYear}`,
    });
  }

  // 5. Data-quality-affected unusual financial fluctuation (single grouped indicator per M1 issue!)
  const unresolvedIssueIds = [
    ...new Set(
      intelligence.financialAnomalies
        .filter((a) => a.category === 'potential_data_quality_issue' && a.relatedM1IssueId !== null)
        .map((a) => a.relatedM1IssueId!),
    ),
  ];
  for (const issueId of unresolvedIssueIds) {
    const linkedAnomalies = intelligence.financialAnomalies.filter(
      (a) => a.relatedM1IssueId === issueId,
    );
    indicators.push({
      indicatorId: nextId(),
      indicatorName: 'Unusual financial fluctuation (data-quality caveat)',
      description: `Extreme calculated revenue/profit swings linked to unresolved M1 issue ${issueId}. These movements are NOT proof of business failure or financial distress until source units/figures are verified.`,
      financialYear: linkedAnomalies[0]?.financialYear ?? null,
      relatedFinancialYears: [
        ...new Set(linkedAnomalies.map((a) => a.financialYear)),
      ].sort(),
      severity: 'low',
      evidence: `${linkedAnomalies.length} M2 anomaly entries trace to ${issueId} (${linkedAnomalies.map((a) => a.anomalyId).join(', ')}).`,
      sourceFilingIds: [
        ...new Set(linkedAnomalies.flatMap((a) => a.affectedFilingIds)),
      ],
      relatedAnomalyIds: linkedAnomalies.map((a) => a.anomalyId),
      relatedM1IssueIds: [issueId],
      dataLimitations: [
        `Cannot treat movements tied to unresolved issue ${issueId} as confirmed distress indicators.`,
      ],
      dedupKey: `m1:${issueId}`,
    });
  }

  // Score distress strictly without treating M1 quality caveats as business failure
  const substantiveIndicators = indicators.filter((i) => !i.dedupKey.startsWith('m1:'));
  const hasHighSubstantive = substantiveIndicators.some((i) => i.severity === 'high');

  let riskLevel: RiskLevel;
  if (hasHighSubstantive && substantiveIndicators.length >= 3) {
    riskLevel = 'high';
  } else if (hasHighSubstantive || substantiveIndicators.length >= 2) {
    riskLevel = 'moderate';
  } else {
    riskLevel = 'low';
  }

  const summary =
    riskLevel === 'low'
      ? 'Low observed distress indicator profile: no sustained multi-year loss or severe contraction signals are confirmed in reliable financial comparisons.'
      : riskLevel === 'moderate'
        ? `Moderate warning indicator profile: ${substantiveIndicators.length} reliable indicator(s) observed (historical non-consecutive losses and earnings instability). These are NOT proof of insolvency, default, or business failure.`
        : `High warning indicator profile: ${substantiveIndicators.length} substantive indicators observed across available history. Further source review and broader financial context (debt, cash flow) are required.`;

  return {
    indicators,
    assessment: {
      category: 'financial_distress',
      riskLevel,
      summary,
      supportingEvidence: indicators.map(
        (i) => `${i.indicatorId} (${i.severity}): ${i.indicatorName} — ${i.relatedFinancialYears.join(', ')}`,
      ),
      relatedFinancialYears: [
        ...new Set(indicators.flatMap((i) => i.relatedFinancialYears)),
      ].sort(),
      sourceFilingIds: [...new Set(indicators.flatMap((i) => i.sourceFilingIds))],
      anomalyReferences: [...new Set(indicators.flatMap((i) => i.relatedAnomalyIds))],
      m1IssueReferences: [...new Set(indicators.flatMap((i) => i.relatedM1IssueIds))],
      limitations: [
        'Warning indicators reflect only revenue, profit, and margin filings. Balance-sheet debt, liquidity, and cash-flow data are absent, so insolvency or default risk cannot be determined.',
        ...unresolvedIssueIds.map(
          (id) => `Unresolved M1 issue ${id} does not automatically establish business failure.`,
        ),
      ],
    },
  };
}
