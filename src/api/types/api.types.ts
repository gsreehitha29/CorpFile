import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiMetadata {
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  metadata: ApiMetadata;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  success: false;
  error: ApiErrorBody;
  metadata: ApiMetadata;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: {
    totalMatchingRecords: number;
    currentPage: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface FilingFilterParams extends PaginationParams {
  q?: string;
  financialYear?: string;
  filingType?: string;
  recordType?: 'financial' | 'non_financial';
  revisionStatus?: string;
  isPrimary?: boolean;
}

export interface EvidenceFilterParams extends PaginationParams {
  filingId?: string;
  financialYear?: string;
  metric?: string;
  evidenceRole?: 'supporting' | 'contradicting' | 'quality_flagged' | 'contextual';
  valueOrigin?: 'source_reported' | 'derived_from_m2' | 'missing';
  isPrimaryRecord?: boolean;
}

export interface RouteContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
}

export type RouteHandler = (ctx: RouteContext) => Promise<void> | void;

export interface RouteDefinition {
  method: 'GET';
  pattern: string;
  handler: RouteHandler;
}

export interface DataSourceHealthEntry {
  key: string;
  milestone: 'M1' | 'M2' | 'M3' | 'M4';
  available: boolean;
  readable: boolean;
  schemaValid: boolean;
  lastGeneratedAt: string | null;
  error: string | null;
}

export interface DataAccessConfig {
  /** Override base project root directory (useful for isolated failure tests). */
  rootDir?: string;
  /** Override individual logical data file paths (must remain explicitly supplied). */
  fileOverrides?: Partial<{
    normalizedFilings: string;
    financialSummary: string;
    qualityReport: string;
    financialIntelligence: string;
    riskAssessment: string;
    companyReport: string;
  }>;
}
