# CorpFile — M7 Deployment Readiness & Pre-Deployment Implementation Report

- **Date:** `2027-01-01`
- **Resolved Scope:** `M7-ISS-001`, `M7-ISS-002` (including URL + dot-segment CORS hardening), `M7-ISS-005`, `M7-ISS-006`, and `M7-ISS-010`
- **Deferred Scope:** `M7-ISS-003`, `M7-ISS-004`, `M7-ISS-007`, `M7-ISS-008`, and `M7-ISS-009` (informational)
- **Git Baseline:** `7ef329417dfd6ee9f623a0f077d6a58654a04657` (`main`)
- **Cloud Deployment Executed:** **NO** (local & configuration validation complete; awaiting Render/Vercel provisioning)

---

## 1. Summary of Changes

Implemented production deployment readiness and pre-deployment security/responsiveness fixes without modifying M1–M4 artifacts, financial calculations, risk scoring, evidence semantics, or API response schemas:

- **`M7-ISS-001` — Resolved:** Added standalone backend TypeScript build (`tsconfig.server.json` → `dist-server/`), `build:api` and `start:api` scripts, Node `>=22.0.0` engine requirement, `render.yaml` blueprint, expanded `.env.example`, and `docs/deployment.md`.
- **`M7-ISS-002` — Resolved:** Added pure runtime config helper (`src/api/config.ts`) preserving `127.0.0.1:3001` local defaults, validating `PORT` (`1..65535` integer), strictly validating `CORS_ORIGIN` (URL constructor + raw pre-parse dot-segment/path/backslash guard, rejecting wildcards, non-HTTP(S) schemes, credentials, queries, fragments, and non-root paths), and adding idempotent `SIGTERM`/`SIGINT` shutdown handling in `src/api/server.ts`.
- **`M7-ISS-005` — Resolved & Source-Reviewed:** Added `X-Frame-Options: DENY` to `/api/docs` and `/api/docs/openapi.json` (`src/api/app.ts`), ensured disallowed origins receive `Vary: Origin` with no `Allow-Origin`/`Allow-Methods`/`Allow-Headers`/`Max-Age` headers (`src/api/middleware/cors.middleware.ts`), and changed `OPENAPI_SPEC.servers` to relative `'/'` (`src/api/docs/openapi.ts`).
- **`M7-ISS-006` — Resolved & Source-Reviewed:** Updated `matchRoute()` (`src/api/routes/router.ts`) so malformed percent-encoding returns HTTP `400 INVALID_PARAMETER` with a clear, safe message while preserving valid `200` and unknown `404` responses.
- **`M7-ISS-010` — Resolved & Source-Reviewed:** Added responsive header CSS rules (`src/frontend/styles/dashboard.css`) at `<=900px` and `<=640px` so the company name remains fully readable with zero overlap or horizontal overflow across `390×844`, `768×1024`, and `1440×900`.

---

## 2. `M7-ISS-001` Implementation Details

- **`tsconfig.server.json`**: Compiles backend-only modules (`src/api/**/*.ts`, `src/services/api/**/*.ts`, `src/utils/dateUtils.ts`, `src/types/**/*.ts`, `src/services/companyIntelligence/companyIntelligence.types.ts`) with `target: ES2022`, `lib: ["ES2022"]`, `module: NodeNext`, `moduleResolution: NodeNext`, `rewriteRelativeImportExtensions: true`, `outDir: ./dist-server`, `rootDir: ./src`, `types: ["node"]`. Excludes `src/frontend` and `src/tests`.
- **`package.json`**: Added `"engines": { "node": ">=22.0.0" }`, `"build:api": "tsc -p tsconfig.server.json"`, and `"start:api": "node dist-server/api/server.js"`. Existing scripts preserved unchanged.
- **`.gitignore`**: Added `dist-server/`.
- **`render.yaml`**: Defines Node web service `corpfile-api` (`rootDir: .`, `buildCommand: npm ci --include=dev && npm run build:api`, `startCommand: npm run start:api`, `healthCheckPath: /api/v1/health`, `autoDeploy: true`, `NODE_VERSION: "22.15.0"`, `HOST: "0.0.0.0"`, `CORS_ORIGIN: sync: false`). No credentials or placeholder URLs hardcoded.
- **`vercel.json`**: Intentionally **omitted** because `src/frontend/App.tsx` uses hash-based routing (`window.location.hash`) and production calls Render directly via build-time `VITE_API_BASE_URL` (documented in `docs/deployment.md`).
- **`.env.example`**: Expanded to document frontend build-time (`VITE_API_BASE_URL`) and backend runtime (`HOST`, `PORT`, `CORS_ORIGIN`) variables with local defaults separated from production values.
- **`docs/deployment.md`**: Step-by-step Vercel → Render → committed JSON deployment guide.

