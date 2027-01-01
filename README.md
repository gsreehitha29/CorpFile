# CorpFile

**Beyond Filings. Into Insights.**

CorpFile is a deterministic corporate filing intelligence platform that transforms raw company filings into normalized financial records, trend and risk assessments, evidence-backed executive reports, a read-only REST API, a downloadable 11-page PDF report, and a responsive business dashboard.

Company dataset: **Tarangini Packaging Private Limited** (synthetic corporate filing dataset).

---

## Live Application

- **Production Frontend (Vercel):** https://corp-file-a9b3ps9ud-sreehitha5.vercel.app
- **Backend Health Endpoint (Render):** https://corpfile-api.onrender.com/api/v1/health

> **Note:** The URLs above point to the currently deployed production build. Local improvements made after commit `44b85ac` will appear on those URLs only after a new deployment is triggered.

---

## Key Capabilities

- **Normalized Financial Analysis:** Converts reported rupee, lakh, and crore values into comparable INR lakhs with Indian number formatting (e.g., `₹102.30 L`, `-₹3.10 L`, `₹0.00 L`), detects exact duplicates, and resolves revised filings (`S1171` active vs. `S1166` superseded).
- **Missing-Year & Reliability-Aware Comparisons:** Keeps missing periods (`FY 2020-21`) explicitly blank rather than zero, breaks chart lines across reporting gaps, and marks unreliable year-on-year comparisons (`FY 2023-24` / `FY 2024-25`) as *Not reliably comparable* while preserving original reported figures.
- **Qualitative Risk Assessment:** Evaluates six financial and reporting-reliability areas using qualitative ratings and evidence-backed explanations, summarizing overall risk as **Moderate** (clearly distinguished from a credit score or probability of default).
- **Company History & Timeline:** Displays chronological corporate events extracted strictly from canonical filings (incorporation, director changes, share allotment, annual returns, loan registrations/repayments, and accounts filings), including neutral chronology notices where filing dates appear out of order.
- **Unified Filing Search:** Case-insensitive, trimmed partial search across filing IDs, director names, lenders, and event types with 100-character input validation and friendly empty/error states.
- **Executive Intelligence Report & 11-Page PDF Export:** Generates a deterministic, print-ready A4 PDF (`corpfile-tarangini-packaging-financial-report.pdf`) with 1 cover page, 10 report section pages, 29 traceable evidence records, and 10 assessment limitations using plain business language.

---

## Screenshots

*(Captured from the latest local build at `1440×900` desktop and `390×844` mobile viewports.)*

### Overview
![CorpFile Overview Desktop](docs/screenshots/overview-desktop.png)

### Financial Performance
![CorpFile Financial Performance](docs/screenshots/financial-performance-desktop.png)

### Risk Assessment
![CorpFile Risk Assessment](docs/screenshots/risk-assessment-desktop.png)

### Company Timeline
![CorpFile Company Timeline](docs/screenshots/company-timeline-desktop.png)

### Filings Explorer
![CorpFile Filings Explorer](docs/screenshots/filings-explorer-desktop.png)

### Company Intelligence Report & PDF Export
![CorpFile Company Intelligence Report](docs/screenshots/company-intelligence-report-desktop.png)

### Responsive Mobile View (`390×844`)
![CorpFile Overview Mobile](docs/screenshots/overview-mobile.png)

---

## Dashboard Modules

- **Overview (`#/overview`):** Headline financial position, key performance metrics, revenue and profit trend charts, qualitative risk snapshot, and plain-language data notices.
- **Financial Performance (`#/financial`):** Revenue, net profit/loss, margin, and reliable year-on-year growth charts, aligned revenue-vs-profit comparison, and year-by-year summary cards/table.
- **Risk Assessment (`#/risk`):** Overall financial risk rating, six qualitative category cards with full explanations, observable warning indicators (responsive table on desktop/tablet, stacked cards on mobile), and scope limitations.
- **Company Timeline (`#/timeline`):** Filterable chronological timeline built from canonical filing records (`All events`, `Directors`, `Shareholders`, `Loans`, `Financial filings`, `Other corporate events`).
- **Filings Explorer (`#/filings`):** Debounced unified search (max 100 characters), multi-facet filters, revised vs. superseded filing badges, and expandable filed records.
- **Evidence Explorer (`#/evidence`):** Traceable references separating values *Reported in filing*, *Calculated from reported figures*, and *Not available*, plus verification status filters.
- **Company Intelligence Report (`#/report`):** Interactive 10-section report with embedded charts, expandable detailed explanations, linked evidence references, and one-click PDF download.

