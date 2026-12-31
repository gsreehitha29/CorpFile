import type { DataAccessService } from './dataAccessService.ts';

export class RiskApiService {
  constructor(private readonly dataAccess: DataAccessService) {}

  public async getAssessment() {
    return this.dataAccess.getRiskAssessment();
  }

  public async getSummary() {
    const risk = await this.dataAccess.getRiskAssessment();
    return {
      overallRiskClassification: risk.overallRiskAssessment.overallRiskClassification,
      compositeScore: risk.overallRiskAssessment.compositeScore,
      financialHealthClassification:
        risk.companyFinancialHealth.financialHealthClassification,
      mainRiskObservations: risk.companyFinancialHealth.majorConcerns,
      explanation: risk.overallRiskAssessment.explanation,
      importantLimitations: risk.limitations,
    };
  }

  public async getCategories() {
    const [risk, report] = await Promise.all([
      this.dataAccess.getRiskAssessment(),
      this.dataAccess.getCompanyReport(),
    ]);

    return {
      overallRiskClassification: risk.overallRiskAssessment.overallRiskClassification,
      compositeScore: risk.overallRiskAssessment.compositeScore,
      categories: report.riskNarrative.categories.map((cat) => ({
        category: cat.category,
        classification: cat.classification,
        ordinalScore: cat.ordinalScoreFromM3,
        weight: cat.effectiveWeightFromM3,
        weightedContribution: cat.weightedContributionFromM3,
        explanation: cat.whyAssigned,
        categoryDefinition: cat.categoryDefinition,
        supportingEvidenceIds: cat.supportingEvidenceIds,
        supportingFilingIds: cat.supportingFilingIds,
        m1IssueReferences: cat.m1IssueReferences,
        limitations: cat.limitations,
      })),
    };
  }
}
