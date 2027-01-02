import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from '../../api/middleware/error.middleware.ts';
import type {
  DataAccessConfig,
  DataSourceHealthEntry,
} from '../../api/types/api.types.ts';
import type { NormalizedFilingsOutput } from '../../types/filing.types.ts';
import type { FinancialSummaryOutput } from '../../types/financial.types.ts';
import type { FinancialIntelligenceOutput } from '../../types/financialIntelligence.types.ts';
import type { FinancialRiskAssessmentOutput } from '../../types/financialRisk.types.ts';
import type { DataQualityReport } from '../../types/quality.types.ts';
import type { CompanyIntelligenceReport } from '../companyIntelligence/companyIntelligence.types.ts';
import type { CompanyDataSource } from './companyDataSource.ts';

type LogicalKey =
  | 'normalizedFilings'
  | 'financialSummary'
  | 'qualityReport'
  | 'financialIntelligence'
  | 'riskAssessment'
  | 'companyReport';

interface DataSourceDescriptor {
  key: LogicalKey;
  milestone: 'M1' | 'M2' | 'M3' | 'M4';
  relativePath: string;
  validate: (value: unknown) => boolean;
  extractTimestamp: (value: unknown) => string | null;
}

interface CacheEntry<T> {
  mtimeMs: number;
  size: number;
  data: T;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const DATA_SOURCES: readonly DataSourceDescriptor[] = [
  {
    key: 'normalizedFilings',
    milestone: 'M1',
    relativePath: 'src/data/processed/normalized-filings.json',
    validate: (v) =>
      isObject(v) && isObject(v.metadata) && Array.isArray(v.filings) && Array.isArray(v.archivedExactDuplicates),
    extractTimestamp: () => null,
  },
  {
    key: 'financialSummary',
    milestone: 'M1',
    relativePath: 'src/data/processed/financial-summary.json',
    validate: (v) =>
      isObject(v) && isObject(v.metadata) && isObject(v.coverage) && Array.isArray(v.summary),
    extractTimestamp: () => null,
  },
  {
    key: 'qualityReport',
    milestone: 'M1',
    relativePath: 'reports/data-quality-report.json',
    validate: (v) =>
      isObject(v) && isObject(v.metadata) && isObject(v.statistics) && isObject(v.issues),
    extractTimestamp: () => null,
  },
  {
    key: 'financialIntelligence',
    milestone: 'M2',
    relativePath: 'src/data/processed/financial-intelligence.json',
    validate: (v) =>
      isObject(v) &&
      isObject(v.metadata) &&
      Array.isArray(v.financialMetrics) &&
      Array.isArray(v.revenueGrowth) &&
      Array.isArray(v.profitMargins),
    extractTimestamp: () => null,
  },
  {
    key: 'riskAssessment',
    milestone: 'M3',
    relativePath: 'src/data/processed/financial-risk-assessment.json',
    validate: (v) =>
      isObject(v) &&
      isObject(v.metadata) &&
      isObject(v.riskAssessments) &&
      isObject(v.overallRiskAssessment) &&
      isObject(v.companyFinancialHealth),
    extractTimestamp: (v) =>
      isObject(v) && isObject(v.metadata) && typeof v.metadata.generatedAt === 'string'
        ? v.metadata.generatedAt
        : null,
  },
  {
    key: 'companyReport',
    milestone: 'M4',
    relativePath: 'src/data/processed/company-intelligence-report.json',
    validate: (v) =>
      isObject(v) &&
      isObject(v.company) &&
      isObject(v.reportMetadata) &&
      isObject(v.executiveSummary) &&
      Array.isArray(v.evidenceReferences) &&
      Array.isArray(v.reportSections),
    extractTimestamp: (v) =>
      isObject(v) &&
      isObject(v.reportMetadata) &&
      typeof v.reportMetadata.generatedAt === 'string'
        ? v.reportMetadata.generatedAt
        : null,
  },
];

/**
 * Centralized read-only data-access layer for approved M1–M4 JSON outputs.
 *
 * Caching strategy:
 * - Caches all 6 allow-listed JSON outputs in memory after first read.
 * - Re-validates file `mtimeMs` and `size` on access so regenerated outputs on disk
 *   are picked up automatically without restarting the server.
 * - Exposes `invalidateCache()` for explicit manual cache resets.
 * - Never constructs paths from user input and never leaks filesystem paths in errors.
 */
export class DataAccessService implements CompanyDataSource {
  private readonly rootDir: string;
  private readonly fileOverrides: NonNullable<DataAccessConfig['fileOverrides']>;
  private readonly cache = new Map<LogicalKey, CacheEntry<unknown>>();
  private readonly descriptorByKey: Map<LogicalKey, DataSourceDescriptor>;

  constructor(config: DataAccessConfig = {}) {
    this.rootDir = config.rootDir ?? process.cwd();
    this.fileOverrides = config.fileOverrides ?? {};
    this.descriptorByKey = new Map(DATA_SOURCES.map((d) => [d.key, d]));
  }

