import { readFile } from 'node:fs/promises';
import type { RawFilingRecord, RawFilingsDataset } from '../types/filing.types.ts';

export interface LoadedDatasetResult {
  dataset: RawFilingsDataset;
  sourceFile: string;
}

/** Validate and parse a JSON string containing a raw filings dataset. */
export function parseRawFilingsDataset(rawJson: string): RawFilingsDataset {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse filings JSON: ${message}`);
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid dataset format: root JSON value must be an object.');
  }

  const candidate = parsed as Record<string, unknown>;
  if (typeof candidate.company !== 'string' || candidate.company.trim() === '') {
    throw new Error('Invalid dataset format: missing or invalid "company" string.');
  }

  if (!Array.isArray(candidate.filings)) {
    throw new Error('Invalid dataset format: "filings" must be an array.');
  }

  for (let i = 0; i < candidate.filings.length; i += 1) {
    const item = candidate.filings[i];
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Invalid dataset format: filings[${i}] must be an object.`);
    }
  }

  return {
    note: typeof candidate.note === 'string' ? candidate.note : undefined,
    company: candidate.company,
    filings: candidate.filings as RawFilingRecord[],
  };
}

/** Read and validate the raw filings JSON file from disk. */
export async function loadFilingsDataset(filePath: string): Promise<LoadedDatasetResult> {
  const rawJson = await readFile(filePath, 'utf-8');
  const dataset = parseRawFilingsDataset(rawJson);
  return {
    dataset,
    sourceFile: filePath,
  };
}
