import type {
  FinancialRiskAssessmentOutput,
  FinancialRiskInput,
  RiskAggregationConfig,
} from '../types/financialRisk.types.ts';
import {
  assessDataReliabilityRisk,
  assessReportingDisclosureRisk,
} from '../utils/dataReliabilityUtils.ts';
import {
  assessPerformanceDeteriorationRisk,
  buildDeteriorationEvents,
  identifyDistressIndicators,
} from '../utils/financialDistressUtils.ts';
import { assessProfitabilityRisk } from '../utils/profitabilityRiskUtils.ts';
import { assessRevenueStabilityRisk } from '../utils/revenueRiskUtils.ts';
import {
  aggregateRiskAssessments,
  DEFAULT_RISK_AGGREGATION_CONFIG,
} from '../utils/riskAggregationUtils.ts';
import { buildCompanyAssessment } from './companyAssessmentService.ts';

export const RISK_METHODOLOGY_VERSION = '1.0.0-m3';

export interface GenerateFinancialRiskOptions {
  generatedAt?: string;
  aggregationConfig?: RiskAggregationConfig;
  sourcePaths?: {
    financialSummary?: string;
    qualityReport?: string;
    financialIntelligence?: string;
  };
}

/**
 * Pure, deterministic M3 Financial Risk Intelligence & Company Assessment orchestrator.
 * Consumes existing M1 and M2 outputs directly without recalculating M2 metrics or
 * modifying any upstream files.
 */
export function generateFinancialRiskAssessment(
  input: FinancialRiskInput,
  options: GenerateFinancialRiskOptions = {},
): FinancialRiskAssessmentOutput {
  const { financialSummary, qualityReport, financialIntelligence } = input;
  const config = options.aggregationConfig ?? DEFAULT_RISK_AGGREGATION_CONFIG;

  const profitability = assessProfitabilityRisk(financialIntelligence);
  const revenue_stability = assessRevenueStabilityRisk(financialIntelligence);
  const deteriorationEvents = buildDeteriorationEvents(financialIntelligence);
  const performance_deterioration = assessPerformanceDeteriorationRisk(
    financialIntelligence,
    deteriorationEvents,
  );
  const { indicators: riskIndicators, assessment: financial_distress } =
    identifyDistressIndicators(financialIntelligence, deteriorationEvents);
  const data_reliability = assessDataReliabilityRisk(qualityReport, financialIntelligence);
  const reporting_disclosure = assessReportingDisclosureRisk(
    qualityReport,
    financialIntelligence,
  );

  const riskAssessments = {
    profitability,
    revenue_stability,
    performance_deterioration,
    financial_distress,
    data_reliability,
    reporting_disclosure,
  };

  const overallRiskAssessment = aggregateRiskAssessments(
    riskAssessments,
    riskIndicators,
    deteriorationEvents,
    config,
  );

  const { strengths, weaknesses, health, evidenceReferences, limitations } =
    buildCompanyAssessment(
      input,
      overallRiskAssessment,
      riskIndicators,
      deteriorationEvents,
    );

  return {
    metadata: {
      company: financialSummary.metadata.company,
      milestone: 'M3',
      assessmentMethodologyVersion: RISK_METHODOLOGY_VERSION,
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      sourceOutputs: {
        financialSummary:
          options.sourcePaths?.financialSummary ?? 'src/data/processed/financial-summary.json',
        qualityReport:
          options.sourcePaths?.qualityReport ?? 'reports/data-quality-report.json',
        financialIntelligence:
          options.sourcePaths?.financialIntelligence ??
          'src/data/processed/financial-intelligence.json',
      },
      currency: 'INR',
      unit: 'lakhs',
    },
    riskAssessments,
    riskIndicators,
    deteriorationEvents,
    financialStrengths: strengths,
    financialWeaknesses: weaknesses,
    overallRiskAssessment,
    companyFinancialHealth: health,
    evidenceReferences,
    limitations,
  };
}
