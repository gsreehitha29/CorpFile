# CorpFile M8 — Executive Summary PDF Export Design Specification

- **Status:** Phase 1 Inspection & Design Complete — **Awaiting Explicit Approval Before Implementation**
- **Baseline Commit:** `6a0bc64ed1c45dedc564788efae827ca04ea1215` (`main`)
- **Production Targets:** Vercel (frontend) → Render (Node.js `>=22` backend, `dist-server/api/server.js`)
- **Scope Constraint:** Zero M1–M4 data regeneration, zero recalculation of financial metrics/risk/evidence, zero breaking changes to existing M5 API contracts.

---

## 1. Inspected Source Report Structure (`company-intelligence-report.json`)

Top-level keys verified from [`src/data/processed/company-intelligence-report.json`](../src/data/processed/company-intelligence-report.json) and [`companyIntelligence.types.ts`](../src/services/companyIntelligence/companyIntelligence.types.ts):

- `company`: `Tarangini Packaging Private Limited`, `FY 2016-17 to FY 2024-25`, currency `INR`, normalized unit `lakhs`, synthetic source note (`"This company and every figure are made up."`).
- `reportMetadata`: milestone `M4`, version `1.0.0-m4`, generatedAt `2026-12-31T14:07:04.165Z`, `deterministicEngine: true`, `usesLlm: false`, `citationDisclaimer`.
- `executiveSummary`: `expectedYearsCount: 9`, `availableYearsCount: 8`, `missingYears: ["2020-21"]`, `overallFinancialHealthFromM3: "mixed_with_concerns"`, `overallRiskClassificationFromM3: "moderate"`, `compositeScoreFromM3: 45`, `majorPositiveObservations`, `majorNegativeObservations`, `importantDataReliabilityWarnings`, `keyEvidenceIds`, `summaryText`.
- `financialOverview`: `9` rows in `yearlySnapshot` (`2016-17` through `2024-25`, including missing `2020-21`).
- `performanceNarrative`: structured narrative observations across revenue, profit, margins, recovery/deterioration, and missing-year effects.
- `riskNarrative`: `6` risk categories + `4` distress indicators + overall explanation & aggregation methodology.
- `dataReliability`: `1` missing FY, `1` unresolved unit anomaly (`CF-011`), `1` revised/superseded group (`CF-008`: `S1171`/`S1166`), `1` resolved exact duplicate, `0` ambiguous groups, `1` chronology anomaly (`CF-012`), `7` other observations, `10` affected comparisons.
- `evidenceReferences`: `29` records (`EVD-001`–`EVD-029`; `20` `source_reported`, `8` `derived_from_m2`, `1` `missing`; `3` `quality_flagged`).
- `assessmentLimitations`: `dataLimitations` (`4`), `methodologyLimitations` (`3`), `scopeRestrictions` (`3`), `conclusionDisclaimer` (`198` chars).

### Exact 10 Report Sections (Actual Sizes Verified on Disk)

| Page | Section # | `sectionId` | Title | Summary Chars | `contentItems` | Max Item Chars | `evIds` | `limitations` | Total Chars |
|---:|---:|---|---|---:|---:|---:|---:|---:|---:|
| **1** | — | *(cover)* | Cover Page | — | — | — | — | — | — |
| **2** | 1 | `executive-summary` | Executive Summary | 415 | 11 | 227 | 16 | 3 | 2,616 |
| **3** | 2 | `company-financial-overview` | Company Financial Overview | 86 | 9 | 109 | 16 | 1 | 911 |
| **4** | 3 | `revenue-performance` | Revenue Performance | 261 | 7 | 488 | 8 | 2 | 2,717 |
| **5** | 4 | `profitability-analysis` | Profitability Analysis | 204 | 14 | 376 | 24 | 2 | **3,875** |
| **6** | 5 | `financial-trend-observations` | Financial Trend Observations | 299 | 5 | 380 | 5 | 1 | 1,364 |
| **7** | 6 | `financial-risk-assessment` | Financial Risk Assessment | 72 | 7 | 790 | 28 | 3 | 2,939 |
| **8** | 7 | `financial-distress-indicators` | Financial Distress Indicators | 119 | 4 | 465 | 21 | 2 | 1,984 |
| **9** | 8 | `data-reliability-and-reporting-limitations` | Data Reliability and Reporting Limitations | 221 | 4 | 537 | 8 | 4 | 2,863 |
| **10** | 9 | `filing-level-evidence-references` | Filing-Level Evidence References | 213 | **29** | 248 | 29 | 2 | **5,750** |
| **11** | 10 | `conclusion-and-assessment-limitations` | Conclusion and Assessment Limitations | 445 | 7 | 198 | 16 | **10** | 3,488 |

