import type { NormalizedFilingsOutput } from '../../types/filing.types.ts';
import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../../types/financialRisk.types.ts';
import type { CompanyIntelligenceReport } from '../companyIntelligence/companyIntelligence.types.ts';

/**
 * The only thing the query services need to know about storage.
 *
 * Two implementations exist:
 * - `DataAccessService` reads the processed JSON from disk (Node API on Render).
 * - `createBundledClient` passes the same JSON in from memory (browser fallback).
 *
 * Because both sides run the same services, filters, paging and error codes cannot drift.
 */
export interface CompanyDataSource {
  getNormalizedFilings(): Promise<NormalizedFilingsOutput>;
  getFinancialIntelligence(): Promise<FinancialIntelligenceOutput>;
  getRiskAssessment(): Promise<FinancialRiskAssessmentOutput>;
  getCompanyReport(): Promise<CompanyIntelligenceReport>;
}
