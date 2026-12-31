import type {
  AssessmentPoint,
  CompanyFinancialHealth,
  DeteriorationEvent,
  EvidenceReference,
  FinancialHealthClassification,
  FinancialRiskInput,
  OverallRiskAssessment,
  RiskIndicator,
  RiskLimitation,
} from '../types/financialRisk.types.ts';

function nextIdFactory(prefix: string) {
  let count = 1;
  return () => `${prefix}-${String(count++).padStart(3, '0')}`;
}

/**
 * Identify evidence-backed financial strengths and weaknesses without making
 * investment, lending, creditworthiness, or future-profitability claims.
 */
export function buildCompanyAssessment(
  input: FinancialRiskInput,
  overallRisk: OverallRiskAssessment,
  indicators: readonly RiskIndicator[],
  deteriorationEvents: readonly DeteriorationEvent[],
): {
  strengths: AssessmentPoint[];
  weaknesses: AssessmentPoint[];
  health: CompanyFinancialHealth;
  evidenceReferences: EvidenceReference[];
  limitations: RiskLimitation[];
} {
  const { financialSummary, qualityReport, financialIntelligence } = input;
  const nextStrengthId = nextIdFactory('ST');
  const nextWeaknessId = nextIdFactory('WK');
  const nextRefId = nextIdFactory('EV');
  const nextLimId = nextIdFactory('LM');

  const strengths: AssessmentPoint[] = [];
  const weaknesses: AssessmentPoint[] = [];
  const evidenceReferences: EvidenceReference[] = [];
  const limitations: RiskLimitation[] = [];

  const presentMetrics = financialIntelligence.financialMetrics.filter(
    (m) => !m.isMissingPeriod,
  );
  const reliableProfitYears = presentMetrics.filter(
    (m) => m.profitLakhs !== null && m.profitLakhs > 0 && m.relatedIssueIds.length === 0,
  );
  const allProfitYears = presentMetrics.filter(
    (m) => m.profitLakhs !== null && m.profitLakhs > 0,
  );
  const lossYears = presentMetrics.filter((m) => m.isLossYear === true);
  const reliableRevGrowthYears = financialIntelligence.revenueGrowth.filter(
    (g) => g.calculationStatus === 'calculated' && g.classification === 'growth',
  );
  const consecutiveRecoveries = deteriorationEvents.filter(
    (e) => e.eventType === 'loss_to_profit_recovery' && e.evidenceReliability === 'high',
  );
  const moderateOrHighMargins = financialIntelligence.profitMargins.filter(
    (m) =>
      (m.classification === 'moderate_margin' || m.classification === 'high_margin') &&
      m.calculationStatus === 'calculated',
  );

  // ---- STRENGTHS ----
  if (reliableProfitYears.length > 0) {
    strengths.push({
      pointId: nextStrengthId(),
      title: 'Consistent profitability across majority of reliable years',
      description: `Company reported positive net profit in ${allProfitYears.length} of ${presentMetrics.length} available financial years (${reliableProfitYears.length} free of unresolved data-quality warnings).`,
      financialYears: reliableProfitYears.map((m) => m.financialYear),
      sourceFilingIds: reliableProfitYears
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      m1IssueIds: [],
      m2MetricRefs: reliableProfitYears.map((m) => `financialMetrics[${m.financialYear}].profitLakhs`),
      evidenceReliability: 'high',
    });
  }

  if (reliableRevGrowthYears.length > 0) {
    strengths.push({
      pointId: nextStrengthId(),
      title: 'Positive revenue expansion in reliable consecutive comparisons',
      description: `Reliable YoY revenue growth occurred in ${reliableRevGrowthYears.length} period(s): ${reliableRevGrowthYears.map((g) => `FY ${g.financialYear} (+${g.growthPercentage!.toFixed(2)}%)`).join(', ')}.`,
      financialYears: reliableRevGrowthYears.map((g) => g.financialYear),
      sourceFilingIds: [
        ...new Set(
          reliableRevGrowthYears
            .flatMap((g) => [g.previousFilingId, g.currentFilingId])
            .filter((id): id is string => id !== null),
        ),
      ],
      m1IssueIds: [],
      m2MetricRefs: reliableRevGrowthYears.map((g) => `revenueGrowth[${g.financialYear}]`),
      evidenceReliability: 'high',
    });
  }

  if (moderateOrHighMargins.length >= 2) {
    strengths.push({
      pointId: nextStrengthId(),
      title: 'Recurring moderate net profit margins (reliable periods)',
      description: `Recorded moderate (5%–<15%) or higher net profit margins in ${moderateOrHighMargins.length} reliable year(s): ${moderateOrHighMargins.map((m) => `FY ${m.financialYear} (${m.netProfitMarginPercent?.toFixed(2)}%)`).join(', ')}.`,
      financialYears: moderateOrHighMargins.map((m) => m.financialYear),
      sourceFilingIds: moderateOrHighMargins
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      m1IssueIds: [],
      m2MetricRefs: moderateOrHighMargins.map((m) => `profitMargins[${m.financialYear}]`),
      evidenceReliability: 'high',
    });
  }

  if (consecutiveRecoveries.length > 0) {
    strengths.push({
      pointId: nextStrengthId(),
      title: 'Evidence of prior consecutive-year recovery after loss',
      description: `Recovered to positive profit immediately after a loss year in: ${consecutiveRecoveries.map((r) => `FY ${r.financialYear}`).join(', ')}. Note that a single-year recovery does not alone establish permanent stability.`,
      financialYears: consecutiveRecoveries.map((r) => r.financialYear),
      sourceFilingIds: [...new Set(consecutiveRecoveries.flatMap((r) => r.sourceFilingIds))],
      m1IssueIds: [],
      m2MetricRefs: consecutiveRecoveries.map((r) => `profitGrowth[${r.financialYear}]`),
      evidenceReliability: 'high',
    });
  }

  // ---- WEAKNESSES ----
  if (lossYears.length > 0) {
    weaknesses.push({
      pointId: nextWeaknessId(),
      title: 'Historical net loss years',
      description: `Recorded valid net losses in ${lossYears.length} financial year(s): ${lossYears.map((m) => `FY ${m.financialYear} (${m.profitLakhs} lakhs)`).join(', ')}.`,
      financialYears: lossYears.map((m) => m.financialYear),
      sourceFilingIds: lossYears
        .map((m) => m.sourceFilingId)
        .filter((id): id is string => id !== null),
      m1IssueIds: [],
      m2MetricRefs: lossYears.map((m) => `financialMetrics[${m.financialYear}].profitLakhs`),
      evidenceReliability: 'high',
    });
  }

  const reliableDeteriorations = deteriorationEvents.filter(
    (e) => e.eventType !== 'loss_to_profit_recovery' && e.evidenceReliability === 'high',
  );
  if (reliableDeteriorations.length > 0) {
    weaknesses.push({
      pointId: nextWeaknessId(),
      title: 'Historical profitability and revenue deterioration episodes',
      description: `Observed reliable deterioration events across ${[...new Set(reliableDeteriorations.map((e) => e.financialYear))].join(', ')} (${reliableDeteriorations.map((e) => e.eventType).join(', ')}).`,
      financialYears: [...new Set(reliableDeteriorations.map((e) => e.financialYear))].sort(),
      sourceFilingIds: [...new Set(reliableDeteriorations.flatMap((e) => e.sourceFilingIds))],
      m1IssueIds: [],
      m2MetricRefs: reliableDeteriorations.map((e) => `deteriorationEvents[${e.eventId}]`),
      evidenceReliability: 'high',
    });
  }

  if (financialSummary.coverage.missingYears.length > 0) {
    const missingIssue = qualityReport.issues.all.find(
      (i) => i.category === 'missing_financial_year',
    );
    weaknesses.push({
      pointId: nextWeaknessId(),
      title: 'Incomplete reporting period coverage',
      description: `No Accounts filing is present for FY ${financialSummary.coverage.missingYears.join(', ')}, creating a gap in consecutive multi-year visibility.`,
      financialYears: [...financialSummary.coverage.missingYears],
      sourceFilingIds: [],
      m1IssueIds: missingIssue ? [missingIssue.issueId] : [],
      m2MetricRefs: financialSummary.coverage.missingYears.map((y) => `financialMetrics[${y}]`),
      evidenceReliability: 'high',
    });
  }

  const unresolvedUnitIssues = qualityReport.issueBreakdownByStatus.unresolved.filter(
    (i) => i.category === 'unit_anomaly' || i.category === 'missing_unit',
  );
  for (const unitIssue of unresolvedUnitIssues) {
    weaknesses.push({
      pointId: nextWeaknessId(),
      title: `Unresolved financial unit anomaly (${unitIssue.issueId})`,
      description: `Filing ${unitIssue.affectedFilingIds.join(', ')} (FY ${unitIssue.financialYear ?? 'unknown'}) carries unresolved unit anomaly ${unitIssue.issueId}, reducing reliability of YoY growth comparisons involving that period.`,
      financialYears: unitIssue.financialYear ? [unitIssue.financialYear] : [],
      sourceFilingIds: [...unitIssue.affectedFilingIds],
      m1IssueIds: [unitIssue.issueId],
      m2MetricRefs: unitIssue.financialYear
        ? [`revenueGrowth[${unitIssue.financialYear}]`, `profitGrowth[${unitIssue.financialYear}]`]
        : [],
      evidenceReliability: 'low',
    });
  }

  // ---- LIMITATIONS ----
  for (const missingYear of financialSummary.coverage.missingYears) {
    const issue = qualityReport.issues.all.find(
      (i) => i.category === 'missing_financial_year' && i.financialYear === missingYear,
    );
    limitations.push({
      limitationId: nextLimId(),
      category: 'missing_financial_year',
      affectedFinancialYears: [missingYear],
      affectedFilingIds: [],
      relatedM1IssueId: issue?.issueId ?? null,
      description: `No Accounts filing is present for FY ${missingYear}. Never treated as zero; values were not fabricated or interpolated.`,
      impactOnAssessment: 'Breaks consecutive-year YoY growth, profit-recovery, and loss-streak evaluations spanning this gap.',
    });
  }

  for (const issue of qualityReport.issueBreakdownByStatus.unresolved) {
    if (issue.category === 'missing_financial_year') continue;
    const category: RiskLimitation['category'] =
      issue.category === 'unit_anomaly'
        ? 'unit_anomaly'
        : issue.category === 'chronology_anomaly'
          ? 'chronology_anomaly'
          : 'missing_disclosure';
    limitations.push({
      limitationId: nextLimId(),
      category,
      affectedFinancialYears: issue.financialYear ? [issue.financialYear] : [],
      affectedFilingIds: [...issue.affectedFilingIds],
      relatedM1IssueId: issue.issueId,
      description: `${issue.issueId} (${issue.category}): ${issue.description}`,
      impactOnAssessment:
        category === 'unit_anomaly'
          ? 'Causes extreme mathematical YoY swings in the affected period and following period; those movements cannot be interpreted as confirmed operational performance.'
          : category === 'chronology_anomaly'
            ? 'Indicates an observed filing-date inconsistency on loan records; filing dates may not reflect actual transaction dates and do not prove wrongdoing.'
            : 'Requires source document verification before high-confidence interpretation.',
    });
  }

  for (const rev of qualityReport.revisions.groups) {
    const revIssue = qualityReport.issues.all.find(
      (i) => i.category === 'revised_filing' && i.financialYear === rev.financialYear,
    );
    limitations.push({
      limitationId: nextLimId(),
      category: 'revised_filing',
      affectedFinancialYears: [rev.financialYear],
      affectedFilingIds: rev.filingIds,
      relatedM1IssueId: revIssue?.issueId ?? null,
      description: rev.reason,
      impactOnAssessment: `Only primary filing ${rev.primaryFilingId ?? 'none'} is used in M2/M3 calculations; superseded filing(s) (${rev.supersededFilingIds.join(', ') || 'none'}) are never double-counted.`,
    });
  }

  for (const dup of qualityReport.duplicates.exactDuplicates) {
    const dupIssue = qualityReport.issues.all.find(
      (i) => i.category === 'duplicate_exact' && i.affectedFilingIds.includes(dup.filingId),
    );
    limitations.push({
      limitationId: nextLimId(),
      category: 'duplicate_filing',
      affectedFinancialYears: dupIssue?.financialYear ? [dupIssue.financialYear] : [],
      affectedFilingIds: [dup.filingId],
      relatedM1IssueId: dupIssue?.issueId ?? null,
      description: `Exact duplicate filing ID ${dup.filingId} was resolved in M1; only one canonical record enters M2/M3.`,
      impactOnAssessment: 'No double-counting impact on financial calculations.',
    });
  }

  limitations.push({
    limitationId: nextLimId(),
    category: 'methodology_scope',
    affectedFinancialYears: [],
    affectedFilingIds: [],
    relatedM1IssueId: null,
    description:
      'Assessment relies solely on historical Accounts revenue/profit and corporate filing metadata. Balance-sheet debt, liquidity, cash-flow, tax, and industry peer data are unavailable.',
    impactOnAssessment:
      'Prevents evaluation of solvency, default probability, creditworthiness, or investment attractiveness.',
  });

  // ---- EVIDENCE REFERENCES ----
  for (const pt of [...strengths, ...weaknesses]) {
    evidenceReferences.push({
      referenceId: nextRefId(),
      statement: pt.title,
      financialYears: [...pt.financialYears],
      filingIds: [...pt.sourceFilingIds],
      m2MetricRefs: [...pt.m2MetricRefs],
      m1IssueIds: [...pt.m1IssueIds],
      anomalyIds: [],
      reliability: pt.evidenceReliability,
    });
  }
  for (const ind of indicators) {
    evidenceReferences.push({
      referenceId: nextRefId(),
      statement: ind.indicatorName,
      financialYears: [...ind.relatedFinancialYears],
      filingIds: [...ind.sourceFilingIds],
      m2MetricRefs: [],
      m1IssueIds: [...ind.relatedM1IssueIds],
      anomalyIds: [...ind.relatedAnomalyIds],
      reliability: ind.relatedM1IssueIds.length > 0 ? 'low' : 'high',
    });
  }

  // ---- OVERALL HEALTH CLASSIFICATION ----
  let healthLevel: FinancialHealthClassification;
  if (overallRisk.overallRiskClassification === 'insufficient_data' || presentMetrics.length < 2) {
    healthLevel = 'insufficient_data';
  } else if (overallRisk.overallRiskClassification === 'low' && weaknesses.length <= 1) {
    healthLevel = 'strong';
  } else if (overallRisk.overallRiskClassification === 'low') {
    healthLevel = 'moderate';
  } else if (overallRisk.overallRiskClassification === 'moderate') {
    healthLevel =
      strengths.length > 0 && weaknesses.length > 0 ? 'mixed_with_concerns' : 'moderate';
  } else {
    healthLevel = 'weak';
  }

  const majorConcerns: string[] = [];
  if (lossYears.length > 0) {
    majorConcerns.push(
      `Historical valid net losses occurred in FY ${lossYears.map((m) => m.financialYear).join(', ')}.`,
    );
  }
  if (financialSummary.coverage.missingYears.length > 0) {
    majorConcerns.push(
      `Missing Accounts filing for FY ${financialSummary.coverage.missingYears.join(', ')} limits full historical continuity.`,
    );
  }
  for (const issue of unresolvedUnitIssues) {
    majorConcerns.push(
      `Unresolved unit anomaly ${issue.issueId} (${issue.affectedFilingIds.join(', ')}, FY ${issue.financialYear}) prevents treating FY ${issue.financialYear} and subsequent YoY swings as confirmed business performance.`,
    );
  }
  const chronIssues = qualityReport.issueBreakdownByStatus.unresolved.filter(
    (i) => i.category === 'chronology_anomaly',
  );
  for (const ci of chronIssues) {
    majorConcerns.push(
      `Loan chronology inconsistency ${ci.issueId} (${ci.affectedFilingIds.join(', ')}) requires source-date clarification (not evidence of misconduct).`,
    );
  }

  const summary =
    healthLevel === 'insufficient_data'
      ? `Insufficient data to assign a financial health classification for ${financialSummary.metadata.company}.`
      : `Based strictly on available historical Accounts filings (${presentMetrics.length}/${financialSummary.coverage.expectedYears.length} expected years), ${financialSummary.metadata.company} exhibits a "${healthLevel}" financial health profile with overall risk classification "${overallRisk.overallRiskClassification}". Observed strengths include profitability in ${allProfitYears.length} of ${presentMetrics.length} reported years and positive revenue growth in reliable consecutive periods, balanced against historical non-consecutive losses and unresolved data-quality/reporting limitations.`;

  return {
    strengths,
    weaknesses,
    health: {
      financialHealthClassification: healthLevel,
      summary,
      strengths,
      weaknesses,
      majorConcerns,
      supportingEvidence: evidenceReferences.map(
        (ref) =>
          `${ref.referenceId}: ${ref.statement} (FY: ${ref.financialYears.join(', ') || 'N/A'}; filings: ${ref.filingIds.join(', ') || 'N/A'}; M1 issues: ${ref.m1IssueIds.join(', ') || 'none'}).`,
      ),
      disclaimer:
        'Evidence-based analytical assessment derived solely from historical synthetic filings. It is not an investment, lending, credit, or legal opinion, and makes no claims regarding probability of default, insolvency, or fraud.',
    },
    evidenceReferences,
    limitations,
  };
}
