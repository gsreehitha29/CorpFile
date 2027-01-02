# CorpFile

CorpFile turns a company's filings into a page a CA, lawyer or business owner can read in a minute: how the company is doing, what to check first, and the filing behind every figure.

**Live app: https://corp-file.vercel.app**

API: [health check](https://corpfile-api.onrender.com/api/v1/health) · [docs](https://corpfile-api.onrender.com/api/docs). The API sleeps when idle; the app keeps working while it wakes up.

How AI was used: [ai-chats/README.md](ai-chats/README.md) · How it is built and why: [docs/architecture.md](docs/architecture.md)

![Overview on a laptop](docs/screenshots/overview-desktop.png)

The data is the made-up company supplied with the assignment, Tarangini Packaging Private Limited.

## What it found in the filings

| In the data | What CorpFile does |
|---|---|
| FY 2023-24 says ₹8.91 **lakh** between years of ₹638 L and ₹1,124.60 L | Shows it as filed, and says it would be ₹891 L if the filing meant crores. Leaves it out of growth |
| No accounts for FY 2020-21 | Leaves the year blank, never zero, and does not calculate growth across it |
| A loan repaid (30 Jun 2019) before it was registered (20 Jan 2020) | Flags the date order as a question for the lender |
| No annual return for 6 of 9 years | Warns that the shareholder count may be out of date |
| FY 2021-22 accounts filed twice, the second marked "Revised" | Uses S1171 and keeps S1166 visible as replaced |
| S1081 appears twice with different date formats | Removes the exact duplicate |
| Amounts in rupees, lakhs and crores | Converts to lakhs and keeps the original beside it |

## Pages

- **Overview:** the headline, four key figures, what to check, charts and company facts.
- **Financial Performance:** revenue, profit, growth and margin for each year.
- **Risk Assessment:** six areas rated in words, with the reason and source filings. Not a credit score.
- **Company Timeline:** every filing in date order.
- **Filings Explorer:** search by ID, person, lender or type. Links such as `/#/filings?q=S1239` open one filing.
- **Evidence Explorer:** the source of each figure, and whether it was reported or calculated.
- **Company Intelligence Report:** ten sections, also as an 11-page PDF.

| Phone | Filings |
|---|---|
| <img src="docs/screenshots/overview-mobile.png" alt="Overview on a phone" width="260"> | <img src="docs/screenshots/filings-explorer-desktop.png" alt="Filings Explorer" width="560"> |

## How it works

```text
public/data/filings.json
        |   npm run process / analyze / assess / report
        v
src/data/processed/*.json          cleaned, checked, committed
        |
        v
src/services/api/*                 one set of query services
     |                     |
Node API (Render)     bundled copy (browser)
     |                     |
     +---- React app ------+       API first; the copy if it is asleep for 2.5 s
```

React 19, TypeScript, Vite, a Node API with no framework, PDFKit and Vitest. No AI runs in the product: every figure comes from tested rules.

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
npm run report:pdf # Static PDF used when the API is asleep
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
