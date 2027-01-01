import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  tryNormalizeOrigin,
  validateAndNormalizeOrigin,
} from '../config.ts';

export const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
] as const;

/** Apply explicit, read-only CORS headers and handle OPTIONS preflight requests. */
export function applyCorsHeaders(
  req: IncomingMessage,
  res: ServerResponse,
  allowedOrigins?: readonly string[],
): boolean {
  const originHeader = req.headers.origin;
  const allowSet =
    allowedOrigins !== undefined
      ? new Set(allowedOrigins.map((entry) => validateAndNormalizeOrigin(entry)))
      : new Set<string>(DEFAULT_ALLOWED_ORIGINS);

  const hasOriginHeader = typeof originHeader === 'string';
  const normalizedRequestOrigin = hasOriginHeader ? tryNormalizeOrigin(originHeader) : null;
  const isOriginAllowed = Boolean(normalizedRequestOrigin && allowSet.has(normalizedRequestOrigin));

  if (hasOriginHeader) {
    res.setHeader('Vary', 'Origin');
    if (isOriginAllowed && normalizedRequestOrigin) {
      res.setHeader('Access-Control-Allow-Origin', normalizedRequestOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Access-Control-Max-Age', '600');
    }
  } else {
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}