**Total pages: 11** (1 cover page + 10 section pages, strictly 1 section per A4 page).

### Unicode / Font Compatibility Check (Actual JSON Scan)

Scanning the full `company-intelligence-report.json` found only **three** non-ASCII code points:
- `U+2013` (`–`, en-dash): `11` occurrences — supported natively in PDF `WinAnsiEncoding`.
- `U+00D7` (`×`, multiplication sign): `33` occurrences — supported natively in `WinAnsiEncoding`.
- `U+2014` (`—`, em-dash): `14` occurrences — supported natively in `WinAnsiEncoding`.
- **No `₹` (`U+20B9`) or unsupported glyphs** exist in the M4 report JSON (it uses `INR` / `lakhs`). Built-in PDF standard fonts (`Helvetica`, `Helvetica-Bold`, `Helvetica-Oblique`, `Courier`) render 100% of characters cleanly with zero bundled font binaries.

---

## 2. PDF Library Evaluation & Recommendation

| Library | Pros | Cons | Verdict |
|---|---|---|---|
| **`pdfkit` + `@types/pdfkit`** | Pure JS, zero native/Chromium binaries, tiny footprint (~1 MB), low RAM (safe on Render 512 MB free tier), deterministic output, crisp vector cards/bars/tables, exact `addPage({ size: 'A4' })` and `heightOfString()` overflow verification, full NodeNext ESM compatibility. | Manual table/grid helper code (~150 lines) required for structured layout. | **RECOMMENDED** |
| `pdfmake` | Built-in declarative table layout. | Bundles ~1.5 MB font VFS, heavier runtime, clunkier TS/NodeNext ESM imports. | Alternative (not preferred) |
| `pdf-lib` | Good for editing existing PDFs. | Very low-level; lacks text wrapping/flow helpers; extra code for prose/tables. | Rejected |
| Puppeteer / Playwright | Full HTML/CSS rendering. | ~250–400 MB Chromium binary, Linux system lib dependencies, high RAM/cold-start failure risk on Render free tier. | Rejected |

**Dependency impact:**
- Production dependency: `pdfkit`
- Dev dependency: `@types/pdfkit`
- Zero changes to existing React/Vite frontend bundle (`dist/`).

---

## 3. A4 Page-by-Page Layout Design (Exact 11 Pages)

- **Page size:** A4 Portrait (`595.28 × 841.89 pt`).
- **Margins:** `left: 36 pt`, `right: 36 pt` (`contentWidth = 523.28 pt`).
- **Running header (Pages 2–11, `y = 20–42 pt`):** Company name left (`TARANGINI PACKAGING PRIVATE LIMITED · FY 2016-17 to FY 2024-25`), section pill right (`SECTION N OF 10`), subtle `0.75 pt` cyan/slate rule.
- **Running footer (Pages 2–11, `y = 804–822 pt`):** Left: `CorpFile · Deterministic M4 Intelligence Report v1.0.0-m4 · Not investment or credit advice`; Right: `Page X of 11`.
- **Usable body height (Pages 2–11):** `y = 54 pt` to `y = 790 pt` (**`736 pt`** strict vertical budget).
- **Palette (print-friendly light corporate theme):** Primary Navy `#0F172A`, Accent Teal `#0891B2`, Slate `#334155`, Muted `#64748B`, Surface `#F8FAFC`, Border `#CBD5E1`, Positive `#047857`, Warning `#B45309` / `#FFFBEB`, Negative `#B91C1C`.
- **Overflow guard:** Pure vector layout uses `doc.heightOfString()` calculations and enforces `autoFirstPage: false` + explicit `doc.addPage()` **exactly 11 times** (1 cover + 10 sections). An automated unit check will assert **every section finishes at `y <= 790 pt`** AND the resulting PDF contains **exact page count = 11** with zero content dropped.

