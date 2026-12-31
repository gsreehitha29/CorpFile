import type { RawFilingRecord } from '../types/filing.types.ts';
import type { DuplicateResolution } from '../types/quality.types.ts';
import { normalizeDate } from '../utils/dateUtils.ts';
import {
  buildComparableFilingSnapshot,
  stableStringify,
} from '../utils/filingUtils.ts';

export interface DeduplicationResult {
  totalRawRecords: number;
  uniqueFilingIds: number;
  exactDuplicates: DuplicateResolution[];
  conflictingDuplicates: DuplicateResolution[];
  allResolutions: DuplicateResolution[];
  /** Indices retained in the canonical stream (includes all conflicting records). */
  canonicalIndices: Set<number>;
  /** Maps non-canonical exact-duplicate raw index -> canonical raw index. */
  duplicateOfIndexMap: Map<number, number>;
  /** Maps canonical raw index -> all raw indices represented by that canonical record. */
  mergedIndicesMap: Map<number, number[]>;
  /** Indices whose filing ID participates in a conflicting duplicate group. */
  conflictingIndices: Set<number>;
}

function getNormalizedId(record: RawFilingRecord): string | null {
  if (typeof record.id !== 'string') {
    return null;
  }
  const trimmed = record.id.trim();
  return trimmed === '' ? null : trimmed;
}

function findDifferingFields(snapshots: readonly Record<string, unknown>[]): string[] {
  const allKeys = new Set<string>();
  for (const snapshot of snapshots) {
    for (const key of Object.keys(snapshot)) {
      allKeys.add(key);
    }
  }

  const differing: string[] = [];
  for (const key of [...allKeys].sort()) {
    const serializedValues = new Set(
      snapshots.map((snapshot) => stableStringify(snapshot[key] ?? null)),
    );
    if (serializedValues.size > 1) {
      differing.push(key);
    }
  }

  return differing;
}

/**
 * Choose a deterministic canonical record index from an exact-duplicate group.
 * Prefers a record whose raw filed date is already in ISO YYYY-MM-DD format;
 * falls back to the earliest raw index.
 */
function selectCanonicalExactDuplicateIndex(
  indices: readonly number[],
  records: readonly RawFilingRecord[],
): number {
  const isoPreferred = indices.find((idx) => {
    const dateResult = normalizeDate(records[idx]?.filed);
    return dateResult.isValid && dateResult.detectedFormat === 'YYYY-MM-DD';
  });
  return isoPreferred ?? indices[0];
}

/**
 * Detect exact and conflicting duplicate filing IDs after normalizing comparable fields.
 * - Exact duplicates: one canonical record is selected; all original records stay preserved.
 * - Conflicting duplicates: NO record is discarded; every conflicting record stays flagged.
 * - Missing filing IDs are never grouped together as duplicates.
 */
export function detectDuplicates(records: readonly RawFilingRecord[]): DeduplicationResult {
  const indicesById = new Map<string, number[]>();
  const canonicalIndices = new Set<number>();
  const duplicateOfIndexMap = new Map<number, number>();
  const mergedIndicesMap = new Map<number, number[]>();
  const conflictingIndices = new Set<number>();
  const exactDuplicates: DuplicateResolution[] = [];
  const conflictingDuplicates: DuplicateResolution[] = [];

  for (let i = 0; i < records.length; i += 1) {
    const id = getNormalizedId(records[i]);
    if (id === null) {
      canonicalIndices.add(i);
      mergedIndicesMap.set(i, [i]);
      continue;
    }
    const existing = indicesById.get(id);
    if (existing) {
      existing.push(i);
    } else {
      indicesById.set(id, [i]);
    }
  }

  for (const [filingId, indices] of indicesById.entries()) {
    if (indices.length === 1) {
      const onlyIdx = indices[0];
      canonicalIndices.add(onlyIdx);
      mergedIndicesMap.set(onlyIdx, [onlyIdx]);
      continue;
    }

    const snapshots = indices.map((idx) => buildComparableFilingSnapshot(records[idx]));
    const differingFields = findDifferingFields(snapshots);

    if (differingFields.length === 0) {
      const canonicalIdx = selectCanonicalExactDuplicateIndex(indices, records);
      const duplicateIdxList = indices.filter((idx) => idx !== canonicalIdx);

      canonicalIndices.add(canonicalIdx);
      mergedIndicesMap.set(canonicalIdx, [...indices]);
      for (const dupIdx of duplicateIdxList) {
        duplicateOfIndexMap.set(dupIdx, canonicalIdx);
        mergedIndicesMap.set(dupIdx, [dupIdx]);
      }

      const rawDates = indices.map((idx) => records[idx]?.filed ?? null);
      const distinctRawDates = [...new Set(rawDates.map((d) => String(d)))];
      const dateFormatNote =
        distinctRawDates.length > 1
          ? ` Original filed date formats differed (${distinctRawDates.join(' vs ')}) but normalize to the same ISO date.`
          : '';

      exactDuplicates.push({
        filingId,
        classification: 'exact_duplicate',
        rawRecordIndices: [...indices],
        canonicalRawRecordIndex: canonicalIdx,
        duplicateRawRecordIndices: duplicateIdxList,
        differingFields: [],
        reason: `All normalized comparable fields are identical across ${indices.length} records sharing ID "${filingId}".${dateFormatNote} Selected raw record index ${canonicalIdx} as canonical and preserved all original records.`,
        preservedAllRecords: true,
      });
    } else {
      // Never discard conflicting records; keep all in canonical stream flagged as unresolved.
      for (const idx of indices) {
        canonicalIndices.add(idx);
        mergedIndicesMap.set(idx, [idx]);
        conflictingIndices.add(idx);
      }

      conflictingDuplicates.push({
        filingId,
        classification: 'conflicting_duplicate',
        rawRecordIndices: [...indices],
        canonicalRawRecordIndex: null,
        duplicateRawRecordIndices: [],
        differingFields,
        reason: `${indices.length} records share filing ID "${filingId}" but differ in normalized field(s): ${differingFields.join(', ')}. All conflicting records are retained for manual review.`,
        preservedAllRecords: true,
      });
    }
  }

  return {
    totalRawRecords: records.length,
    uniqueFilingIds: indicesById.size,
    exactDuplicates,
    conflictingDuplicates,
    allResolutions: [...exactDuplicates, ...conflictingDuplicates],
    canonicalIndices,
    duplicateOfIndexMap,
    mergedIndicesMap,
    conflictingIndices,
  };
}
