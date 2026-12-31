import type { ServerResponse } from 'node:http';
import type { ApiSuccessEnvelope, PaginatedResult } from '../types/api.types.ts';

/** Send a standardized JSON success response with consistent envelope & security headers. */
export function sendJsonSuccess<T>(
  res: ServerResponse,
  data: T,
  statusCode = 200,
): void {
  const body: ApiSuccessEnvelope<T> = {
    success: true,
    data,
    metadata: { timestamp: new Date().toISOString() },
  };

  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(`${JSON.stringify(body)}\n`);
}

/** Deterministically slice an already-ordered array into a paginated response object. */
export function paginate<T>(
  items: readonly T[],
  page: number,
  limit: number,
): PaginatedResult<T> {
  const totalMatchingRecords = items.length;
  const totalPages = totalMatchingRecords === 0 ? 0 : Math.ceil(totalMatchingRecords / limit);
  const startIndex = (page - 1) * limit;
  const sliced = items.slice(startIndex, startIndex + limit);

  return {
    items: sliced,
    pagination: {
      totalMatchingRecords,
      currentPage: page,
      pageSize: limit,
      totalPages,
    },
  };
}
