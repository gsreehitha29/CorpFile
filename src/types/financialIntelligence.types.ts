import type { FinancialYearCoverage, FinancialSummaryOutput } from './financial.types.ts';
import type { DataQualityReport } from './quality.types.ts';

/** Input contract for the M2 Financial Intelligence Engine (consumes M1 outputs directly). */
export interface FinancialIntelligenceInput {
  financialSummary: FinancialSummaryOutput;
  qualityReport: DataQualityReport;
}

/** Explicit calculation status distinguishing valid math, missing data, and quality warnings. */
export type CalculationStatus =
  | 'calculated'
  | 'not_available'
  | 'not_comparable'
  | 'affected_by_data_quality_issue';

/** Configurable analytical thresholds (defaults, not statutory or universal standards). */
export interface FinancialIntelligenceConfig {
  /** Net profit margin bands in percent. */
  marginThresholds: {
    lowUpperExclusive: number; // default: 5  (0% <= margin < 5%)
    moderateUpperExclusive: number; // default: 15 (5% <= margin < 15%)
  };
  /** Minimum YoY % change considered non-stable for trend classification. */
  stabilityTolerancePercent: number; // default: 5
  /** Thresholds for overall revenue trend classification (end-to-end % change). */
  overallTrendThresholds: {
    strongGrowthPercent: number; // default: 50
    moderateGrowthPercent: number; // default: 10
    decliningPercent: number; // default: -10
    /** Ratio of direction flips or anomalous periods triggering `volatile`. */
    volatilityDirectionChangeRatio: number; // default: 0.5
  };
  /** Thresholds for financial anomaly detection. */
  anomalyThresholds: {
    revenueDeclinePercent: number; // default: -30
    revenueIncreasePercent: number; // default: 150
    profitDeclinePercent: number; // default: -40
    profitIncreasePercent: number; // default: 150
    marginShiftPercentagePoints: number; // default: 10
  };
}

/** Reusable base metadata on every derived financial metric. */
export interface FinancialMetricEntry {
  financialYear: string;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  netProfitMarginPercent: number | null;
  unit: 'lakhs';
  currency: 'INR';
  calculationStatus: CalculationStatus;
  sourceFilingId: string | null;
  isMissingPeriod: boolean;
  isLossYear: boolean | null;
  relatedIssueIds: string[];
  reliabilityWarning: string | null;
}

export type RevenueGrowthClassification =
  | 'growth'
  | 'decline'
  | 'no_change'
  | 'not_comparable';

export interface RevenueGrowthRecord {
  financialYear: string;
  previousFinancialYear: string | null;
  previousRevenueLakhs: number | null;
  currentRevenueLakhs: number | null;
  absoluteChangeLakhs: number | null;
  growthPercentage: number | null;
  unit: 'lakhs';
  classification: RevenueGrowthClassification;
  previousFilingId: string | null;
  currentFilingId: string | null;
  calculationStatus: CalculationStatus;
  relatedIssueIds: string[];
  reliabilityWarning: string | null;
  skipReason: string | null;
}

export type ProfitGrowthClassification =
  | 'profit_increased'
  | 'profit_decreased'
  | 'loss_increased'
  | 'loss_reduced'
  | 'loss_to_profit_recovery'
  | 'profit_to_loss_transition'
  | 'no_change'
  | 'not_comparable';

export interface ProfitGrowthRecord {
  financialYear: string;
  previousFinancialYear: string | null;
  previousProfitLakhs: number | null;
  currentProfitLakhs: number | null;
  absoluteChangeLakhs: number | null;
  growthPercentage: number | null;
  unit: 'lakhs';
  classification: ProfitGrowthClassification;
  previousFilingId: string | null;
  currentFilingId: string | null;
  calculationStatus: CalculationStatus;
  relatedIssueIds: string[];
  reliabilityWarning: string | null;
  skipReason: string | null;
}

export type MarginClassification =
  | 'negative_margin'
  | 'low_margin'
  | 'moderate_margin'
  | 'high_margin'
  | 'not_available';

export interface ProfitMarginRecord {
  financialYear: string;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  netProfitMarginPercent: number | null;
  unit: 'percent';
  classification: MarginClassification;
  sourceFilingId: string | null;
  calculationStatus: CalculationStatus;
  relatedIssueIds: string[];
  reliabilityWarning: string | null;
  skipReason: string | null;
}

export type PeriodDirection = 'increasing' | 'declining' | 'stable' | 'volatile' | 'insufficient_data';

export type MarginTrendDirection =
  | 'improving'
  | 'declining'
  | 'stable'
  | 'fluctuating'
  | 'insufficient_data';

export type OverallTrendClassification =
  | 'strong_growth'
  | 'moderate_growth'
  | 'declining'
  | 'volatile'
  | 'stable'
  | 'insufficient_data';

