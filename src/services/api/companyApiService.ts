import type { CompanyDataSource } from './companyDataSource.ts';

export class CompanyApiService {
  constructor(private readonly dataAccess: CompanyDataSource) {}

  public async getCompanyInfo() {
    const [normalized, report, risk] = await Promise.all([
      this.dataAccess.getNormalizedFilings(),
      this.dataAccess.getCompanyReport(),
      this.dataAccess.getRiskAssessment(),
    ]);

    return {
      companyName: report.company.name,
      reportingPeriod: report.company.reportingPeriod,
      currency: report.company.currency,
      normalizedUnit: report.company.normalizedUnit,
      totalCanonicalFilings: normalized.metadata.canonicalRecordCount,
      availableFinancialYears: report.financialOverview.primaryAccountsYears,
      missingFinancialYears: report.financialOverview.missingAccountsYears,
      financialHealthClassification:
        risk.companyFinancialHealth.financialHealthClassification,
      overallRiskClassification: risk.overallRiskAssessment.overallRiskClassification,
      compositeScore: risk.overallRiskAssessment.compositeScore,
    };
  }

  public async getExecutiveSummary() {
    const report = await this.dataAccess.getCompanyReport();
    return report.executiveSummary;
  }
}
