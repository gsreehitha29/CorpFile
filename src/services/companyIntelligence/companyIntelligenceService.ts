import type {
  CompanyIntelligenceInput,
  CompanyIntelligenceReport,
  FinancialOverview,
  ReportSection,
} from './companyIntelligence.types.ts';
import { buildDataReliabilityNarrative } from './dataReliabilityNarrativeService.ts';
import { buildEvidenceRegistry } from './evidenceTraceabilityService.ts';
import { buildExecutiveSummary } from './executiveSummaryService.ts';
import { buildFinancialPerformanceNarrative } from './financialNarrativeService.ts';
import { buildRiskNarrative } from './riskExplanationService.ts';

export const M4_REPORT_VERSION = '1.0.0-m4';

export interface GenerateCompanyReportOptions {
  generatedAt?: string;
  sourceOutputs?: Partial<CompanyIntelligenceReport['reportMetadata']['sourceOutputs']>;
}

/**
 * Pure, deterministic M4 report assembler combining M1, M2, and M3 outputs
 * into an evidence-backed, explainable Company Intelligence Report.
 * Does NOT recalculate financial metrics or M3 risk scores, and does NOT use an LLM.
 */
export function generateCompanyIntelligenceReport(
  input: CompanyIntelligenceInput,
  options: GenerateCompanyReportOptions = {},
): CompanyIntelligenceReport {
  const {
    normalizedFilings,
    financialSummary,
    qualityReport,
    financialIntelligence,
    riskAssessment,
  } = input;

  const registry = buildEvidenceRegistry(
    normalizedFilings,
    financialIntelligence,
    qualityReport,
  );

  const performanceNarrative = buildFinancialPerformanceNarrative(
    financialIntelligence,
    riskAssessment,
    registry,
  );

  const riskNarrative = buildRiskNarrative(riskAssessment, registry);

  const dataReliability = buildDataReliabilityNarrative(
    qualityReport,
    financialIntelligence,
    riskAssessment,
  );

  const executiveSummary = buildExecutiveSummary(
    financialIntelligence,
    riskAssessment,
    dataReliability,
    registry,
  );

  const summaryByYear = new Map(
    financialSummary.summary.map((s) => [s.financialYear, s]),
  );

  const financialOverview: FinancialOverview = {
    currency: 'INR',
    normalizedUnit: 'lakhs',
    totalCanonicalFilings: normalizedFilings.metadata.canonicalRecordCount,
    totalFinancialFilings: normalizedFilings.metadata.financialRecordCount,
    totalNonFinancialFilings: normalizedFilings.metadata.nonFinancialRecordCount,
    primaryAccountsYears: [...financialSummary.coverage.presentYears],
    missingAccountsYears: [...financialSummary.coverage.missingYears],
    yearlySnapshot: financialIntelligence.financialMetrics.map((m) => {
      const sumRec = summaryByYear.get(m.financialYear);
      return {
        financialYear: m.financialYear,
        filingId: m.sourceFilingId,
        originalUnit: sumRec?.originalFinancialUnit ?? null,
        revenueLakhs: m.revenueLakhs,
        profitLakhs: m.profitLakhs,
        netProfitMarginPercent: m.netProfitMarginPercent,
        calculationStatus: m.calculationStatus,
        m1IssueIds: [...m.relatedIssueIds],
      };
    }),
  };

  const dataLimitations = [
    ...dataReliability.missingFinancialYears.map(
      (m) => `${m.m1IssueId ?? 'MISSING'}: ${m.explanation}`,
    ),
    ...dataReliability.unresolvedUnitAnomalies.map(
      (u) => `${u.m1IssueId}: ${u.explanation}`,
    ),
    ...dataReliability.chronologyAnomalies.map(
      (c) => `${c.m1IssueId}: ${c.explanation}`,
    ),
    ...dataReliability.revisedAndSupersededFilings.map(
      (r) => `${r.m1IssueId ?? 'REVISED'}: ${r.explanation}`,
    ),
  ];

  const methodologyLimitations = [
    'All report text is generated using deterministic rule-based templates with zero LLM involvement.',
    'M4 performs no independent metric or risk-score recalculation; all numerical metrics originate from M1/M2 and all risk classifications and scores originate from M3.',
    'Evidence references cite normalized filing records from M1/M2 JSON outputs; no page numbers, filing sections, or verbatim document excerpts exist in the source dataset.',
  ];

  const scopeRestrictions = [
    'No balance-sheet debt, liquidity, working-capital, or cash-flow filings are present in the dataset.',
    'No predictive credit scoring, probability of default, insolvency prediction, fraud allegation, peer benchmarking, or lending/investment recommendations are made.',
    'Dataset represents a synthetic company created for analytical development.',
  ];

  const conclusionDisclaimer =
    'This report summarizes historical evidence from normalized corporate filings and deterministic M1–M3 analyses. It does not constitute lending, investment, credit approval, legal, or business advice.';

  const reportSections: ReportSection[] = [
    {
      sectionNumber: 1,
      sectionId: 'executive-summary',
      title: 'Executive Summary',
      summary: executiveSummary.summaryText,
      contentItems: [
        ...executiveSummary.majorPositiveObservations.map((s) => `Positive: ${s}`),
        ...executiveSummary.majorNegativeObservations.map((s) => `Negative: ${s}`),
        ...executiveSummary.importantDataReliabilityWarnings.map(
          (w) => `Reliability warning: ${w}`,
        ),
      ],
      relatedObservationIds: [],
      relatedEvidenceIds: executiveSummary.keyEvidenceIds,
      limitations: executiveSummary.importantDataReliabilityWarnings,
    },
    {
      sectionNumber: 2,
      sectionId: 'company-financial-overview',
      title: 'Company Financial Overview',
      summary: `${financialOverview.totalCanonicalFilings} canonical filings (${financialOverview.totalFinancialFilings} financial, ${financialOverview.totalNonFinancialFilings} non-financial) spanning ${executiveSummary.reportingPeriodCovered}.`,
      contentItems: financialOverview.yearlySnapshot.map((y) =>
        y.filingId === null
          ? `FY ${y.financialYear}: MISSING (no Accounts filing; not zero)`
          : `FY ${y.financialYear} (${y.filingId}, unit: ${y.originalUnit}): Revenue ${y.revenueLakhs} L, Profit ${y.profitLakhs} L, Margin ${y.netProfitMarginPercent?.toFixed(2) ?? 'N/A'}% [${y.calculationStatus}]`,
      ),
      relatedObservationIds: [],
      relatedEvidenceIds: executiveSummary.keyEvidenceIds,
      limitations:
        financialOverview.missingAccountsYears.length > 0
          ? [`Missing Accounts year(s): ${financialOverview.missingAccountsYears.join(', ')}.`]
          : [],
    },
    {
      sectionNumber: 3,
      sectionId: 'revenue-performance',
      title: 'Revenue Performance',
      summary: riskNarrative.categories.find((c) => c.category === 'revenue_stability')?.whyAssigned ?? '',
      contentItems: performanceNarrative.revenueTrends.map(
        (o) => `${o.title}: ${o.observation} ${o.explanation}`,
      ),
      relatedObservationIds: performanceNarrative.revenueTrends.map((o) => o.observationId),
      relatedEvidenceIds: [
        ...new Set(performanceNarrative.revenueTrends.flatMap((o) => o.evidenceIds)),
      ],
      limitations: riskAssessment.riskAssessments.revenue_stability.limitations,
    },
    {
      sectionNumber: 4,
      sectionId: 'profitability-analysis',
      title: 'Profitability Analysis',
      summary: riskNarrative.categories.find((c) => c.category === 'profitability')?.whyAssigned ?? '',
      contentItems: [
        ...performanceNarrative.profitMovements.map(
          (o) => `${o.title}: ${o.observation} ${o.explanation}`,
        ),
        ...performanceNarrative.profitabilityAndMargins.map(
          (o) => `${o.title}: ${o.observation}`,
        ),
      ],
      relatedObservationIds: [
        ...performanceNarrative.profitMovements.map((o) => o.observationId),
        ...performanceNarrative.profitabilityAndMargins.map((o) => o.observationId),
      ],
      relatedEvidenceIds: [
        ...new Set([
          ...performanceNarrative.profitMovements.flatMap((o) => o.evidenceIds),
          ...performanceNarrative.profitabilityAndMargins.flatMap((o) => o.evidenceIds),
        ]),
      ],
      limitations: riskAssessment.riskAssessments.profitability.limitations,
    },
    {
      sectionNumber: 5,
      sectionId: 'financial-trend-observations',
      title: 'Financial Trend Observations',
      summary: `M2 overall trend classification: "${financialIntelligence.financialTrends.overallClassification}". ${financialIntelligence.financialTrends.classificationBasis}`,
      contentItems: [
        ...performanceNarrative.recoveryAndDeterioration.map(
          (o) => `${o.title}: ${o.observation}`,
        ),
        ...performanceNarrative.missingYearEffects.map(
          (o) => `${o.title}: ${o.observation} ${o.explanation}`,
        ),
      ],
      relatedObservationIds: [
        ...performanceNarrative.recoveryAndDeterioration.map((o) => o.observationId),
        ...performanceNarrative.missingYearEffects.map((o) => o.observationId),
      ],
      relatedEvidenceIds: [
        ...new Set([
          ...performanceNarrative.recoveryAndDeterioration.flatMap((o) => o.evidenceIds),
          ...performanceNarrative.missingYearEffects.flatMap((o) => o.evidenceIds),
        ]),
      ],
      limitations:
        financialIntelligence.financialTrends.missingYearsBreakingSequences.length > 0
          ? [
              `Consecutive sequences broken by missing FY: ${financialIntelligence.financialTrends.missingYearsBreakingSequences.join(', ')}.`,
            ]
          : [],
    },
    {
      sectionNumber: 6,
      sectionId: 'financial-risk-assessment',
      title: 'Financial Risk Assessment',
      summary: `Overall M3 risk classification: "${riskNarrative.overallRiskClassification}" (composite score: ${riskNarrative.compositeScoreFromM3?.toFixed(2) ?? 'N/A'}/100).`,
      contentItems: [
        riskNarrative.overallExplanationFromM3,
        ...riskNarrative.categories.map(
          (c) =>
            `${c.category}: ${c.classification} (score: ${c.ordinalScoreFromM3 ?? 'N/A'}, weight: ${c.effectiveWeightFromM3 !== null ? `${(c.effectiveWeightFromM3 * 100).toFixed(1)}%` : 'N/A'}) — ${c.whyAssigned}`,
        ),
      ],
      relatedObservationIds: [],
      relatedEvidenceIds: [
        ...new Set(riskNarrative.categories.flatMap((c) => c.supportingEvidenceIds)),
      ],
      limitations: riskAssessment.overallRiskAssessment.limitations,
    },
    {
      sectionNumber: 7,
      sectionId: 'financial-distress-indicators',
      title: 'Financial Distress Indicators',
      summary: `${riskNarrative.distressIndicators.length} observable warning indicator(s) reported by M3. Indicators are not proof of insolvency, default, or business failure.`,
      contentItems: riskNarrative.distressIndicators.map(
        (i) => `${i.indicatorId} (${i.severity}): ${i.indicatorName} — ${i.explanation} Caveat: ${i.caveat}`,
      ),
      relatedObservationIds: [],
      relatedEvidenceIds: [
        ...new Set(riskNarrative.distressIndicators.flatMap((i) => i.supportingEvidenceIds)),
      ],
      limitations: riskAssessment.riskAssessments.financial_distress.limitations,
    },
    {
      sectionNumber: 8,
      sectionId: 'data-reliability-and-reporting-limitations',
      title: 'Data Reliability and Reporting Limitations',
      summary: dataReliability.summary,
      contentItems: dataLimitations,
      relatedObservationIds: performanceNarrative.missingYearEffects.map((o) => o.observationId),
      relatedEvidenceIds: registry.references
        .filter(
          (r) =>
            r.evidenceRole === 'contextual' ||
            r.evidenceRole === 'quality_flagged' ||
            r.evidenceRole === 'contradicting',
        )
        .map((r) => r.evidenceId),
      limitations: dataLimitations,
    },
    {
      sectionNumber: 9,
      sectionId: 'filing-level-evidence-references',
      title: 'Filing-Level Evidence References',
      summary: `${registry.references.length} filing-level evidence reference(s) mapped directly to actual M1/M2 records, explicitly distinguishing source_reported filing values from derived_from_m2 metrics. No fabricated page-level citations are included.`,
      contentItems: registry.references.map((r) => {
        const valueLabel =
          r.valueOrigin === 'derived_from_m2'
            ? `derived_from_m2=${r.derivedValue ?? 'null'}`
            : r.valueOrigin === 'source_reported'
              ? `source_reported=${r.reportedValue ?? 'null'}`
              : 'missing=null';
        return `${r.evidenceId} [${r.evidenceRole} | ${r.valueOrigin}] FY ${r.financialYear ?? 'N/A'} | ${r.filingId ?? 'MISSING'} (${r.filingType ?? 'N/A'}) | ${r.metricOrFieldName}: ${valueLabel} ${r.unit ?? ''} | ${r.sourceRecordReference}`;
      }),
      relatedObservationIds: [],
      relatedEvidenceIds: registry.references.map((r) => r.evidenceId),
      limitations: [
        'All citations resolve to normalized filing records rather than page numbers or filing excerpts.',
        'Net profit margin references are explicitly labeled derived_from_m2 and are not directly reported by source filings.',
      ],
    },
    {
      sectionNumber: 10,
      sectionId: 'conclusion-and-assessment-limitations',
      title: 'Conclusion and Assessment Limitations',
      summary: riskAssessment.companyFinancialHealth.summary,
      contentItems: [...methodologyLimitations, ...scopeRestrictions, conclusionDisclaimer],
      relatedObservationIds: [],
      relatedEvidenceIds: executiveSummary.keyEvidenceIds,
      limitations: [...dataLimitations, ...methodologyLimitations, ...scopeRestrictions],
    },
  ];

  return {
    company: {
      name: normalizedFilings.metadata.company,
      sourceNote: normalizedFilings.metadata.sourceNote,
      reportingPeriod: executiveSummary.reportingPeriodCovered,
      currency: 'INR',
      normalizedUnit: 'lakhs',
    },
    reportMetadata: {
      milestone: 'M4',
      reportVersion: M4_REPORT_VERSION,
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      deterministicEngine: true,
      usesLlm: false,
      sourceOutputs: {
        normalizedFilings:
          options.sourceOutputs?.normalizedFilings ??
          'src/data/processed/normalized-filings.json',
        financialSummary:
          options.sourceOutputs?.financialSummary ??
          'src/data/processed/financial-summary.json',
        qualityReport:
          options.sourceOutputs?.qualityReport ?? 'reports/data-quality-report.json',
        financialIntelligence:
          options.sourceOutputs?.financialIntelligence ??
          'src/data/processed/financial-intelligence.json',
        riskAssessment:
          options.sourceOutputs?.riskAssessment ??
          'src/data/processed/financial-risk-assessment.json',
      },
      citationDisclaimer:
        'Evidence citations point to normalized M1/M2 JSON filing records. No page numbers, section headers, or verbatim source excerpts are available in the source dataset.',
    },
    executiveSummary,
    financialOverview,
    performanceNarrative,
    riskNarrative,
    dataReliability,
    evidenceReferences: registry.references,
    reportSections,
    assessmentLimitations: {
      dataLimitations,
      methodologyLimitations,
      scopeRestrictions,
      conclusionDisclaimer,
    },
  };
}