### Page Mapping

1. **Page 1 — Cover Page:** Deep navy top brand band (`CorpFile — Beyond Filings. Into Insights.`), company title (`Tarangini Packaging Private Limited`), subtitle (`Executive Summary & Company Intelligence Report`), reporting period (`FY 2016-17 to FY 2024-25`), 4 KPI summary cards read verbatim from `executiveSummary` (`Financial Health: Mixed With Concerns`, `Overall Risk: Moderate (45.00 / 100)`, `Reporting Coverage: 8 / 9 FYs`, `Evidence Records: 29`), synthetic dataset notice, deterministic/no-LLM badge (`v1.0.0-m4`), generation timestamp, and compact 10-section Table of Contents showing Page numbers `2–11`.
2. **Page 2 — Section 1: Executive Summary:** Hero status strip (verbatim M3 classifications + coverage), `summaryText`, structured 2-column Positive vs Negative observations box, highlighted Data Reliability Warnings callout, complete `contentItems` (`11`), `limitations` (`3`), and `relatedEvidenceIds` (`16`) chip bar.
3. **Page 3 — Section 2: Company Financial Overview:** Metadata KPI strip (currency, unit, canonical/financial/non-financial counts), crisp 9-row **Yearly Financial Snapshot Table** (`FY 2016-17`–`2024-25`, highlighting missing `2020-21` and `CF-011` row `2023-24`), compact embedded **Revenue & Net Profit/Loss vector bar mini-charts** (drawn directly from `financialOverview.yearlySnapshot` — broken gap on `2020-21`, amber `CF-011` bar on `2023-24`, zero recalculation), complete `contentItems` (`9`), `limitations` (`1`), and `relatedEvidenceIds` (`16`).
4. **Page 4 — Section 3: Revenue Performance:** Section summary, compact YoY growth summary callout (verbatim from `performanceNarrative.revenueTrends`, noting `CF-011`-distorted FY `2024-25`), complete `contentItems` (`7`, max 488 chars), `limitations` (`2`), and `relatedEvidenceIds` (`8`).
5. **Page 5 — Section 4: Profitability Analysis** *(dense — 14 items, 3,875 chars)*: Section summary, compact 2-column or tight `6.9–7.3 pt` structured observation blocks preserving **all 14 `contentItems` verbatim** (~420–500 pt), `limitations` (`2`), and `relatedEvidenceIds` (`24`).
6. **Page 6 — Section 5: Financial Trend Observations:** Section summary, trend highlight strip, complete `contentItems` (`5`), `limitations` (`1`), and `relatedEvidenceIds` (`5`).
7. **Page 7 — Section 6: Financial Risk Assessment:** Composite score horizontal bar (`45.00 / 100`, non-predictive disclaimer), compact 6-row **Risk Categories Table** (`Category | Classification | Score | Weight | Contribution | Quality Flag`), complete `contentItems` (`7`, max 790 chars) in tight structured blocks, `limitations` (`3`), and `relatedEvidenceIds` (`28`).
8. **Page 8 — Section 7: Financial Distress Indicators:** 4 structured indicator cards (`RI-001`–`RI-004` with severity badge, FYs, filing IDs, caveat), complete `contentItems` (`4`), `limitations` (`2`), and `relatedEvidenceIds` (`21`).
9. **Page 9 — Section 8: Data Reliability and Reporting Limitations:** 4-card status strip (`CF-009` Missing FY, `CF-011` Unit Anomaly, `CF-008` Revised `S1171`/`S1166`, `CF-012` Chronology Warning), complete `contentItems` (`4`), `limitations` (`4`), and `relatedEvidenceIds` (`8`).
10. **Page 10 — Section 9: Filing-Level Evidence References** *(densest — 29 items, 5,750 chars)*: Compact full-width **29-row Evidence Table** (`EVD ID | FY | Filing | Metric | Origin | Value | Unit | Role | Primary | Source Reference`, `6.2–6.5 pt` font, ~16–18 pt/row ≈ `500–530 pt` total, color-coded `quality_flagged` amber rows for `EVD-020`–`022`, `derived_from_m2` clearly distinguished from `source_reported`), summary line, citation disclaimer, and `limitations` (`2`). Every single `EVD-001`–`EVD-029` record is retained with zero omission.
11. **Page 11 — Section 10: Conclusion and Assessment Limitations:** Final M3 assessment summary strip, complete `contentItems` (`7`), all **10** `limitations` grouped cleanly under Data (`4`), Methodology (`3`), and Scope (`3`), prominent `conclusionDisclaimer` box (not investment/lending/credit advice), and `relatedEvidenceIds` (`16`).

