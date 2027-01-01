export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 3001;

export interface ResolvedServerConfig {
  host: string;
  port: number;
  allowedOrigins: string[] | undefined;
}

/**
 * Parse and validate TCP port from environment variable.
 * - Unset or blank string defaults to 3001.
 * - Explicit non-empty invalid values throw a clear startup error.
 */
export function resolvePort(raw?: string): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_PORT;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `Invalid PORT value "${raw}". Expected an integer TCP port between 1 and 65535.`,
    );
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(
      `Invalid PORT value "${raw}". Expected an integer TCP port between 1 and 65535.`,
    );
  }
  return parsed;
}

/** Resolve bind host, preserving loopback 127.0.0.1 default for local development. */
export function resolveHost(raw?: string): string {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_HOST;
  }
  return raw.trim();
}

/**
 * Strictly validate and normalize a single HTTP(S) origin string.
 * Rejects wildcards, non-HTTP(S) schemes, credentials, paths beyond `/`,
 * query strings, fragments, missing schemes, and malformed URLs.
 */
export function validateAndNormalizeOrigin(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new Error(`Invalid CORS_ORIGIN entry "${raw}". Origin cannot be empty.`);
  }
  if (trimmed.includes('*')) {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Wildcard origins are not permitted.`,
    );
  }
  if (trimmed.includes('?') || trimmed.includes('#')) {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Origin must not include query strings or fragments.`,
    );
  }

  // Strip trailing slashes only before checking authority/path so `https://app.vercel.app/`
  // and `https://app.vercel.app///` normalize safely while non-root and dot-segment paths
  // are rejected before WHATWG URL normalization can collapse them to '/'.
  const withoutTrailingSlashes = trimmed.replace(/\/+$/, '');
  if (!/^https?:\/\/[^/?#\\]+$/i.test(withoutTrailingSlashes)) {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Origin must not contain a URL path.`,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(withoutTrailingSlashes);
  } catch {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Expected a valid HTTP or HTTPS origin (e.g. "https://app.vercel.app").`,
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Only http: and https: schemes are permitted.`,
    );
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Origin must not contain embedded credentials.`,
    );
  }
  if (!parsed.hostname || parsed.hostname.toLowerCase().includes('%2a')) {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". A valid non-wildcard hostname is required.`,
    );
  }
  if (parsed.pathname !== '/') {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Origin must not contain a URL path.`,
    );
  }
  if (parsed.search !== '' || parsed.hash !== '') {
    throw new Error(
      `Invalid CORS_ORIGIN entry "${raw}". Origin must not include query strings or fragments.`,
    );
  }

  return parsed.origin;
}

/**
 * Safely normalize an incoming request Origin header without throwing.
 * Returns `null` if the header is missing or not a valid strict HTTP(S) origin.
 */
export function tryNormalizeOrigin(raw: string): string | null {
  try {
    return validateAndNormalizeOrigin(raw);
  } catch {
    return null;
  }
}

/**
 * Parse and strictly validate comma-separated CORS_ORIGIN list.
 * - Returns `undefined` when unset or blank (preserving localhost defaults).
 * - Ignores empty segments between commas, validates every non-empty entry strictly,
 *   throws a clear error on any invalid entry, and deduplicates normalized origins.
 */
export function parseCorsOrigins(raw?: string): string[] | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }

  const normalized: string[] = [];
  for (const segment of raw.split(',')) {
    const trimmed = segment.trim();
    if (trimmed === '') {
      continue;
    }
    normalized.push(validateAndNormalizeOrigin(trimmed));
  }

  return Array.from(new Set(normalized));
}

/** Resolve complete runtime configuration from process environment variables. */
export function resolveServerConfig(
  env: Record<string, string | undefined> = process.env,
): ResolvedServerConfig {
  return {
    host: resolveHost(env.HOST),
    port: resolvePort(env.PORT),
    allowedOrigins: parseCorsOrigins(env.CORS_ORIGIN),
  };
}