---

## 3. `M7-ISS-002`, `M7-ISS-005`, `M7-ISS-006` & `M7-ISS-010` Details

- **`src/api/config.ts`**:
  - `resolveHost()`: Defaults to `'127.0.0.1'` when unset/blank; trims explicit overrides (e.g., `'0.0.0.0'`).
  - `resolvePort()`: Defaults to `3001` when unset/blank; requires `/^\d+$/` integer in `1..65535`; throws clear `Error` for invalid values.
  - `validateAndNormalizeOrigin()`: Strips trailing slashes, enforces `/^https?:\/\/[^/?#\\]+$/i` *before* `new URL(...)` (blocking raw and encoded dot-segments like `/%2e%2e`, `/%2e`, `/a/..`, `/..`, `/.`, `/a/../`, and `/./dashboard`), rejects wildcards (`*`, `*.vercel.app`, `%2a`), queries/fragments (including bare `?`/`#`), credentials, non-HTTP(S) schemes, and non-root paths, returning canonical `parsed.origin`.
  - `parseCorsOrigins()`: Preserves `undefined` (localhost defaults) when unset/blank; strictly validates every non-empty entry on explicit config, throwing on invalid entries and deduplicating valid origins.
- **`src/api/middleware/cors.middleware.ts`**: Reflects normalized origin only for approved origins with `Vary: Origin`, `Allow-Methods`, `Allow-Headers`, and `Max-Age`. Disallowed origins receive `Vary: Origin` with **no** `Allow-*` or `Max-Age` headers. Requests without `Origin` retain existing behavior.
- **`src/api/app.ts` & `src/api/docs/openapi.ts`**: `X-Frame-Options: DENY` added to `/api/docs` and `/api/docs/openapi.json`; OpenAPI `servers[0].url` changed to relative `'/'`.
- **`src/api/routes/router.ts`**: Throws `ApiError(400, 'INVALID_PARAMETER', 'Malformed URL encoding in route parameter.')` on `decodeURIComponent` failure.
- **`src/frontend/styles/dashboard.css`**: Responsive header wrapping rules at `<=900px` and two-row stacked mobile layout at `<=640px`.

---

## 4. Exact Files Created & Modified

**Created:**
- `tsconfig.server.json`
- `render.yaml`
- `docs/deployment.md`
- `src/api/config.ts`
- `src/tests/serverConfig.test.ts`
- `reports/m7-deployment-implementation-report.md`

**Modified:**
- `.gitignore`
- `package.json`
- `.env.example`
- `src/api/app.ts`
- `src/api/docs/openapi.ts`
- `src/api/middleware/cors.middleware.ts`
- `src/api/routes/router.ts`
- `src/api/server.ts`
- `src/frontend/styles/dashboard.css`
- `src/tests/api.test.ts`

---

## 5. Validation Status & Results

