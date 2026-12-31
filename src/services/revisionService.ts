import type { NormalizedFinancialFiling } from '../types/filing.types.ts';
import type { RevisionInfo } from '../types/financial.types.ts';
import type { RevisionResolution } from '../types/quality.types.ts';
import { compareIsoDates, isValidFinancialYearFormat } from '../utils/dateUtils.ts';
import { hasExplicitRevisionIndicator } from '../utils/filingUtils.ts';

export interface RevisionAnalysisResult {
  revisionByRawIndex: Map<number, RevisionInfo>;
  groups: RevisionResolution[];
  primaryByFinancialYear: Map<string, NormalizedFinancialFiling>;
}

/**
 * Group canonical Accounts filings by financial year and resolve explicit revisions.
 * - Single filing in a FY -> `single` (primary).
 * - Multiple filings with exactly one explicitly marked revision (not dated earlier than
 *   the original) -> `revised_primary` + `superseded_by_revision` (historical record preserved).
 * - Any other multi-filing combination -> `ambiguous` (never silently guessed).
 */
export function resolveRevisions(
  canonicalFinancialFilings: readonly NormalizedFinancialFiling[],
): RevisionAnalysisResult {
  const revisionByRawIndex = new Map<number, RevisionInfo>();
  const groups: RevisionResolution[] = [];
  const primaryByFinancialYear = new Map<string, NormalizedFinancialFiling>();

  const filingsByYear = new Map<string, NormalizedFinancialFiling[]>();
  const ungrouped: NormalizedFinancialFiling[] = [];

  for (const filing of canonicalFinancialFilings) {
    if (
      filing.financialYear !== null &&
      isValidFinancialYearFormat(filing.financialYear)
    ) {
      const existing = filingsByYear.get(filing.financialYear);
      if (existing) {
        existing.push(filing);
      } else {
        filingsByYear.set(filing.financialYear, [filing]);
      }
    } else {
      ungrouped.push(filing);
    }
  }

  // Ungrouped filings without a valid financial year cannot be resolved against a FY cohort.
  for (const filing of ungrouped) {
    revisionByRawIndex.set(filing.traceability.rawRecordIndex, {
      status: 'single',
      isPrimaryForYear: false,
      hasExplicitRevisionIndicator: hasExplicitRevisionIndicator(filing.note),
      revisionIndicatorText: hasExplicitRevisionIndicator(filing.note) ? filing.note : null,
      supersededByFilingId: null,
      supersedesFilingIds: [],
      selectionReason:
        'Missing or invalid financial year; cannot participate in FY revision grouping.',
    });
  }

  const sortedYears = [...filingsByYear.keys()].sort();

  for (const fy of sortedYears) {
    const group = filingsByYear.get(fy)!;

    // Sort chronologically for consistent display and fallback diagnostics.
    const sortedGroup = [...group].sort((a, b) => {
      const dateCmp = compareIsoDates(a.normalizedFiledDate, b.normalizedFiledDate);
      if (dateCmp !== 0) return dateCmp;
      return a.traceability.rawRecordIndex - b.traceability.rawRecordIndex;
    });

    if (sortedGroup.length === 1) {
      const sole = sortedGroup[0];
      const explicit = hasExplicitRevisionIndicator(sole.note);
      revisionByRawIndex.set(sole.traceability.rawRecordIndex, {
        status: 'single',
        isPrimaryForYear: true,
        hasExplicitRevisionIndicator: explicit,
        revisionIndicatorText: explicit ? sole.note : null,
        supersededByFilingId: null,
        supersedesFilingIds: [],
        selectionReason: `Sole canonical Accounts filing for FY ${fy}.`,
      });
      primaryByFinancialYear.set(fy, sole);
      continue;
    }

    const explicitRevisions = sortedGroup.filter((f) =>
      hasExplicitRevisionIndicator(f.note),
    );
    const nonRevisions = sortedGroup.filter(
      (f) => !hasExplicitRevisionIndicator(f.note),
    );

    const allFilingIds = sortedGroup.map((f) => f.originalFilingId ?? `(row ${f.traceability.rawRecordIndex})`);

    // Check if there is a single unambiguous explicit revision with valid chronological evidence:
    // both the revised filing and every unrevised filing must have valid normalized dates,
    // and the revised filing date must not precede any unrevised filing date.
    let isUnambiguous = false;
    let ambiguityReason: string | null = null;
    if (explicitRevisions.length === 1 && nonRevisions.length >= 1) {
      const candidate = explicitRevisions[0];
      const candidateId =
        candidate.originalFilingId ?? `(row ${candidate.traceability.rawRecordIndex})`;
      const candidateHasValidDate =
        candidate.dateValidation.isValid && candidate.normalizedFiledDate !== null;
      const originalsWithInvalidDate = nonRevisions.filter(
        (orig) => !orig.dateValidation.isValid || orig.normalizedFiledDate === null,
      );

      if (!candidateHasValidDate) {
        const dateState =
          candidate.dateValidation.detectedFormat === 'MISSING' ? 'missing' : 'invalid';
        ambiguityReason = `Explicitly revised filing ${candidateId} for FY ${fy} has a ${dateState} filing date (${candidate.originalFiledDate ?? 'null'}). Marked ambiguous; date verification is required before selecting a primary record.`;
      } else if (originalsWithInvalidDate.length > 0) {
        const missingList = originalsWithInvalidDate
          .map((orig) => {
            const origId =
              orig.originalFilingId ?? `(row ${orig.traceability.rawRecordIndex})`;
            const dateState =
              orig.dateValidation.detectedFormat === 'MISSING' ? 'missing' : 'invalid';
            return `${origId} (${dateState}: ${orig.originalFiledDate ?? 'null'})`;
          })
          .join(', ');
        ambiguityReason = `Cannot verify chronological order against original filing(s) with missing or invalid date(s) for FY ${fy}: ${missingList}. Marked ambiguous; date verification is required before selecting a primary record.`;
      } else {
        const isDatedEarlierThanOriginal = nonRevisions.some(
          (orig) => candidate.normalizedFiledDate! < orig.normalizedFiledDate!,
        );
        if (isDatedEarlierThanOriginal) {
          ambiguityReason = `Explicitly revised filing ${candidateId} for FY ${fy} has an earlier filing date (${candidate.normalizedFiledDate}) than an unrevised filing for the same year. Marked ambiguous; manual verification required.`;
        } else {
          isUnambiguous = true;
        }
      }
    }

    if (isUnambiguous) {
      const primary = explicitRevisions[0];
      const supersededIds = nonRevisions.map(
        (f) => f.originalFilingId ?? `(row ${f.traceability.rawRecordIndex})`,
      );
      const primaryIdLabel =
        primary.originalFilingId ?? `(row ${primary.traceability.rawRecordIndex})`;
      const reason = `Selected ${primaryIdLabel} as primary for FY ${fy} because it carries an explicit revision indicator ("${primary.note}") and is filed on ${primary.normalizedFiledDate ?? 'unknown date'}, superseding ${supersededIds.join(', ')}.`;

      revisionByRawIndex.set(primary.traceability.rawRecordIndex, {
        status: 'revised_primary',
        isPrimaryForYear: true,
        hasExplicitRevisionIndicator: true,
        revisionIndicatorText: primary.note,
        supersededByFilingId: null,
        supersedesFilingIds: supersededIds,
        selectionReason: reason,
      });

      for (const orig of nonRevisions) {
        revisionByRawIndex.set(orig.traceability.rawRecordIndex, {
          status: 'superseded_by_revision',
          isPrimaryForYear: false,
          hasExplicitRevisionIndicator: false,
          revisionIndicatorText: null,
          supersededByFilingId: primary.originalFilingId,
          supersedesFilingIds: [],
          selectionReason: `Preserved as historical original filing; superseded by revised filing ${primaryIdLabel} for FY ${fy}.`,
        });
      }

      primaryByFinancialYear.set(fy, primary);
      groups.push({
        financialYear: fy,
        filingIds: allFilingIds,
        primaryFilingId: primary.originalFilingId,
        supersededFilingIds: supersededIds,
        isAmbiguous: false,
        reason,
      });
    } else {
      let reason: string;
      if (ambiguityReason !== null) {
        reason = ambiguityReason;
      } else if (explicitRevisions.length === 0) {
        reason = `Multiple Accounts filings (${allFilingIds.join(', ')}) exist for FY ${fy} with no explicit revision indicator. Marked ambiguous; no primary record auto-selected.`;
      } else {
        const revIds = explicitRevisions.map((f) => f.originalFilingId ?? `(row ${f.traceability.rawRecordIndex})`);
        reason = `Multiple Accounts filings (${revIds.join(', ')}) for FY ${fy} carry explicit revision indicators. Marked ambiguous; manual verification required.`;
      }

      for (const filing of sortedGroup) {
        const explicit = hasExplicitRevisionIndicator(filing.note);
        revisionByRawIndex.set(filing.traceability.rawRecordIndex, {
          status: 'ambiguous',
          isPrimaryForYear: false,
          hasExplicitRevisionIndicator: explicit,
          revisionIndicatorText: explicit ? filing.note : null,
          supersededByFilingId: null,
          supersedesFilingIds: [],
          selectionReason: reason,
        });
      }

      groups.push({
        financialYear: fy,
        filingIds: allFilingIds,
        primaryFilingId: null,
        supersededFilingIds: [],
        isAmbiguous: true,
        reason,
      });
    }
  }

  return {
    revisionByRawIndex,
    groups,
    primaryByFinancialYear,
  };
}
