import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateCompanyIntelligenceReport } from '../services/companyIntelligence/companyIntelligenceService.ts';
import type { NormalizedFilingsOutput } from '../types/filing.types.ts';
import type { FinancialSummaryOutput } from '../types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../types/financialRisk.types.ts';
import type { DataQualityReport } from '../types/quality.types.ts';

async function loadAllActualOutputs() {
  const [normRaw, summaryRaw, qualityRaw, intelRaw, riskRaw] = await Promise.all([
    readFile(path.resolve(process.cwd(), 'src/data/processed/normalized-filings.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'src/data/processed/financial-summary.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'reports/data-quality-report.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'src/data/processed/financial-intelligence.json'), 'utf-8'),
    readFile(path.resolve(process.cwd(), 'src/data/processed/financial-risk-assessment.json'), 'utf-8'),
  ]);

  return {
    normalizedFilings: JSON.parse(normRaw) as NormalizedFilingsOutput,
    financialSummary: JSON.parse(summaryRaw) as FinancialSummaryOutput,
    qualityReport: JSON.parse(qualityRaw) as DataQualityReport,
    financialIntelligence: JSON.parse(intelRaw) as FinancialIntelligenceOutput,
    riskAssessment: JSON.parse(riskRaw) as FinancialRiskAssessmentOutput,
  };
}

describe('M4 companyIntelligenceService - Evidence-backed explainable reporting', () => {
  it('generates deterministic, non-LLM, evidence-traced narratives for Tarangini', async () => {
    const input = await loadAllActualOutputs();
    const run1 = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });
    const run2 = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });
    const runDiffTime = generateCompanyIntelligenceReport(input, {
      generatedAt: '2027-01-01T00:00:00.000Z',
    });

    // Determinism (including timestamp-excluded invariance)
    expect(run1).toEqual(run2);
    expect({
      ...run1,
      reportMetadata: { ...run1.reportMetadata, generatedAt: 'FIXED' },
    }).toEqual({
      ...runDiffTime,
      reportMetadata: { ...runDiffTime.reportMetadata, generatedAt: 'FIXED' },
    });
    expect(run1.reportMetadata.deterministicEngine).toBe(true);
    expect(run1.reportMetadata.usesLlm).toBe(false);
  });

  it('produces complete performance narratives covering growth, decline, transitions, recovery, missing FY, and CF-011', async () => {
    const input = await loadAllActualOutputs();
    const report = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });

    // Revenue growth & decline
    expect(
      report.performanceNarrative.revenueTrends.some(
        (o) => o.financialYears.includes('2017-18') && o.title.includes('expansion'),
      ),
    ).toBe(true);
    expect(
      report.performanceNarrative.revenueTrends.some(
        (o) => o.financialYears.includes('2019-20') && o.title.includes('contraction'),
      ),
    ).toBe(true);

    // CF-011 qualified in 2023-24 and 2024-25 revenue observations
    const rev2324 = report.performanceNarrative.revenueTrends.find((o) =>
      o.title.includes('FY 2023-24'),
    );
    expect(rev2324?.reliabilityQualification).toBe('low');
    expect(rev2324?.explanation).toContain('CF-011');

    const rev2425 = report.performanceNarrative.revenueTrends.find((o) =>
      o.title.includes('FY 2024-25'),
    );
    expect(rev2425?.reliabilityQualification).toBe('low');
    expect(rev2425?.explanation).toContain('CF-011');

    // Loss-to-profit recovery (2017-18) and profit-to-loss transition (2019-20)
    expect(
      report.performanceNarrative.profitMovements.some((o) =>
        o.title.includes('loss_to_profit_recovery'),
      ),
    ).toBe(true);
    expect(
      report.performanceNarrative.profitMovements.some((o) =>
        o.title.includes('profit_to_loss_transition'),
      ),
    ).toBe(true);

    // Missing FY 2020-21 explicitly explained and never treated as zero
    expect(
      report.performanceNarrative.missingYearEffects.some(
        (o) =>
          o.financialYears.includes('2020-21') &&
          o.metrics.revenueLakhs === null &&
          o.metrics.profitLakhs === null,
      ),
    ).toBe(true);
  });

  it('reuses M3 risk classifications and composite score verbatim without recalculation', async () => {
    const input = await loadAllActualOutputs();
    const report = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });

    expect(report.executiveSummary.overallFinancialHealthFromM3).toBe(
      input.riskAssessment.companyFinancialHealth.financialHealthClassification,
    );
    expect(report.executiveSummary.overallRiskClassificationFromM3).toBe(
      input.riskAssessment.overallRiskAssessment.overallRiskClassification,
    );
    expect(report.executiveSummary.compositeScoreFromM3).toBe(
      input.riskAssessment.overallRiskAssessment.compositeScore,
    );
    expect(report.riskNarrative.categories).toHaveLength(6);

    for (const cat of report.riskNarrative.categories) {
      expect(cat.classification).toBe(
        input.riskAssessment.riskAssessments[cat.category].riskLevel,
      );
      expect(cat.categoryDefinition.length).toBeGreaterThan(20);
      expect(cat.whyAssigned.length).toBeGreaterThan(10);
    }
  });

  it('ensures unique, valid, filing-level evidence traceability with no fabricated citations', async () => {
    const input = await loadAllActualOutputs();
    const report = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });

    const ids = report.evidenceReferences.map((r) => r.evidenceId);
    expect(new Set(ids).size).toBe(ids.length);

    const validCanonicalIds = new Set(
      input.normalizedFilings.filings
        .map((f) => f.originalFilingId)
        .filter((id): id is string => id !== null),
    );
    const validArchivedIds = new Set(
      input.normalizedFilings.archivedExactDuplicates
        .map((f) => f.originalFilingId)
        .filter((id): id is string => id !== null),
    );

    for (const ref of report.evidenceReferences) {
      if (ref.filingId !== null) {
        expect(validCanonicalIds.has(ref.filingId) || validArchivedIds.has(ref.filingId)).toBe(true);
      } else {
        expect(ref.citationPrecision).toBe('missing_record');
      }
      // Never fabricate page-level citations
      expect(ref.sourceRecordReference).not.toMatch(/page\s+\d+/i);
    }

    // Superseded filing S1166 must NOT be marked primary
    const s1166Refs = report.evidenceReferences.filter((r) => r.filingId === 'S1166');
    for (const r of s1166Refs) {
      expect(r.isPrimaryRecord).toBe(false);
      expect(r.evidenceRole).toBe('contextual');
    }

    // Primary revised filing S1171 MUST be marked primary
    const s1171PrimaryRefs = report.evidenceReferences.filter(
      (r) => r.filingId === 'S1171' && r.isPrimaryRecord,
    );
    expect(s1171PrimaryRefs.length).toBeGreaterThanOrEqual(2);

    // Every non-empty observation has linked evidence IDs that resolve
    const evIdSet = new Set(ids);
    for (const obs of report.performanceNarrative.allObservations) {
      expect(obs.evidenceIds.length).toBeGreaterThan(0);
      for (const eid of obs.evidenceIds) {
        expect(evIdSet.has(eid)).toBe(true);
      }
    }

    // Every report section's relatedEvidenceIds resolve cleanly
    for (const section of report.reportSections) {
      for (const eid of section.relatedEvidenceIds) {
        expect(evIdSet.has(eid)).toBe(true);
      }
    }
  });

  it('Correction 1 & 2: labels CF-011 evidence quality_flagged and separates source_reported vs derived_from_m2 values', async () => {
    const input = await loadAllActualOutputs();
    const report = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });

    // Correction 1: S1239 evidence (EVD-020, EVD-021, EVD-022) must be quality_flagged, NOT contradicting
    const s1239Refs = report.evidenceReferences.filter((r) => r.filingId === 'S1239');
    expect(s1239Refs).toHaveLength(3);
    for (const ref of s1239Refs) {
      expect(ref.evidenceRole).toBe('quality_flagged');
      expect(ref.evidenceRole).not.toBe('contradicting');
      expect(ref.isPrimaryRecord).toBe(true);
      expect(ref.note).toMatch(/source verification/i);
    }
    expect(
      report.evidenceReferences.filter((r) => r.evidenceRole === 'contradicting'),
    ).toHaveLength(0);

    // Declared S1239 values preserved verbatim
    const s1239Rev = s1239Refs.find((r) => r.metricOrFieldName === 'revenue');
    const s1239Prof = s1239Refs.find((r) => r.metricOrFieldName === 'profit');
    expect(s1239Rev).toMatchObject({
      valueOrigin: 'source_reported',
      reportedValue: 8.91,
      derivedValue: null,
      unit: 'lakhs',
    });
    expect(s1239Prof).toMatchObject({
      valueOrigin: 'source_reported',
      reportedValue: 0.77,
      derivedValue: null,
      unit: 'lakhs',
    });

    // Correction 2: revenue and profit are source_reported; netProfitMarginPercent is derived_from_m2
    for (const ref of report.evidenceReferences) {
      if (ref.metricOrFieldName === 'revenue' || ref.metricOrFieldName === 'profit') {
        expect(ref.valueOrigin).toBe('source_reported');
        expect(ref.reportedValue).not.toBeNull();
        expect(ref.derivedValue).toBeNull();
      } else if (ref.metricOrFieldName === 'netProfitMarginPercent') {
        expect(ref.valueOrigin).toBe('derived_from_m2');
        expect(ref.reportedValue).toBeNull();
        expect(typeof ref.derivedValue).toBe('number');
        expect(ref.unit).toBe('percent');
        expect(ref.sourceRecordReference).toContain('financial-intelligence.json:profitMargins');
        const m2Margin = input.financialIntelligence.profitMargins.find(
          (m) => m.financialYear === ref.financialYear,
        );
        expect(ref.derivedValue).toBe(m2Margin?.netProfitMarginPercent);
      } else if (ref.citationPrecision === 'missing_record') {
        expect(ref.valueOrigin).toBe('missing');
        expect(ref.reportedValue).toBeNull();
        expect(ref.derivedValue).toBeNull();
      }
    }

    // Section 9 explicitly distinguishes source_reported and derived_from_m2
    const section9 = report.reportSections.find(
      (s) => s.sectionId === 'filing-level-evidence-references',
    );
    expect(section9?.contentItems.some((item) => item.includes('source_reported'))).toBe(true);
    expect(section9?.contentItems.some((item) => item.includes('derived_from_m2'))).toBe(true);
    expect(section9?.contentItems.some((item) => item.includes('quality_flagged'))).toBe(true);
  });

  it('preserves all data-reliability invariants and includes all 10 required report sections', async () => {
    const input = await loadAllActualOutputs();
    const report = generateCompanyIntelligenceReport(input, {
      generatedAt: '2026-12-31T12:00:00.000Z',
    });

    // Required 10 sections
    expect(report.reportSections.map((s) => s.title)).toEqual([
      'Executive Summary',
      'Company Financial Overview',
      'Revenue Performance',
      'Profitability Analysis',
      'Financial Trend Observations',
      'Financial Risk Assessment',
      'Financial Distress Indicators',
      'Data Reliability and Reporting Limitations',
      'Filing-Level Evidence References',
      'Conclusion and Assessment Limitations',
    ]);

    // Data reliability invariants
    expect(report.dataReliability.missingFinancialYears.map((m) => m.financialYear)).toEqual([
      '2020-21',
    ]);
    expect(report.dataReliability.unresolvedUnitAnomalies[0]).toMatchObject({
      filingId: 'S1239',
      m1IssueId: 'CF-011',
      declaredUnit: 'lakhs',
      declaredRevenue: 8.91,
      declaredProfit: 0.77,
    });
    expect(report.dataReliability.revisedAndSupersededFilings[0]).toMatchObject({
      financialYear: '2021-22',
      primaryFilingId: 'S1171',
      supersededFilingIds: ['S1166'],
    });
    expect(report.dataReliability.chronologyAnomalies[0].m1IssueId).toBe('CF-012');
    expect(report.dataReliability.chronologyAnomalies[0].explanation).toMatch(
      /must not be interpreted as proof of fraud/i,
    );

    // No advisory/lending/investment claims
    const jsonText = JSON.stringify(report);
    expect(jsonText).not.toMatch(/\brecommend\s+(investing|lending|buying|selling|approving)\b/i);
  });
});