| Check | Status | Result |
|---|---|---|
| `npm test` | **Locally validated (PASS)** | **12/12 test files, 90/90 tests passed** (includes `serverConfig.test.ts` 7/7 and `api.test.ts` 10/10) |
| `npm run typecheck` | **Locally validated (PASS)** | 0 errors |
| `npm run build` | **Locally validated (PASS)** | Clean Vite production bundle (`dist/assets/index-DWVkmKHZ.css` 19.89 kB, JS 305.10 kB / 89.22 kB gzip) |
| `npm run build:api` | **Locally validated (PASS)** | 0 errors; 38 `.js` files emitted into `dist-server/` (zero frontend/test files; `.ts` imports rewritten to `.js`) |
| `npm ci --include=dev --dry-run` | **Locally validated (PASS)** | `package-lock.json` synchronized with `package.json` |
| Compiled backend runtime (`node dist-server/api/server.js`) | **Locally validated (PASS)** | Cold startup **574.63 ms** (vs. 6,085 ms via `npx tsx`). Verified `200` on health/overview/risk/`S1239`/report, `X-Frame-Options: DENY` on docs, relative OpenAPI server `/`, approved vs disallowed CORS preflight, `400 INVALID_PARAMETER` on `%E0%A4%A`, `404` on `/api/v1/unknown`, and exit `1` on invalid `PORT` / `CORS_ORIGIN` |
| Browser responsive header verification | **Locally validated (PASS)** | Verified `1440×900`, `768×1024`, and `390×844` (dark & light themes) with zero truncation, zero overlap, zero horizontal overflow, and zero console errors |
| `render.yaml` structure | **Configuration validated (PASS)** | Correct `rootDir`, `buildCommand`, `startCommand`, `healthCheckPath: /api/v1/health`, `autoDeploy: true`, `HOST: 0.0.0.0`, `NODE_VERSION: 22.15.0`, `CORS_ORIGIN` (`sync: false`), zero secrets |
| `vercel.json` | **N/A (intentionally omitted)** | Hash-based routing needs no SPA rewrite; `VITE_API_BASE_URL` configures Render endpoint directly |
| POSIX `SIGTERM`/`SIGINT` graceful shutdown | **Not tested on Windows** | Handlers registered & idempotent; verify on Linux/Render |
| Live Render / Vercel cloud deployment | **Not yet deployed** | Awaiting hosting configuration details and account provisioning |
| M1–M4 pipeline scripts | **Not executed** | Intentionally skipped to protect baseline artifacts |

---

## 6. M1–M4 Baseline SHA-256 Integrity

All six approved baseline hashes match byte-for-byte:

| Artifact | SHA-256 | Match |
|---|---|---|
| `src/data/processed/normalized-filings.json` | `7CECF2AD3A47B5350F32562B4E186E993E6337CA583662297CF6CD173F1BEA22` | YES |
| `src/data/processed/financial-summary.json` | `D5E4750436605CABAB405EA63E4BD8999CAE82A1AC7693257B59B6A619F29E3F` | YES |
| `reports/data-quality-report.json` | `7FBF4931A72D0C7380A1A41A38822371024D414A5C41E929FC09410F2DB014A3` | YES |
| `src/data/processed/financial-intelligence.json` | `9479E36D247627583C6BC4B310274E676EFDCA77E6746B5375AA29D71E1BFA7A` | YES |
| `src/data/processed/financial-risk-assessment.json` | `DC105BAE92B013031D0BB001A8C6C61ADD5EB5B52CAEE196A8812E24351B64BE` | YES |
| `src/data/processed/company-intelligence-report.json` | `FB6DEA468C352B784CC127C61019C315D6395EA61CB5B7E90636A1E29826761C` | YES |

---

## 7. Remaining Prerequisites & Hosting-Level Follow-Up Considerations

- **Cloud deployment (not yet performed):**
  1. Provision Render web service from `render.yaml` and confirm `/api/v1/health` returns `200`.
  2. Deploy Vercel with build-time `VITE_API_BASE_URL=https://<render-service>.onrender.com/api/v1`.
  3. Set `CORS_ORIGIN=https://<vercel-app>.vercel.app` (no trailing slash) in Render and restart/redeploy.
  4. Note: Render free-tier services sleep on idle (first request incurs cold-start wake delay).
- **Edge/hosting-level security controls (NOT implemented in application code):**
  - Configure `Content-Security-Policy` (CSP), `Strict-Transport-Security` (HSTS), and rate limiting at the hosting/CDN/reverse-proxy layer for production traffic.
- **Deferred low/informational issues:** `M7-ISS-003`, `M7-ISS-004`, `M7-ISS-007`, `M7-ISS-008`, `M7-ISS-009`.
