import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateFinancialRiskAssessment } from '../services/financialRiskService.ts';
import type { FinancialSummaryOutput } from '../types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type { DataQualityReport } from '../types/quality.types.ts';

const VALID_RISK_LEVELS = new Set(['low', 'moderate', 'high', 'critical', 'insufficient_data']);
const VALID_REV_LEVELS = new Set([
  'stable',
  'moderately_volatile',
  'highly_volatile',
  'declining',
  'insufficient_data',
]);
const VALID_REL_LEVELS = new Set([
  'high_reliability',
  'moderate_reliability',
  'low_reliability',
  'insufficient_data',
]);
const VALID_HEALTH_LEVELS = new Set([
  'strong',
  'moderate',
  'mixed_with_concerns',
  'weak',
  'insufficient_data',
]);

async function loadActualInputs() {
  const [summaryRaw, reportRaw, intelRaw] = await Promise.all([
    readFile(path.resolve(process.cwd(), 'src/data/processed/financial-summary.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'reports/data-quality-report.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'src/data/processed/financial-intelligence.json'), 'utf-8'),
  ]);
  return {
    financialSummary: JSON.parse(summaryRaw) as FinancialSummaryOutput,
    qualityReport: JSON.parse(reportRaw) as DataQualityReport,
    financialIntelligence: JSON.parse(intelRaw) as FinancialIntelligenceOutput,
  };
}

describe('M3 companyAssessmentService - Integration with actual M1/M2 outputs', () => {
  it('7, 8, 11, 14, 15, 16, 18. produces deterministic, traceable, schema-valid assessment for Tarangini', async () => {
    const input = await loadActualInputs();

    const run1 = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });
    const run2 = generateFinancialRiskAssessment(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });
    const runDiffTimestamp = generateFinancialRiskAssessment(input, {
      generatedAt: '2027-01-01T00:00:00.000Z',
    });

    // 11 & 18. Deterministic output (excluding intentionally variable timestamp)
    expect(run1).toEqual(run2);
    expect({ ...run1, metadata: { ...run1.metadata, generatedAt: 'X' } }).toEqual({
      ...runDiffTimestamp,
      metadata: { ...runDiffTimestamp.metadata, generatedAt: 'X' },
    });

    // 15 & 16. Schema & enum validation
    expect(run1.metadata.company).toBe('Tarangini Packaging Private Limited');
    expect(run1.metadata.milestone).toBe('M3');
    expect(VALID_RISK_LEVELS.has(run1.riskAssessments.profitability.riskLevel)).toBe(true);
    expect(VALID_REV_LEVELS.has(run1.riskAssessments.revenue_stability.riskLevel)).toBe(true);
    expect(
      VALID_RISK_LEVELS.has(run1.riskAssessments.performance_deterioration.riskLevel),
    ).toBe(true);
    expect(VALID_RISK_LEVELS.has(run1.riskAssessments.financial_distress.riskLevel)).toBe(true);
    expect(VALID_REL_LEVELS.has(run1.riskAssessments.data_reliability.riskLevel)).toBe(true);
    expect(VALID_RISK_LEVELS.has(run1.riskAssessments.reporting_disclosure.riskLevel)).toBe(true);
    expect(VALID_RISK_LEVELS.has(run1.overallRiskAssessment.overallRiskClassification)).toBe(true);
    expect(
      VALID_HEALTH_LEVELS.has(run1.companyFinancialHealth.financialHealthClassification),
    ).toBe(true);

    // 7 & 8. S1171 is used, S1166 is NOT double-counted in calculations/strengths/events
    const allStrengthFilingIds = new Set(run1.financialStrengths.flatMap((s) => s.sourceFilingIds));
    const allWeaknessFilingIds = new Set(run1.financialWeaknesses.flatMap((w) => w.sourceFilingIds));
    expect(allStrengthFilingIds.has('S1171')).toBe(true);
    expect(allStrengthFilingIds.has('S1166')).toBe(false);
    expect(allWeaknessFilingIds.has('S1166')).toBe(false);

    // CF-009, CF-011, CF-012 are explicitly preserved in limitations (no invented issue IDs)
    const validM1IssueIds = new Set(input.qualityReport.issues.all.map((i) => i.issueId));
    const limitationIssueIds = run1.limitations
      .map((l) => l.relatedM1IssueId)
      .filter((id): id is string => id !== null);
    expect(limitationIssueIds).toContain('CF-009');
    expect(limitationIssueIds).toContain('CF-011');
    expect(limitationIssueIds).toContain('CF-012');
    for (const id of limitationIssueIds) {
      expect(validM1IssueIds.has(id)).toBe(true);
    }

    // 14. Evidence references exist for strengths, weaknesses, and indicators; all M1 IDs valid
    expect(run1.evidenceReferences.length).toBe(
      run1.financialStrengths.length +
        run1.financialWeaknesses.length +
        run1.riskIndicators.length,
    );
    for (const ref of run1.evidenceReferences) {
      for (const m1Id of ref.m1IssueIds) {
        expect(validM1IssueIds.has(m1Id)).toBe(true);
      }
    }

    // FIX 1 & FIX 2 regression assertions for Tarangini
    expect(run1.riskAssessments.revenue_stability.riskLevel).toBe('moderately_volatile');
    expect(
      run1.riskAssessments.revenue_stability.supportingEvidence.some((e) =>
        e.includes('Reliable direction reversals: 1'),
      ),
    ).toBe(true);
    expect(run1.overallRiskAssessment.compositeScore).toBeCloseTo(45, 6);
    expect(run1.overallRiskAssessment.overallRiskClassification).toBe('moderate');
    expect(run1.overallRiskAssessment.explanation).toMatch(/do not directly modify/i);

    // Guardrail: FY 2020-21 never treated as zero loss, no fraud/credit claims
    expect(run1.overallRiskAssessment.overallRiskClassification).not.toBe('critical');
    expect(
      run1.riskAssessments.reporting_disclosure.distinctions?.some(
        (d) =>
          d.nature === 'observed_data_inconsistency' && d.m1IssueIds.includes('CF-012'),
      ),
    ).toBe(true);
  });
});