---

## 4. API Endpoint Design

### New Endpoint: `GET /api/v1/report/pdf`
- Reuses existing `ReportApiService` / `DataAccessService` (`getCompanyReport()`) — reads the cached, validated M4 JSON verbatim with zero recalculation.
- **Response Headers (`200 OK`):**
  - `Content-Type: application/pdf`
  - `Content-Disposition: attachment; filename="corpfile-tarangini-packaging-m4-report.pdf"` *(filename sanitized deterministically from `report.company.name`)*
  - `Content-Length: <buffer.byteLength>`
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
- **CORS Update (`src/api/middleware/cors.middleware.ts`):** Add `Access-Control-Expose-Headers: Content-Disposition` for approved origins (and no-Origin requests) so Vercel cross-origin `fetch()` can read the server-suggested filename.
- **`HEAD` Support:** Sets identical headers and ends with empty body.
- **Error Handling:** Uses existing `ApiError` / `sendErrorResponse()` (e.g., `503 DATA_SOURCE_UNAVAILABLE` if M4 report JSON is unavailable; never leaks stack traces or paths).
- **Backward Compatibility:** `GET /api/v1/report` and `GET /api/v1/report/sections/:sectionId` remain **100% unchanged**.
- **OpenAPI Spec (`src/api/docs/openapi.ts`):** Add `/api/v1/report/pdf` documenting `200 application/pdf` and `503`.

---

## 5. Frontend Design (`ReportPage.tsx` & `apiClient.ts`)

1. **`src/frontend/services/apiClient.ts`:** Add `downloadReportPdf(): Promise<{ blob: Blob; filename: string }>` using existing `baseUrl` and `fetchFn`:
   - Requests `GET ${baseUrl}/report/pdf` with `Accept: application/pdf`.
   - On network failure → throws `CorpFileApiError(0, 'NETWORK_UNAVAILABLE', ...)`.
   - On non-OK response → parses JSON error envelope when present and throws `CorpFileApiError(status, code, message)`.
   - Validates `Content-Type` includes `application/pdf` before returning `response.blob()`.
   - Parses filename safely from `Content-Disposition` with deterministic fallback `'corpfile-executive-report.pdf'`.
2. **`src/frontend/pages/ReportPage.tsx`:**
   - Add a clearly visible **"Download PDF"** button in the Report header bar (alongside normal section navigation so viewing is never blocked).
   - Independent local states: `isDownloading` (`"Generating PDF..."`, disabled button while in flight) and `downloadError` (dismissible inline error banner if generation fails).
   - Creates temporary `URL.createObjectURL(blob)`, triggers `<a download={filename}>` click, and revokes the object URL immediately.

---

## 6. Planned Files to Create / Modify (After Approval)

**Dependencies (`package.json` + `package-lock.json`):**
- Add `pdfkit` (`dependencies`) and `@types/pdfkit` (`devDependencies`).

