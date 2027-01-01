import { ApiError } from '../middleware/error.middleware.ts';
import type { RouteDefinition } from '../types/api.types.ts';

export interface MatchedRoute {
  route: RouteDefinition;
  params: Record<string, string>;
}

/** Deterministic exact/param segment matcher for read-only GET routes. */
export function matchRoute(
  routes: readonly RouteDefinition[],
  pathname: string,
): MatchedRoute | null {
  const pathSegments = pathname.split('/').filter(Boolean);

  for (const route of routes) {
    const patternSegments = route.pattern.split('/').filter(Boolean);
    if (patternSegments.length !== pathSegments.length) {
      continue;
    }

    const params: Record<string, string> = {};
    let matched = true;

    for (let i = 0; i < patternSegments.length; i += 1) {
      const pSeg = patternSegments[i];
      const uSeg = pathSegments[i];

      if (pSeg.startsWith(':')) {
        try {
          params[pSeg.slice(1)] = decodeURIComponent(uSeg);
        } catch {
          throw new ApiError(
            400,
            'INVALID_PARAMETER',
            'Malformed URL encoding in route parameter.',
          );
        }
      } else if (pSeg !== uSeg) {
        matched = false;
        break;
      }
    }

    if (matched) {
      return { route, params };
    }
  }

  return null;
}
