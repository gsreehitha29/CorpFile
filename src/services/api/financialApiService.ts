import { ApiError } from '../../api/middleware/error.middleware.ts';
import type { DataAccessService } from './dataAccessService.ts';

export class FinancialApiService {
  constructor(private readonly dataAccess: DataAccessService) {}

  public async getOverview() {
    const report = await this.dataAccess.getCompanyReport();
    return report.financialOverview;
  }

  public async getTrends() {
    const [report, intelligence] = await Promise.all([
      this.dataAccess.getCompanyReport(),
      this.dataAccess.getFinancialIntelligence(),
    ]);

    return {
      revenueTrends: report.performanceNarrative.revenueTrends,
      profitMovements: report.performanceNarrative.profitMovements,
      profitabilityAndMargins: report.performanceNarrative.profitabilityAndMargins,
      recoveryAndDeterioration: report.performanceNarrative.recoveryAndDeterioration,
      missingYearEffects: report.performanceNarrative.missingYearEffects,
      m2FinancialTrends: intelligence.financialTrends,
    };
  }

  public async getMetricsByYear(financialYear: string) {
    const intelligence = await this.dataAccess.getFinancialIntelligence();
    const metric = intelligence.financialMetrics.find(
      (m) => m.financialYear === financialYear,
    );

    if (!metric) {
      throw new ApiError(
        404,
        'FINANCIAL_YEAR_NOT_FOUND',
        `No metric entry or coverage record exists for financial year "${financialYear}".`,
      );
    }

    // Preserve missing period (null values, never zero!)
    const revenueGrowth =
      intelligence.revenueGrowth.find((g) => g.financialYear === financialYear) ?? null;
    const profitGrowth =
      intelligence.profitGrowth.find((g) => g.financialYear === financialYear) ?? null;
    const profitMargin =
      intelligence.profitMargins.find((m) => m.financialYear === financialYear) ?? null;

    return {
      metric,
      revenueGrowth,
      profitGrowth,
      profitMargin,
    };
  }
}
