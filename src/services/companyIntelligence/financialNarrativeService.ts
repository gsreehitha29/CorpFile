import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type {
  EvidenceReliability,
  FinancialRiskAssessmentOutput,
} from '../../types/financialRisk.types.ts';
import type { NarrativeObservation } from './companyIntelligence.types.ts';
import type { EvidenceRegistry } from './evidenceTraceabilityService.ts';

function formatPct(value: number | null): string {
  if (value === null) return 'N/A';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

/**
 * Generate deterministic, evidence-backed financial performance narratives directly
 * from M2 outputs (never recalculates growth, profit, or margins).
 */
export function buildFinancialPerformanceNarrative(
  intelligence: FinancialIntelligenceOutput,
  riskAssessment: FinancialRiskAssessmentOutput,
  registry: EvidenceRegistry,
): {
  revenueTrends: NarrativeObservation[];
  profitMovements: NarrativeObservation[];
  profitabilityAndMargins: NarrativeObservation[];
  recoveryAndDeterioration: NarrativeObservation[];
  missingYearEffects: NarrativeObservation[];
  allObservations: NarrativeObservation[];
} {
  let counter = 1;
  const nextId = () => `OBS-${String(counter++).padStart(3, '0')}`;

  const revenueTrends: NarrativeObservation[] = [];
  const profitMovements: NarrativeObservation[] = [];
  const profitabilityAndMargins: NarrativeObservation[] = [];
  const recoveryAndDeterioration: NarrativeObservation[] = [];
  const missingYearEffects: NarrativeObservation[] = [];

  const registerObs = (
    bucket: NarrativeObservation[],
    obs: Omit<NarrativeObservation, 'observationId'>,
  ): NarrativeObservation => {
    const entry: NarrativeObservation = { observationId: nextId(), ...obs };
    registry.linkObservation(entry.evidenceIds, entry.observationId);
    bucket.push(entry);
    return entry;
  };

  // 1. Revenue trends & YoY movements
  for (const rg of intelligence.revenueGrowth) {
    if (rg.previousFinancialYear === null) {
      continue;
    }
    if (rg.calculationStatus === 'not_available') {
      continue;
    }
    if (rg.calculationStatus === 'not_comparable') {
      continue;
    }

    const isSuspect = rg.calculationStatus === 'affected_by_data_quality_issue';
    const reliability: EvidenceReliability = isSuspect ? 'low' : 'high';
    const prevEvIds = registry.findIdsByFilingAndMetric(rg.previousFilingId, ['revenue']);
    const currEvIds = registry.findIdsByFilingAndMetric(rg.currentFilingId, ['revenue']);
    const evIds = [...new Set([...prevEvIds, ...currEvIds])];
    const filingIds = [rg.previousFilingId, rg.currentFilingId].filter(
      (id): id is string => id !== null,
    );

    const directionLabel =
      rg.classification === 'growth'
        ? 'expansion'
        : rg.classification === 'decline'
          ? 'contraction'
          : 'flat revenue';

    registerObs(revenueTrends, {
      topic: 'yoy_change',
      title: `FY ${rg.financialYear} revenue ${directionLabel}${isSuspect ? ' (data-quality caveat)' : ''}`,
      observation: `Revenue moved from ${rg.previousRevenueLakhs} INR lakhs in FY ${rg.previousFinancialYear} to ${rg.currentRevenueLakhs} INR lakhs in FY ${rg.financialYear} (${formatPct(rg.growthPercentage)}).`,
      explanation: isSuspect
        ? `Mathematically calculated strictly from declared values (${rg.previousRevenueLakhs} -> ${rg.currentRevenueLakhs} lakhs). Because unresolved M1 issue(s) ${rg.relatedIssueIds.join(', ')} affect this comparison, this extreme movement cannot be interpreted as confirmed business expansion or contraction.`
        : `Consecutive-year comparison classified as "${rg.classification}" in M2 based on normalized primary filings (${filingIds.join(' -> ')}).`,
      financialYears: [rg.previousFinancialYear, rg.financialYear],
      metrics: {
        previousRevenueLakhs: rg.previousRevenueLakhs,
        currentRevenueLakhs: rg.currentRevenueLakhs,
        absoluteChangeLakhs: rg.absoluteChangeLakhs,
        growthPercentage: rg.growthPercentage,
      },
      supportingFilingIds: filingIds,
      evidenceIds: evIds,
      reliabilityQualification: reliability,
      reliabilityNote: isSuspect
        ? `Low reliability due to unresolved M1 issue(s): ${rg.relatedIssueIds.join(', ')}.`
        : 'High reliability: derived from contiguous normalized primary filings without unresolved quality issues.',
      dataQualityLimitations: isSuspect && rg.reliabilityWarning ? [rg.reliabilityWarning] : [],
    });
  }

  // Overall revenue trend summary observation
  const revHighlightIds = [
    ...registry.findIdsByFilingAndMetric(
      intelligence.financialTrends.revenueTrend.highestRevenueYear?.sourceFilingId ?? null,
      ['revenue'],
    ),
    ...registry.findIdsByFilingAndMetric(
      intelligence.financialTrends.revenueTrend.lowestRevenueYear?.sourceFilingId ?? null,
      ['revenue'],
    ),
  ];
  registerObs(revenueTrends, {
    topic: 'revenue_trend',
    title: 'Multi-year revenue trajectory and volatility summary',
    observation: `M2 reports overall available-period revenue direction as "${intelligence.financialTrends.revenueTrend.overallAvailablePeriodDirection}" and consecutive YoY direction as "${intelligence.financialTrends.revenueTrend.direction}". M3 classifies revenue stability as "${riskAssessment.riskAssessments.revenue_stability.riskLevel}".`,
    explanation: riskAssessment.riskAssessments.revenue_stability.summary,
    financialYears: intelligence.metadata.coverage.presentYears,
    metrics: {
      highestRevenueLakhs:
        intelligence.financialTrends.revenueTrend.highestRevenueYear?.value ?? null,
      highestRevenueYear:
        intelligence.financialTrends.revenueTrend.highestRevenueYear?.financialYear ?? null,
      lowestRevenueLakhs:
        intelligence.financialTrends.revenueTrend.lowestRevenueYear?.value ?? null,
      lowestRevenueYear:
        intelligence.financialTrends.revenueTrend.lowestRevenueYear?.financialYear ?? null,
    },
    supportingFilingIds: riskAssessment.riskAssessments.revenue_stability.sourceFilingIds,
    evidenceIds: [...new Set(revHighlightIds)],
    reliabilityQualification: intelligence.financialTrends.reliabilityAdjusted
      ? 'moderate'
      : 'high',
    reliabilityNote: intelligence.financialTrends.reliabilityAdjusted
      ? 'Revenue stability classification excludes unresolved unit-anomaly periods from confirmed volatility, while reporting them separately.'
      : 'Based on contiguous verified revenue series.',
    dataQualityLimitations: riskAssessment.riskAssessments.revenue_stability.limitations,
  });

  // 2. Profit movements
  for (const pg of intelligence.profitGrowth) {
    if (
      pg.previousFinancialYear === null ||
      pg.calculationStatus === 'not_available' ||
      pg.calculationStatus === 'not_comparable'
    ) {
      continue;
    }

    const isSuspect = pg.calculationStatus === 'affected_by_data_quality_issue';
    const reliability: EvidenceReliability = isSuspect ? 'low' : 'high';
    const prevEvIds = registry.findIdsByFilingAndMetric(pg.previousFilingId, ['profit']);
    const currEvIds = registry.findIdsByFilingAndMetric(pg.currentFilingId, ['profit']);
    const evIds = [...new Set([...prevEvIds, ...currEvIds])];
    const filingIds = [pg.previousFilingId, pg.currentFilingId].filter(
      (id): id is string => id !== null,
    );

    const pctClause =
      pg.growthPercentage !== null
        ? ` (${formatPct(pg.growthPercentage)})`
        : ' (percentage suppressed because prior profit is zero or negative)';

    registerObs(profitMovements, {
      topic: 'profit_movement',
      title: `FY ${pg.financialYear} profit movement: ${pg.classification}${isSuspect ? ' (data-quality caveat)' : ''}`,
      observation: `Net profit moved from ${pg.previousProfitLakhs} INR lakhs in FY ${pg.previousFinancialYear} to ${pg.currentProfitLakhs} INR lakhs in FY ${pg.financialYear}, an absolute change of ${pg.absoluteChangeLakhs} lakhs${pctClause}.`,
      explanation: isSuspect
        ? `Calculation reflects declared source values only; unresolved M1 issue(s) (${pg.relatedIssueIds.join(', ')}) prevent treating this movement as confirmed business performance.`
        : pg.classification === 'loss_to_profit_recovery'
          ? 'Consecutive-year move from net loss to net profit. A single profitable year does not alone prove sustainable long-term recovery.'
          : pg.classification === 'profit_to_loss_transition'
            ? 'Consecutive-year swing from positive profit to net loss. Negative profit is valid financial data, not a validation error.'
            : `M2 classifies this consecutive-year profit movement as "${pg.classification}".`,
      financialYears: [pg.previousFinancialYear, pg.financialYear],
      metrics: {
        previousProfitLakhs: pg.previousProfitLakhs,
        currentProfitLakhs: pg.currentProfitLakhs,
        absoluteChangeLakhs: pg.absoluteChangeLakhs,
        growthPercentage: pg.growthPercentage,
        classification: pg.classification,
      },
      supportingFilingIds: filingIds,
      evidenceIds: evIds,
      reliabilityQualification: reliability,
      reliabilityNote: isSuspect
        ? `Low reliability due to unresolved M1 issue(s): ${pg.relatedIssueIds.join(', ')}.`
        : 'High reliability: derived from contiguous normalized primary filings.',
      dataQualityLimitations: isSuspect && pg.reliabilityWarning ? [pg.reliabilityWarning] : [],
    });
  }

  // 3. Profitability and net profit margins
  for (const pm of intelligence.profitMargins) {
    if (pm.calculationStatus === 'not_available' || pm.netProfitMarginPercent === null) {
      continue;
    }
    const isSuspect = pm.calculationStatus === 'affected_by_data_quality_issue';
    const evIds = registry.findIdsByFilingAndMetric(pm.sourceFilingId, [
      'revenue',
      'profit',
      'netProfitMarginPercent',
    ]);
    const filingIds = pm.sourceFilingId ? [pm.sourceFilingId] : [];

    registerObs(profitabilityAndMargins, {
      topic: 'margin_analysis',
      title: `FY ${pm.financialYear} net profit margin: ${pm.classification}`,
      observation: `Net profit margin for FY ${pm.financialYear} is ${pm.netProfitMarginPercent.toFixed(2)}% (profit ${pm.profitLakhs} lakhs / revenue ${pm.revenueLakhs} lakhs), classified as "${pm.classification}" under analytical default bands.`,
      explanation: isSuspect
        ? `Note: although the ratio itself is invariant under uniform scaling, FY ${pm.financialYear} (${pm.sourceFilingId}) carries unresolved unit anomaly ${pm.relatedIssueIds.join(', ')} and must be verified against the original filing.`
        : pm.classification === 'negative_margin'
          ? 'Negative margin reflects a valid net loss period.'
          : `Margin falls within the "${pm.classification}" analytical band configured in M2.`,
      financialYears: [pm.financialYear],
      metrics: {
        revenueLakhs: pm.revenueLakhs,
        profitLakhs: pm.profitLakhs,
        netProfitMarginPercent: pm.netProfitMarginPercent,
        classification: pm.classification,
      },
      supportingFilingIds: filingIds,
      evidenceIds: evIds,
      reliabilityQualification: isSuspect ? 'low' : 'high',
      reliabilityNote: isSuspect
        ? `Affected by unresolved M1 issue(s): ${pm.relatedIssueIds.join(', ')}.`
        : 'High reliability: calculated from verified primary filing.',
      dataQualityLimitations: isSuspect && pm.reliabilityWarning ? [pm.reliabilityWarning] : [],
    });
  }

  // 4. Recovery & deterioration events from M2 & M3
  for (const event of intelligence.lossRecoveryEvents) {
    const evIds = [
      ...new Set(event.sourceFilingIds.flatMap((id) => registry.findIdsByFilingAndMetric(id, ['profit']))),
    ];
    const isSuspect = event.reliabilityWarning !== null;
    registerObs(recoveryAndDeterioration, {
      topic: 'recovery_or_deterioration',
      title: `FY ${event.financialYear} ${event.eventType.replace(/_/g, ' ')}`,
      observation: event.explanation,
      explanation: event.isConsecutiveComparison
        ? 'Derived strictly from chronologically adjacent, valid consecutive financial years in M2.'
        : 'Year-level profitability observation recorded without crossing missing financial-year gaps.',
      financialYears: event.previousFinancialYear
        ? [event.previousFinancialYear, event.financialYear]
        : [event.financialYear],
      metrics: {
        previousProfitLakhs: event.previousProfitLakhs,
        currentProfitLakhs: event.currentProfitLakhs,
        eventType: event.eventType,
        isConsecutiveComparison: event.isConsecutiveComparison ? 'true' : 'false',
      },
      supportingFilingIds: [...event.sourceFilingIds],
      evidenceIds: evIds,
      reliabilityQualification: isSuspect ? 'low' : 'high',
      reliabilityNote: isSuspect
        ? event.reliabilityWarning!
        : 'High reliability: backed by valid normalized primary filing record(s).',
      dataQualityLimitations: isSuspect && event.reliabilityWarning ? [event.reliabilityWarning] : [],
    });
  }

  // 5. Missing-year effects on comparisons
  for (const missingYear of intelligence.metadata.coverage.missingYears) {
    const missingEvIds = registry.findIdsByYear(missingYear);
    const affectedRev = intelligence.revenueGrowth
      .filter(
        (g) =>
          g.calculationStatus === 'not_available' &&
          (g.financialYear === missingYear || g.previousFinancialYear === missingYear),
      )
      .map((g) => g.financialYear);

    registerObs(missingYearEffects, {
      topic: 'missing_year_effect',
      title: `Missing reporting period: FY ${missingYear}`,
      observation: `No Accounts filing exists for FY ${missingYear}. Ordinary YoY comparisons affected by this gap (${affectedRev.join(', ') || missingYear}) are marked unavailable ("not_available").`,
      explanation:
        'A missing financial year does not mean zero revenue or zero profit. Consecutive revenue/profit streaks and loss-to-profit recovery sequences are broken across this gap rather than interpolated.',
      financialYears: [...new Set([missingYear, ...affectedRev])].sort(),
      metrics: {
        revenueLakhs: null,
        profitLakhs: null,
        netProfitMarginPercent: null,
        calculationStatus: 'not_available',
      },
      supportingFilingIds: [],
      evidenceIds: missingEvIds,
      reliabilityQualification: 'low',
      reliabilityNote: 'Evidence record explicitly indicates missing filing; no figures fabricated.',
      dataQualityLimitations: [
        `FY ${missingYear} is absent from the available dataset; intervening performance is unknown.`,
      ],
    });
  }

  const allObservations = [
    ...revenueTrends,
    ...profitMovements,
    ...profitabilityAndMargins,
    ...recoveryAndDeterioration,
    ...missingYearEffects,
  ];

  return {
    revenueTrends,
    profitMovements,
    profitabilityAndMargins,
    recoveryAndDeterioration,
    missingYearEffects,
    allObservations,
  };
}
