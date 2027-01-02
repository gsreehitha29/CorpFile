import type { DashboardRoute } from '../types/frontend.types.ts';

const ROUTES: readonly DashboardRoute[] = [
  'overview',
  'financial',
  'risk',
  'timeline',
  'filings',
  'evidence',
  'report',
  'health',
];

export interface Location {
  /** null when the address does not match a page. */
  route: DashboardRoute | null;
  path: string;
  /** Search text carried by links such as #/filings?q=S1239. */
  query: string;
}

/** Parse a URL hash. Never throws: the hash is user input. */
export function parseHash(hash: string): Location {
  const [rawPath, rawSearch = ''] = hash.replace(/^#\/?/, '').split('?', 2);
  const path = rawPath.replace(/\/+$/, '').trim();
  const route = path === '' ? 'overview' : (ROUTES.find((r) => r === path.toLowerCase()) ?? null);
  return { route, path, query: (new URLSearchParams(rawSearch).get('q') ?? '').slice(0, 100) };
}