*(Internal API health endpoints `/api/v1/health` and `/api/v1/health/data` remain active for monitoring and deployment checks, while developer diagnostics are excluded from customer-facing navigation.)*

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, custom CSS (dark & light themes) |
| Backend API | Node.js built-in `node:http`, TypeScript (`tsc -p tsconfig.server.json`) |
| PDF Generation | PDFKit (deterministic server-side A4 vector rendering) |
| Data Pipeline | Deterministic TypeScript scripts (zero LLM calculations) |
| Testing | Vitest (unit, API, PDF text-extraction, and SSR frontend tests) |
| Hosting Targets | Vercel (frontend) & Render (backend API) |

---

## Architecture Overview

```text
Raw Filings JSON (public/data/filings.json)
        │
        ▼
Deterministic Processing & Validation Pipeline (npm run process / analyze / assess / report)
  ├── Normalized Filings & Financial Summary
  ├── Data Quality Report
  ├── Financial Intelligence Metrics & Trends
  ├── Financial Risk Assessment
  └── Company Intelligence Report
        │
        ▼
Read-Only REST API (Node.js + TypeScript, /api/v1)
  ├── Company, Financial, Risk, Filings, Evidence & Report endpoints
  ├── Server-side 11-page PDF export (GET /api/v1/report/pdf)
  └── Health & OpenAPI documentation endpoints (/api/docs)
        │
        ▼
React Dashboard (Vite + TypeScript)
  └── Visual-first charts, unified search, timeline, evidence explorer & PDF download
```

---

## Data Reliability & Evidence Traceability

CorpFile never modifies source filing figures silently and never substitutes guesses for missing or questionable data:

- **Missing reporting period (`FY 2020-21`):** Preserved as missing (`null`) rather than zero; consecutive trend lines break across the gap.
- **Reporting-unit inconsistency (`S1239`, `FY 2023-24`):** Original declared values (`₹8.91 L` revenue, `₹0.77 L` profit) are retained without rescaling. Year-on-year growth against adjacent years is flagged *Not reliably comparable*.
- **Revised filings (`FY 2021-22`):** Only the revised primary filing (`S1171`) is used in financial summaries; the superseded original (`S1166`) remains visible for auditability.
- **Loan filing chronology (`S1190` / `S1102`):** Unexpected filing-date order is flagged neutrally as requiring clarification — filing dates may differ from actual transaction dates, and this is not presented as evidence of misconduct.
- **Reported vs. calculated values:** Every figure in the Evidence Explorer and PDF distinguishes values reported directly in filings from calculated ratios such as net profit margin.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` if you need to override defaults:

```env
# Leave as /api/v1 when using the Vite dev proxy (/api -> http://127.0.0.1:3001)
VITE_API_BASE_URL=/api/v1
```

Optional backend API variables:

- `PORT` — API server port (default: `3001`)
- `HOST` — API bind host (default: `127.0.0.1`)
- `CORS_ORIGIN` — Comma-separated allowed HTTP/HTTPS origins (defaults include `http://localhost:5173`)

### 3. Pre-generated Data Pipeline (Optional)

Processed JSON outputs are already committed in the repository. To regenerate from the source dataset:

```bash
npm run process   # Normalization, deduplication, revision resolution & validation
npm run analyze   # Financial growth, margins, trends & anomaly flags
npm run assess    # Risk assessment & company financial health
npm run report    # Evidence-backed company intelligence report
```

### 4. Start Backend API (Terminal 1)

```bash
npm run api
```

- API Base URL: `http://127.0.0.1:3001/api/v1`
- Interactive API Docs: `http://127.0.0.1:3001/api/docs`
- OpenAPI 3.1 JSON: `http://127.0.0.1:3001/api/docs/openapi.json`

### 5. Start Frontend Dashboard (Terminal 2)

```bash
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:3001`.

### 6. Build & Verify

```bash
npm run typecheck   # Strict TypeScript checking (tsc --noEmit)
npm test            # Run all Vitest test suites (including PDF text & page-count checks)
npm run build       # Type-check + production frontend build (dist/)
npm run build:api   # Compile production backend API (dist-server/)
npm run start:api   # Run compiled production backend API
```

---

## Troubleshooting

- **Service unavailable error in the dashboard:** Ensure `npm run api` is running on `127.0.0.1:3001` (or match `VITE_API_BASE_URL` to your backend port).
- **HTTP 503 on `/api/v1/health/data`:** Verify all processed JSON files exist and are valid.
- **Port already in use (`EADDRINUSE`):** Start the backend on an alternate port (e.g., `PORT=3002`) and point `VITE_API_BASE_URL` to it.
- **CORS error when calling the backend directly:** Add the exact frontend origin (scheme + host + optional port, no path) to `CORS_ORIGIN`.