  private resolvePath(descriptor: DataSourceDescriptor): string {
    const override = this.fileOverrides[descriptor.key];
    if (override) {
      return path.resolve(override);
    }
    return path.resolve(this.rootDir, descriptor.relativePath);
  }

  /** Clear all cached JSON payloads from memory. */
  public invalidateCache(key?: LogicalKey): void {
    if (key) {
      this.cache.delete(key);
    } else {
      this.cache.clear();
    }
  }

  private async loadValidated<T>(key: LogicalKey): Promise<T> {
    const descriptor = this.descriptorByKey.get(key);
    if (!descriptor) {
      throw new ApiError(500, 'UNKNOWN_DATA_SOURCE', 'Requested data source is not registered.');
    }

    const filePath = this.resolvePath(descriptor);
    let fileStats: { mtimeMs: number; size: number };
    try {
      const s = await stat(filePath);
      if (!s.isFile()) {
        throw new Error('Not a regular file');
      }
      fileStats = { mtimeMs: s.mtimeMs, size: s.size };
    } catch {
      this.cache.delete(key);
      throw new ApiError(
        503,
        'DATA_SOURCE_UNAVAILABLE',
        `Required ${descriptor.milestone} data source "${descriptor.key}" is unavailable.`,
      );
    }

    const cached = this.cache.get(key);
    if (cached && cached.mtimeMs === fileStats.mtimeMs && cached.size === fileStats.size) {
      return cached.data as T;
    }

    let parsed: unknown;
    try {
      const content = await readFile(filePath, 'utf-8');
      parsed = JSON.parse(content);
    } catch {
      this.cache.delete(key);
      throw new ApiError(
        503,
        'DATA_SOURCE_INVALID',
        `Required ${descriptor.milestone} data source "${descriptor.key}" could not be parsed.`,
      );
    }

    if (!descriptor.validate(parsed)) {
      this.cache.delete(key);
      throw new ApiError(
        503,
        'DATA_SOURCE_INVALID',
        `Required ${descriptor.milestone} data source "${descriptor.key}" failed structural validation.`,
      );
    }

    this.cache.set(key, {
      mtimeMs: fileStats.mtimeMs,
      size: fileStats.size,
      data: parsed,
    });

    return parsed as T;
  }

  public getNormalizedFilings(): Promise<NormalizedFilingsOutput> {
    return this.loadValidated<NormalizedFilingsOutput>('normalizedFilings');
  }

  public getFinancialSummary(): Promise<FinancialSummaryOutput> {
    return this.loadValidated<FinancialSummaryOutput>('financialSummary');
  }

  public getQualityReport(): Promise<DataQualityReport> {
    return this.loadValidated<DataQualityReport>('qualityReport');
  }

  public getFinancialIntelligence(): Promise<FinancialIntelligenceOutput> {
    return this.loadValidated<FinancialIntelligenceOutput>('financialIntelligence');
  }

  public getRiskAssessment(): Promise<FinancialRiskAssessmentOutput> {
    return this.loadValidated<FinancialRiskAssessmentOutput>('riskAssessment');
  }

  public getCompanyReport(): Promise<CompanyIntelligenceReport> {
    return this.loadValidated<CompanyIntelligenceReport>('companyReport');
  }

  /** Check readability, JSON validity, and essential structure for all M1–M4 sources. */
  public async checkAllDataSources(): Promise<{
    allHealthy: boolean;
    sources: DataSourceHealthEntry[];
  }> {
    const sources: DataSourceHealthEntry[] = [];

    for (const descriptor of DATA_SOURCES) {
      const filePath = this.resolvePath(descriptor);
      let available = false;
      let readable = false;
      let schemaValid = false;
      let lastGeneratedAt: string | null = null;
      let error: string | null = null;

      try {
        const s = await stat(filePath);
        if (!s.isFile()) {
          error = 'Resource is not a readable file.';
        } else {
          available = true;
          const raw = await readFile(filePath, 'utf-8');
          readable = true;
          const parsed: unknown = JSON.parse(raw);
          schemaValid = descriptor.validate(parsed);
          if (schemaValid) {
            lastGeneratedAt = descriptor.extractTimestamp(parsed);
          } else {
            error = 'Essential JSON structure validation failed.';
          }
        }
      } catch {
        if (!available) {
          error = 'Data source file is missing or inaccessible.';
        } else if (!readable) {
          error = 'Data source file could not be read.';
        } else {
          error = 'Data source file contains invalid JSON.';
        }
      }

      sources.push({
        key: descriptor.key,
        milestone: descriptor.milestone,
        available,
        readable,
        schemaValid,
        lastGeneratedAt,
        error,
      });
    }

    const allHealthy = sources.every((s) => s.available && s.readable && s.schemaValid);
    return { allHealthy, sources };
  }
}