export interface YearValueHighlight {
  financialYear: string;
  value: number;
  sourceFilingId: string | null;
  hasReliabilityWarning: boolean;
}

export interface FinancialTrendAnalysis {
  overallClassification: OverallTrendClassification;
  classificationBasis: string;
  revenueTrend: {
    direction: PeriodDirection;
    overallAvailablePeriodDirection: PeriodDirection;
    highestRevenueYear: YearValueHighlight | null;
    lowestRevenueYear: YearValueHighlight | null;
    consecutiveGrowthStreaks: string[][];
    consecutiveDeclineStreaks: string[][];
    note: string;
  };
  profitTrend: {
    direction: PeriodDirection;
    overallAvailablePeriodDirection: PeriodDirection;
    highestProfitYear: YearValueHighlight | null;
    lowestProfitYear: YearValueHighlight | null;
    consecutiveLossStreaks: string[][];
    hasProfitRecovery: boolean;
    hasProfitDeterioration: boolean;
    note: string;
  };
  marginTrend: {
    direction: MarginTrendDirection;
    highestMarginYear: YearValueHighlight | null;
    lowestMarginYear: YearValueHighlight | null;
    negativeMarginYears: string[];
    significantFluctuationYears: string[];
    note: string;
  };
  missingYearsBreakingSequences: string[];
  reliabilityAdjusted: boolean;
}

export type LossRecoveryEventType =
  | 'loss_year'
  | 'consecutive_loss_period'
  | 'loss_to_profit_recovery'
  | 'profit_to_loss_transition'
  | 'loss_increased'
  | 'loss_reduced'
  | 'repeated_profitability_deterioration'
  | 'recovery_after_consecutive_losses';

export interface LossRecoveryEvent {
  eventId: string;
  financialYear: string;
  previousFinancialYear: string | null;
  previousProfitLakhs: number | null;
  currentProfitLakhs: number | null;
  eventType: LossRecoveryEventType;
  isConsecutiveComparison: boolean;
  explanation: string;
  sourceFilingIds: string[];
  reliabilityWarning: string | null;
}

export type AnomalySeverity = 'low' | 'medium' | 'high' | 'critical';

export type AnomalyCategory =
  | 'mathematical_anomaly'
  | 'potential_data_quality_issue'
  | 'confirmed_source_data_error';

export type FinancialAnomalyType =
  | 'sudden_revenue_decline'
  | 'sudden_revenue_increase'
  | 'unusual_revenue_fluctuation'
  | 'sharp_profit_deterioration'
  | 'sudden_profit_increase'
  | 'unexpected_loss'
  | 'unusual_margin_change'
  | 'scale_consistency_anomaly'
  | 'unresolved_m1_quality_issue';

export interface FinancialAnomaly {
  anomalyId: string;
  anomalyType: FinancialAnomalyType;
  category: AnomalyCategory;
  severity: AnomalySeverity;
  financialYear: string;
  affectedFilingIds: string[];
  previousValue: number | Record<string, number | string | null> | null;
  currentValue: number | Record<string, number | string | null> | null;
  detectionRule: string;
  explanation: string;
  relatedM1IssueId: string | null;
  reliabilityStatus: 'reliable' | 'suspect' | 'requires_verification';
}

export interface DataLimitation {
  limitationId: string;
  type:
    | 'missing_financial_year'
    | 'unresolved_m1_issue'
    | 'revised_filing_note'
    | 'analytical_threshold_default'
    | 'non_consecutive_gap_note';
  affectedYears: string[];
  affectedFilingIds: string[];
  relatedM1IssueId: string | null;
  description: string;
}

export interface FinancialIntelligenceSummary {
  overallFinancialDirection: string;
  revenueObservations: string[];
  profitObservations: string[];
  marginObservations: string[];
  keyObservations: string[];
  riskIndicators: string[];
  dataReliabilityNotes: string[];
}

/** Root output written to src/data/processed/financial-intelligence.json. */
export interface FinancialIntelligenceOutput {
  metadata: {
    company: string;
    analysisVersion: string;
    sourceFiles: {
      financialSummary: string;
      qualityReport: string;
    };
    currency: 'INR';
    unit: 'lakhs';
    coverage: FinancialYearCoverage;
    thresholdsApplied: FinancialIntelligenceConfig;
  };
  financialMetrics: FinancialMetricEntry[];
  revenueGrowth: RevenueGrowthRecord[];
  profitGrowth: ProfitGrowthRecord[];
  profitMargins: ProfitMarginRecord[];
  financialTrends: FinancialTrendAnalysis;
  lossRecoveryEvents: LossRecoveryEvent[];
  financialAnomalies: FinancialAnomaly[];
  dataLimitations: DataLimitation[];
  summary: FinancialIntelligenceSummary;
}
