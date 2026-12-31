# CorpFile — Dataset Analysis (`public/data/filings.json`)

> **Source dataset:** `public/data/filings.json` (downloaded unmodified from `https://careers.filesure.in/public/data/filings.json`)
> **Company:** Tarangini Packaging Private Limited
> **Source disclaimer (`note`):** `"This company and every figure are made up."`

---

## 1. High-Level Summary

| Metric | Value |
|---|---|
| Total raw filing records | **19** |
| Unique filing IDs | **18** (`S1081` appears twice) |
| Distinct filing categories (`form`) | **8** |
| Accounts records (raw / canonical / primary FYs) | **10 / 9 / 8** |
| Non-financial records | **9** |
| Financial years covered by Accounts filings | **8** (`2016-17` through `2024-25`, excluding `2020-21`) |
| Missing financial years (Accounts) | **1** (`2020-21`) |
| Date formats observed | **2** (`YYYY-MM-DD`: 18 records, `DD/MM/YYYY`: 1 record) |
| Invalid calendar dates | **0** |
| Monetary units used in Accounts filings | **3** (`rupees`, `lakhs`, `crores`) |
| Exact duplicate filing groups | **1** (`S1081`, 2 records) |
| Conflicting duplicate IDs | **0** |
| Revised filing groups | **1** (FY `2021-22`: `S1166` original, `S1171` revised) |
| Chronology anomalies detected | **1** (`S1102` loan registered vs `S1190` loan repaid) |
| Suspected unit anomalies detected | **1** (`S1239`, FY `2023-24`) |
| Net loss years (negative profit, valid) | **2** (FY `2016-17`, FY `2019-20`) |

---

## 2. Filing Categories & Schema Breakdown

| Category (`form`) | Raw Count | Unique IDs | Record Type | Fields Present |
|---|---|---|---|---|
| `Accounts` | 10 | 9 | Financial | `id`, `form`, `filed`, `financial_year`, `unit`, `revenue`, `profit`, optional `note` (`S1171` only) |
| `Annual return` | 3 | 3 | Non-financial | `id`, `form`, `filed`, `financial_year`, `shareholders` |
| `Incorporation` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `directors`, `capital_inr` |
| `Share allotment` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `shares`, `raised_inr` |
| `Loan registered` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `lender`, `amount_inr` |
| `Loan repaid` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `lender`, `amount_inr` |
| `Director left` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `name` |
| `Director joined` | 1 | 1 | Non-financial | `id`, `form`, `filed`, `financial_year` (`null`), `name` |

---

## 3. Field Data Types & Nullability

| Field | Observed Types | Null / Missing Values | Scope |
|---|---|---|---|
| `id` | `string` | 0 null/missing | All 19 records |
| `form` | `string` | 0 null/missing | All 19 records |
| `filed` | `string` | 0 null/missing | All 19 records |
| `financial_year` | `string \| null` | **6 null** (event-driven filings: `S1001`, `S1077`, `S1102`, `S1130`, `S1131`, `S1190`) | All 19 records |
| `unit` | `string` | 0 null/missing within Accounts | `Accounts` (10) |
| `revenue` | `number` | 0 null/missing within Accounts | `Accounts` (10) |
| `profit` | `number` | 0 null/missing within Accounts | `Accounts` (10) |
| `note` | `string` (optional) | Absent on 9 of 10 Accounts records; `"Revised"` on `S1171` | `Accounts` (1) |
| `shareholders` | `number` | 0 null/missing within Annual return | `Annual return` (3) |
| `directors` | `string[]` | 0 null/missing | `Incorporation` (1) |
| `capital_inr` | `number` | 0 null/missing | `Incorporation` (1) |
| `shares` | `number` | 0 null/missing | `Share allotment` (1) |
| `raised_inr` | `number` | 0 null/missing | `Share allotment` (1) |
| `lender` | `string` | 0 null/missing | `Loan registered` / `Loan repaid` (2) |
| `amount_inr` | `number` | 0 null/missing | `Loan registered` / `Loan repaid` (2) |
| `name` | `string` | 0 null/missing | `Director left` / `Director joined` (2) |

---

## 4. Date Format Analysis

- **ISO-8601 (`YYYY-MM-DD`)**: 18 records.
- **Indian / DMY (`DD/MM/YYYY`)**: 1 record — `S1081` (raw index 6) with `"29/10/2019"`, which normalizes to `"2019-10-29"`.
- **Invalid calendar dates**: None.
- **Date range across raw records**: `2016-07-11` (`S1001`) to `2025-10-30` (`S1266`).

---

## 5. Financial Units & Accounts Progression