**New Files:**
- `src/services/api/reportPdfService.ts` — pure deterministic `generateReportPdf(report: CompanyIntelligenceReport): Promise<{ buffer: Buffer; pageCount: number; filename: string }>` (placed inside `src/services/api/` so `tsconfig.server.json` automatically compiles it into `dist-server/` with zero extra config changes).
- `src/tests/reportPdf.test.ts` — focused PDF structure, page-count, content-completeness, and header tests.

**Modified Files:**
- `src/api/controllers/report.controller.ts` — add `downloadReportPdf`.
- `src/api/routes/report.routes.ts` — register `GET /api/v1/report/pdf`.
- `src/api/middleware/cors.middleware.ts` — add `Access-Control-Expose-Headers: Content-Disposition`.
- `src/api/docs/openapi.ts` — document `/api/v1/report/pdf`.
- `src/frontend/services/apiClient.ts` — add `downloadReportPdf()`.
- `src/frontend/pages/ReportPage.tsx` — add `Download PDF` button, loading state, and non-blocking error banner.
- `src/tests/api.test.ts` — add `/api/v1/report/pdf` endpoint check and update OpenAPI path count (`16` → `17`).
- `src/tests/frontend.test.tsx` — add `Download PDF` button & `apiClient.downloadReportPdf()` test.

**Files Strictly Untouched:**
- All M1–M4 source files & all 6 approved generated JSON artifacts.
- `render.yaml`, `tsconfig.server.json`, `vite.config.ts`, M5 existing JSON endpoints & response schemas.

---

## 7. Test & Verification Strategy

1. **PDF Structural & Content Integrity (`src/tests/reportPdf.test.ts`):**
   - Valid `%PDF-` header and `%%EOF` trailer; non-empty buffer.
   - **Exact page count = 11** verified via both `pdfkit` `bufferedPageRange().count` AND raw `/Type /Page\b` dictionary count (excluding `/Type /Pages`).
   - Decompress FlateDecode streams via Node built-in `node:zlib.inflateSync` to confirm presence of:
     - Company name (`Tarangini Packaging Private Limited`) and reporting period (`FY 2016-17 to FY 2024-25`).
     - All **10 section titles** in exact order (`Executive Summary` … `Conclusion and Assessment Limitations`).
     - Key figures (`1124.6`, `102.3`, `8.91`, `0.77`, `45`, `mixed_with_concerns`, `moderate`, `2020-21`, `S1171`, `S1166`, `CF-009`, `CF-011`, `CF-012`).
     - All **29 evidence IDs** (`EVD-001` through `EVD-029`).
     - Deterministic page budget assertion confirming no section overflows onto a 12th page.
2. **API Contract Tests (`src/tests/api.test.ts`):**
   - `GET /api/v1/report/pdf` → `200`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="..."`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
   - `HEAD /api/v1/report/pdf` → `200`, identical headers, empty body.
   - Missing M4 source → `503 DATA_SOURCE_UNAVAILABLE`.
   - Existing `GET /api/v1/report` and `/api/v1/report/sections/:sectionId` unchanged.
3. **Frontend Tests (`src/tests/frontend.test.tsx`):**
   - `Download PDF` button renders cleanly inside `ReportViewer`.
   - `apiClient.downloadReportPdf()` returns blob + parsed filename on `200` and throws `CorpFileApiError` on failure/network outage without fabricating data.
4. **Full Build, Regression & Hash Checks:**
   - `npm test`, `npm run typecheck`, `npm run build`, `npm run build:api`, `npm ci --include=dev --dry-run`.
   - Start compiled `node dist-server/api/server.js` and save a real downloaded PDF to scratch for inspection (confirm opens cleanly, exact 11 pages, readable layout).
   - Verify all **6 M1–M4 artifact SHA-256 hashes** remain byte-for-byte identical.
   - Browser check clicking **Download PDF** on `/#/report` confirming loading/download flow and zero console errors.

---

## 8. Open Confirmation Before Phase 2 Implementation

Please confirm approval to proceed with:
1. Installing **`pdfkit`** and **`@types/pdfkit`** (updating `package.json` and `package-lock.json`).
2. Implementing the files listed in Section 6.
3. Running the full test, build, compiled runtime, browser, and SHA-256 integrity checks.
