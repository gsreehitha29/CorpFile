import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { createCorpFileApp } from '../api/app.ts';
import {
  DEFAULT_HOST,
  DEFAULT_PORT,
  parseCorsOrigins,
  resolveHost,
  resolvePort,
  resolveServerConfig,
  validateAndNormalizeOrigin,
} from '../api/config.ts';

async function withServer(
  allowedOrigins: readonly string[] | undefined,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const { server }: { server: http.Server } = createCorpFileApp({ allowedOrigins });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

describe('M7-ISS-002 — Server HOST, PORT, and strict CORS configuration', () => {
  it('resolveHost preserves loopback default and supports overrides', () => {
    expect(resolveHost(undefined)).toBe(DEFAULT_HOST);
    expect(resolveHost('')).toBe('127.0.0.1');
    expect(resolveHost('   ')).toBe('127.0.0.1');
    expect(resolveHost('0.0.0.0')).toBe('0.0.0.0');
    expect(resolveHost('  0.0.0.0  ')).toBe('0.0.0.0');
  });

  it('resolvePort defaults to 3001 for unset/empty and validates integer range 1..65535', () => {
    expect(resolvePort(undefined)).toBe(DEFAULT_PORT);
    expect(resolvePort('')).toBe(3001);
    expect(resolvePort('   ')).toBe(3001);
    expect(resolvePort('1')).toBe(1);
    expect(resolvePort('10000')).toBe(10000);
    expect(resolvePort(' 65535 ')).toBe(65535);

    for (const bad of ['0', '65536', '-1', 'abc', '3001.5', '3001abc', 'NaN']) {
      expect(() => resolvePort(bad)).toThrow(/Invalid PORT value/);
    }
  });

  it('accepts and normalizes valid HTTP/HTTPS origins with optional ports, slashes, whitespace, and duplicates', () => {
    expect(validateAndNormalizeOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(validateAndNormalizeOrigin('https://app.vercel.app')).toBe('https://app.vercel.app');
    expect(validateAndNormalizeOrigin('https://app.vercel.app/')).toBe('https://app.vercel.app');
    expect(validateAndNormalizeOrigin('https://corpfile.vercel.app')).toBe(
      'https://corpfile.vercel.app',
    );
    expect(validateAndNormalizeOrigin('https://corpfile.example.com:8443')).toBe(
      'https://corpfile.example.com:8443',
    );
    expect(validateAndNormalizeOrigin('  https://corpfile.vercel.app///  ')).toBe(
      'https://corpfile.vercel.app',
    );
    expect(validateAndNormalizeOrigin('https://CORPFILE.VERCEL.APP/')).toBe(
      'https://corpfile.vercel.app',
    );

    expect(parseCorsOrigins(undefined)).toBeUndefined();
    expect(parseCorsOrigins('')).toBeUndefined();
    expect(parseCorsOrigins('   ')).toBeUndefined();

    expect(
      parseCorsOrigins(
        '  https://corpfile.vercel.app/ , , https://preview.corpfile.vercel.app:8443/// , https://corpfile.vercel.app , http://localhost:5173 ',
      ),
    ).toEqual([
      'https://corpfile.vercel.app',
      'https://preview.corpfile.vercel.app:8443',
      'http://localhost:5173',
    ]);

    // Non-blank string with only commas/whitespace yields [] (never falls back to localhost defaults)
    expect(parseCorsOrigins(' , , ')).toEqual([]);
  });

  it('rejects malformed, non-HTTP(S), path, query, fragment, credential, and wildcard origins loudly', () => {
    const invalidOrigins = [
      'not-a-url',
      'app.vercel.app',
      'ftp://app.vercel.app',
      'javascript:alert(1)',
      'https://app.vercel.app/dashboard',
      'https://app.vercel.app/%2e%2e',
      'https://app.vercel.app/%2e',
      'https://app.vercel.app/a/..',
      'https://app.vercel.app/..',
      'https://app.vercel.app/.',
      'https://app.vercel.app/a/../',
      'https://app.vercel.app/./dashboard',
      'https://app.vercel.app?x=1',
      'https://app.vercel.app?',
      'https://app.vercel.app#section',
      'https://app.vercel.app#',
      'https://user:pass@app.vercel.app',
      '*',
      'https://*.vercel.app',
      'https://sub.*.vercel.app',
    ];

    for (const bad of invalidOrigins) {
      expect(() => validateAndNormalizeOrigin(bad)).toThrow(/Invalid CORS_ORIGIN entry/);
      expect(() => parseCorsOrigins(`https://corpfile.vercel.app, ${bad}`)).toThrow(
        /Invalid CORS_ORIGIN entry/,
      );
    }
  });

  it('resolveServerConfig resolves complete env map safely and fails on invalid CORS_ORIGIN', () => {
    expect(resolveServerConfig({})).toEqual({
      host: '127.0.0.1',
      port: 3001,
      allowedOrigins: undefined,
    });
    expect(
      resolveServerConfig({
        HOST: '0.0.0.0',
        PORT: '10000',
        CORS_ORIGIN: 'https://corpfile.vercel.app/',
      }),
    ).toEqual({
      host: '0.0.0.0',
      port: 10000,
      allowedOrigins: ['https://corpfile.vercel.app'],
    });
    expect(() =>
      resolveServerConfig({ CORS_ORIGIN: 'https://app.vercel.app/dashboard' }),
    ).toThrow(/Invalid CORS_ORIGIN entry/);
  });

  it('middleware preserves localhost defaults when unset, handles OPTIONS, and handles missing Origin', async () => {
    await withServer(undefined, async (baseUrl) => {
      const ok = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      expect(ok.status).toBe(200);
      expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
      expect(ok.headers.get('vary')).toBe('Origin');

      const blocked = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://unapproved.example.com' },
      });
      expect(blocked.status).toBe(200);
      expect(blocked.headers.get('access-control-allow-origin')).toBeNull();

      const preflight = await fetch(`${baseUrl}/api/v1/company`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:5173',
          'Access-Control-Request-Method': 'GET',
        },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
      expect(preflight.headers.get('access-control-allow-methods')).toBe('GET, HEAD, OPTIONS');

      const noOrigin = await fetch(`${baseUrl}/api/v1/health`);
      expect(noOrigin.status).toBe(200);
      expect(noOrigin.headers.get('access-control-allow-origin')).toBeNull();
      expect(noOrigin.headers.get('vary')).toBeNull();
    });
  });

  it('middleware enforces exact normalized origin matching and replaces localhost defaults', async () => {
    const origins = parseCorsOrigins(
      'https://corpfile.vercel.app/, https://staging.corpfile.vercel.app:8443',
    );
    await withServer(origins, async (baseUrl) => {
      // Exact browser origin matches normalized trailing-slash config entry
      const prod = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://corpfile.vercel.app' },
      });
      expect(prod.headers.get('access-control-allow-origin')).toBe(
        'https://corpfile.vercel.app',
      );
      expect(prod.headers.get('vary')).toBe('Origin');

      // Incoming Origin with accidental trailing slash reflects normalized origin (no slash)
      const trailingSlashReq = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://corpfile.vercel.app/' },
      });
      expect(trailingSlashReq.headers.get('access-control-allow-origin')).toBe(
        'https://corpfile.vercel.app',
      );

      // Substring / lookalike origin must NOT match
      const lookalike = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://corpfile.vercel.app.evil.com' },
      });
      expect(lookalike.headers.get('access-control-allow-origin')).toBeNull();

      // Localhost is rejected once CORS_ORIGIN is explicitly configured
      const local = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      expect(local.headers.get('access-control-allow-origin')).toBeNull();
      expect(local.headers.get('access-control-allow-methods')).toBeNull();
      expect(local.headers.get('access-control-allow-headers')).toBeNull();
      expect(local.headers.get('vary')).toBe('Origin');

      // Approved preflight succeeds with full CORS allow headers
      const allowedPreflight = await fetch(`${baseUrl}/api/v1/company`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://corpfile.vercel.app',
          'Access-Control-Request-Method': 'GET',
        },
      });
      expect(allowedPreflight.status).toBe(204);
      expect(allowedPreflight.headers.get('access-control-allow-origin')).toBe(
        'https://corpfile.vercel.app',
      );
      expect(allowedPreflight.headers.get('access-control-allow-methods')).toBe(
        'GET, HEAD, OPTIONS',
      );
      expect(allowedPreflight.headers.get('access-control-allow-headers')).toBe(
        'Content-Type, Accept',
      );
      expect(allowedPreflight.headers.get('vary')).toBe('Origin');

      // Disallowed preflight omits allow-origin, allow-methods, and allow-headers
      const blockedPreflight = await fetch(`${baseUrl}/api/v1/company`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://evil.example.com',
          'Access-Control-Request-Method': 'GET',
        },
      });
      expect(blockedPreflight.status).toBe(204);
      expect(blockedPreflight.headers.get('access-control-allow-origin')).toBeNull();
      expect(blockedPreflight.headers.get('access-control-allow-methods')).toBeNull();
      expect(blockedPreflight.headers.get('access-control-allow-headers')).toBeNull();
      expect(blockedPreflight.headers.get('access-control-max-age')).toBeNull();
      expect(blockedPreflight.headers.get('vary')).toBe('Origin');

      // Unapproved malformed Origin header is safely ignored (no 500, no reflection)
      const badReqOrigin = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'not-a-url' },
      });
      expect(badReqOrigin.status).toBe(200);
      expect(badReqOrigin.headers.get('access-control-allow-origin')).toBeNull();
      expect(badReqOrigin.headers.get('access-control-allow-methods')).toBeNull();
      expect(badReqOrigin.headers.get('access-control-allow-headers')).toBeNull();
    });
  });
});
