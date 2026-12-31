import type { ServerResponse } from 'node:http';
import type { ApiErrorEnvelope } from '../types/api.types.ts';

/** Controlled HTTP error with safe public code/message (never leaks stack traces or paths). */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/** Write a standardized JSON error response without exposing internal details. */
export function sendErrorResponse(
  res: ServerResponse,
  error: unknown,
): void {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected internal error occurred.';
  let details: Record<string, unknown> | undefined;

  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  }

  const body: ApiErrorEnvelope = {
    success: false,
    error: details ? { code, message, details } : { code, message },
    metadata: { timestamp: new Date().toISOString() },
  };

  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
  }
  res.end(`${JSON.stringify(body)}\n`);
}
