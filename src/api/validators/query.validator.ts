import { isValidFinancialYearFormat } from '../../utils/dateUtils.ts';
import { ApiError } from '../middleware/error.middleware.ts';
import type {
  EvidenceFilterParams,
  FilingFilterParams,
  PaginationParams,
} from '../types/api.types.ts';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

const VALID_RECORD_TYPES = new Set(['financial', 'non_financial']);
const VALID_REVISION_STATUSES = new Set([
  'single',
  'original',
  'revised_primary',
  'superseded_by_revision',
  'ambiguous',
]);
const VALID_EVIDENCE_ROLES = new Set([
  'supporting',
  'contradicting',
  'quality_flagged',
  'contextual',
]);
const VALID_VALUE_ORIGINS = new Set([
  'source_reported',
  'derived_from_m2',
  'missing',
]);

function parsePositiveInteger(
  raw: string | null,
  name: string,
  defaultValue: number,
  maxValue?: number,
): number {
  if (raw === null) return defaultValue;
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, 'INVALID_QUERY_PARAM', `Parameter "${name}" must be a positive integer.`);
  }
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num < 1) {
    throw new ApiError(400, 'INVALID_QUERY_PARAM', `Parameter "${name}" must be >= 1.`);
  }
  if (maxValue !== undefined && num > maxValue) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      `Parameter "${name}" cannot exceed ${maxValue}.`,
    );
  }
  return num;
}

function parseBooleanParam(raw: string | null, name: string): boolean | undefined {
  if (raw === null) return undefined;
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'true') return true;
  if (lowered === 'false') return false;
  throw new ApiError(
    400,
    'INVALID_QUERY_PARAM',
    `Parameter "${name}" must be "true" or "false".`,
  );
}

function parseOptionalString(raw: string | null, name: string): string | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (trimmed === '') {
    throw new ApiError(400, 'INVALID_QUERY_PARAM', `Parameter "${name}" cannot be empty.`);
  }
  if (trimmed.length > 100) {
    throw new ApiError(400, 'INVALID_QUERY_PARAM', `Parameter "${name}" is too long.`);
  }
  return trimmed;
}

export function validatePagination(params: URLSearchParams): PaginationParams {
  return {
    page: parsePositiveInteger(params.get('page'), 'page', DEFAULT_PAGE),
    limit: parsePositiveInteger(params.get('limit'), 'limit', DEFAULT_LIMIT, MAX_LIMIT),
  };
}

export function validateFinancialYearParam(raw: string): string {
  const trimmed = raw.trim();
  if (!isValidFinancialYearFormat(trimmed)) {
    throw new ApiError(
      400,
      'INVALID_FINANCIAL_YEAR',
      'Financial year must follow consecutive "YYYY-YY" format (e.g. "2022-23").',
    );
  }
  return trimmed;
}

export function validateSafeIdentifier(raw: string, label: string): string {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^[A-Za-z0-9_-]{1,80}$/.test(trimmed)) {
    throw new ApiError(
      400,
      'INVALID_PARAMETER',
      `Invalid ${label} identifier format.`,
    );
  }
  return trimmed;
}

export const MAX_SEARCH_QUERY_LENGTH = 100;

export function validateFilingFilters(params: URLSearchParams): FilingFilterParams {
  const pagination = validatePagination(params);
  const qRaw = params.get('q');
  const qTrimmed = qRaw !== null ? qRaw.trim() : '';
  if (qTrimmed.length > MAX_SEARCH_QUERY_LENGTH) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      `Search must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
    );
  }
  const q = qTrimmed !== '' ? qTrimmed : undefined;
  const fyRaw = parseOptionalString(params.get('financialYear'), 'financialYear');
  const financialYear = fyRaw ? validateFinancialYearParam(fyRaw) : undefined;
  const filingType = parseOptionalString(params.get('filingType'), 'filingType');

  const recordTypeRaw = parseOptionalString(params.get('recordType'), 'recordType');
  if (recordTypeRaw !== undefined && !VALID_RECORD_TYPES.has(recordTypeRaw)) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      'Parameter "recordType" must be "financial" or "non_financial".',
    );
  }

  const revisionStatusRaw = parseOptionalString(params.get('revisionStatus'), 'revisionStatus');
  if (revisionStatusRaw !== undefined && !VALID_REVISION_STATUSES.has(revisionStatusRaw)) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      `Parameter "revisionStatus" must be one of: ${[...VALID_REVISION_STATUSES].join(', ')}.`,
    );
  }

  const isPrimary = parseBooleanParam(params.get('isPrimary'), 'isPrimary');

  return {
    ...pagination,
    q,
    financialYear,
    filingType,
    recordType: recordTypeRaw as FilingFilterParams['recordType'],
    revisionStatus: revisionStatusRaw,
    isPrimary,
  };
}

export function validateEvidenceFilters(params: URLSearchParams): EvidenceFilterParams {
  const pagination = validatePagination(params);
  const filingIdRaw = parseOptionalString(params.get('filingId'), 'filingId');
  const filingId = filingIdRaw ? validateSafeIdentifier(filingIdRaw, 'filingId') : undefined;
  const fyRaw = parseOptionalString(params.get('financialYear'), 'financialYear');
  const financialYear = fyRaw ? validateFinancialYearParam(fyRaw) : undefined;
  const metric = parseOptionalString(params.get('metric'), 'metric');

  const roleRaw = parseOptionalString(params.get('evidenceRole'), 'evidenceRole');
  if (roleRaw !== undefined && !VALID_EVIDENCE_ROLES.has(roleRaw)) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      `Parameter "evidenceRole" must be one of: ${[...VALID_EVIDENCE_ROLES].join(', ')}.`,
    );
  }

  const originRaw = parseOptionalString(params.get('valueOrigin'), 'valueOrigin');
  if (originRaw !== undefined && !VALID_VALUE_ORIGINS.has(originRaw)) {
    throw new ApiError(
      400,
      'INVALID_QUERY_PARAM',
      `Parameter "valueOrigin" must be one of: ${[...VALID_VALUE_ORIGINS].join(', ')}.`,
    );
  }

  const isPrimaryRecord = parseBooleanParam(params.get('isPrimaryRecord'), 'isPrimaryRecord');

  return {
    ...pagination,
    filingId,
    financialYear,
    metric,
    evidenceRole: roleRaw as EvidenceFilterParams['evidenceRole'],
    valueOrigin: originRaw as EvidenceFilterParams['valueOrigin'],
    isPrimaryRecord,
  };
}
