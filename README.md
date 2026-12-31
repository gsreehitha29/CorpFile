# CorpFile

**Beyond Filings. Into Insights.**

CorpFile is a deterministic corporate filing intelligence platform that transforms raw company filings into normalized data, financial intelligence, risk assessments, explainable evidence-backed reports, a read-only REST API, and an interactive company intelligence dashboard.

Company dataset: **Tarangini Packaging Private Limited** (synthetic dataset).

## Completed Milestones

- **M1:** Data Ingestion, Normalization, Deduplication, Revision Resolution & Validation (`npm run process`)
- **M2:** Financial Intelligence Engine (`npm run analyze`)
- **M3:** Financial Risk Intelligence & Company Assessment (`npm run assess`)
- **M4:** Evidence-Backed Financial Intelligence & Explainable Reporting (`npm run report`)
- **M5:** Company Intelligence API & Search Layer (`npm run api`)
- **M6:** Company Intelligence Dashboard — React + TypeScript + Vite Frontend (`npm run dev`)

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env` if you need to override the API base URL:

```env
# Leave as /api/v1 when using the Vite dev proxy (/api -> http://127.0.0.1:3001)
VITE_API_BASE_URL=/api/v1
```

Optional backend API variables:

- `PORT` — API server port (default: `3001`)
- `HOST` — API bind host (default: `127.0.0.1`)
- `CORS_ORIGIN` — Comma-separated allowed origins (defaults include `http://localhost:5173`)

### 3. Generate Pipeline Data Outputs (Optional — pre-generated in repo)

```bash
npm run process   # M1: normalized-filings, financial-summary, data-quality-report
npm run analyze   # M2: financial-intelligence
npm run assess    # M3: financial-risk-assessment
npm run report    # M4: company-intelligence-report
```

### 4. Start the Backend API (Terminal 1)

```bash
npm run api
```

- API base URL: `http://127.0.0.1:3001/api/v1`
- API docs (HTML): `http://127.0.0.1:3001/api/docs`
- OpenAPI 3.1 JSON: `http://127.0.0.1:3001/api/docs/openapi.json`

### 5. Start the Frontend Dashboard (Terminal 2)

```bash
npm run dev
```

Open **`http://localhost:5173`** in your browser. Vite proxies `/api` requests to `http://127.0.0.1:3001`.

### 6. Build & Verify

```bash
npm run typecheck   # Strict TypeScript type checking (tsc --noEmit)
npm test            # Run all M1–M6 Vitest suites
npm run build       # Type-check + production Vite bundle (dist/)
```

---

## Dashboard Modules (M6)

- **Overview (`#/overview`):** Company profile, executive summary, KPI cards, health vs risk distinction, and data-reliability caveats.
- **Financial Performance (`#/financial`):** Disjoint SVG trend charts (lines break across missing FY `2020-21`), YoY snapshot table, `CF-011` warning highlights, and per-year M2 detail lookup.
- **Risk Assessment (`#/risk`):** Six M3 risk categories, weighted ordinal score explanation, distress warning indicators, and scope limitations.
- **Filings (`#/filings`):** Searchable, filterable, paginated canonical filings preserving `S1171` (`revised_primary`) vs `S1166` (`superseded_by_revision`) and raw source records.
- **Evidence (`#/evidence`):** Filterable M4 evidence references distinguishing `quality_flagged` (`CF-011`), `source_reported`, `derived_from_m2`, and `missing`.
- **Intelligence Report (`#/report`):** Interactive 10-section M4 report viewer with linked evidence references and limitations.
- **System Health (`#/health`):** Live M5 API status and M1–M4 source file readability/schema validation matrix.

---

## Troubleshooting

- **"Unable to reach the CorpFile M5 API server"**: Ensure `npm run api` is running on `127.0.0.1:3001` before refreshing the dashboard.
- **HTTP 503 on `/api/v1/health/data`**: One or more M1–M4 JSON files are missing or invalid. Re-run `npm run process && npm run analyze && npm run assess && npm run report`.
- **Port conflict (`EADDRINUSE`)**: Stop the existing process or set `PORT=3002` (and update `VITE_API_BASE_URL` or `vite.config.ts` proxy target accordingly).
- **CORS error in direct mode**: Add your frontend origin to `CORS_ORIGIN` when starting `npm run api`.