| FY | Filing ID | Filed Date | Raw Unit | Raw Revenue | Raw Profit | Revenue (INR Lakhs) | Profit (INR Lakhs) | Notes / Flags |
|---|---|---|---|---:|---:|---:|---:|---|
| `2016-17` | `S1014` | `2017-10-28` | `rupees` | 1,840,000 | -310,000 | **18.4** | **-3.1** | Unit converted (`÷ 100,000`); valid net loss |
| `2017-18` | `S1042` | `2018-10-30` | `lakhs` | 96.4 | 4.1 | **96.4** | **4.1** | — |
| `2018-19` | `S1081` | `2019-10-29` (`29/10/2019`) | `lakhs` | 214.7 | 18.2 | **214.7** | **18.2** | Exact duplicate resolved (1 canonical retained) |
| `2019-20` | `S1129` | `2021-01-12` | `lakhs` | 198.3 | -22.6 | **198.3** | **-22.6** | Valid net loss; filed ~10 months after FY end |
| `2020-21` | *(missing)* | — | — | — | — | — | — | **No Accounts filing present** (never fabricated as 0) |
| `2021-22` | `S1166` | `2022-10-27` | `lakhs` | 402.9 | 31.5 | 402.9 | 31.5 | Original filing (superseded by `S1171`, preserved) |
| `2021-22` | `S1171` | `2022-12-15` | `lakhs` | 412.9 | 29.8 | **412.9** | **29.8** | **Primary** (`note: "Revised"`) |
| `2022-23` | `S1204` | `2023-10-29` | `crores` | 6.38 | 0.54 | **638** | **54** | Unit converted (`× 100`) |
| `2023-24` | `S1239` | `2024-10-30` | `lakhs` | 8.91 | 0.77 | **8.91** | **0.77** | **Suspected unit mislabeling** (see Section 6.4) |
| `2024-25` | `S1266` | `2025-10-30` | `lakhs` | 1124.6 | 102.3 | **1124.6** | **102.3** | — |

---

## 6. Independently Verified Observations & Anomalies

### 6.1 Exact Duplicate — `S1081` (`CF-001`, `CF-004`)
- Raw index `6`: `filed: "29/10/2019"`, `financial_year: "2018-19"`, `unit: "lakhs"`, `revenue: 214.7`, `profit: 18.2`.
- Raw index `7`: `filed: "2019-10-29"`, `financial_year: "2018-19"`, `unit: "lakhs"`, `revenue: 214.7`, `profit: 18.2`.
- After normalizing `filed` dates to ISO-8601 (`2019-10-29`), all comparable fields are identical.
- **Handling:** Raw index `7` (already ISO formatted) is selected as canonical; raw index `6` is archived verbatim in `archivedExactDuplicates` and linked via `mergedSourceIndices: [6, 7]`.

### 6.2 Revised Filing — FY `2021-22` (`S1166` vs `S1171`, `CF-008`)
- `S1166` (filed `2022-10-27`): revenue `402.9` lakhs, profit `31.5` lakhs, no `note`.
- `S1171` (filed `2022-12-15`): revenue `412.9` lakhs, profit `29.8` lakhs, `note: "Revised"`.
- **Handling:** `S1171` is selected as `revised_primary` for FY `2021-22` (`financial-summary.json`). `S1166` is preserved in `normalized-filings.json` with `revision.status: "superseded_by_revision"` and `supersededByFilingId: "S1171"`.

### 6.3 Missing Financial Year — FY `2020-21` (`CF-009`)
- Contiguous Accounts reporting span is `2016-17` to `2024-25` (9 years).
- Only 8 years have Accounts filings; **`2020-21` is completely absent**.
- **Handling:** Listed explicitly in `financial-summary.json` under `coverage.missingYears` and flagged as a `Warning` (`CF-009`) in `data-quality-report.json`. No zero or interpolated figures are created.
- **Additional observation (`CF-010`):** Annual returns are present only for `2016-17`, `2017-18`, and `2022-23` (missing for `2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25`).

### 6.4 Suspected Unit Mislabeling — `S1239` (FY `2023-24`, `CF-011`) *(Newly Discovered)*
- `S1239` declares `"unit": "lakhs"`, `"revenue": 8.91`, and `"profit": 0.77`.
- Compared to adjacent years (`2022-23`: `638` lakhs revenue / `54` lakhs profit; `2024-25`: `1124.6` lakhs revenue / `102.3` lakhs profit), `8.91` lakhs is `< 1.4%` of the prior year and `< 0.8%` of the next year.
- If the underlying values were actually denominated in **crores**, they would equal `891` lakhs revenue and `77` lakhs profit—fitting smoothly between `2022-23` and `2024-25`!
- **Handling:** Because data processing must never silently alter source values or guess units, `S1239` is normalized strictly per its stated unit (`8.91` and `0.77` lakhs) and flagged as an unresolved `Warning` (`CF-011`, `unit_anomaly`) affecting financial calculations.

### 6.5 Chronology Anomaly — Loan Lifecycle (`S1102` vs `S1190`, `CF-012`)
- `S1102` (`Loan registered`, `Sample Bank`, `12,000,000` INR): filed **`2020-01-20`**.
- `S1190` (`Loan repaid`, `Sample Bank`, `12,000,000` INR): filed **`2019-06-30`**.
- The repayment precedes registration by ~204 days. Notably, filing ID `S1190` is numerically after `S1171` (Dec 2022) and before `S1204` (Oct 2023), further indicating the date `2019-06-30` is suspicious.
- **Handling:** Both original dates are preserved verbatim; flagged as an unresolved `Warning` (`CF-012`, `chronology_anomaly`).

### 6.6 Delayed Filing Observation — `S1129` (FY `2019-20`, `CF-006`)
- `S1129` (`Accounts`, FY `2019-20`) was filed on `2021-01-12` (~10 months after `2020-03-31`), later than the typical Oct–Nov statutory window observed in other years. Noted as `Informational` (`CF-006`, no modification).

### 6.7 Non-Financial Monetary Fields
Three non-financial event records carry explicit `_inr` rupee amounts preserved verbatim in `eventDetails`:
- `S1001` (`Incorporation`): `capital_inr: 100000`
- `S1077` (`Share allotment`): `raised_inr: 4500000` (`shares: 15000`)
- `S1102` (`Loan registered`) / `S1190` (`Loan repaid`): `amount_inr: 12000000` (`lender: "Sample Bank"`)
