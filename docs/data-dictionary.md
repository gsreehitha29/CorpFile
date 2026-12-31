# CorpFile — Data Dictionary (Milestone 1)

This dictionary documents every source field in `public/data/filings.json`, the normalization and validation rules applied by the M1 pipeline, and the schemas of the three generated outputs:

- `src/data/processed/normalized-filings.json`
- `src/data/processed/financial-summary.json`
- `reports/data-quality-report.json`

---

## 1. Raw Source Schema (`public/data/filings.json`)

### 1.1 Root Object

| Field | Type | Required | Description | Example |
|---|---|---|---|---|
| `note` | `string` | No | Source dataset disclaimer | `"This company and every figure are made up."` |
| `company` | `string` | Yes | Legal name of the company | `"Tarangini Packaging Private Limited"` |
| `filings` | `RawFilingRecord[]` | Yes | Array of raw corporate filing objects | `[ ... ]` (19 records) |

### 1.2 Filing Record Fields

| Field | Source Type | Applicable Categories | Required / Optional | Description | Normalization Rule | Example Value |
|---|---|---|---|---|---|---|
| `id` | `string` | All | Required | Unique filing identifier | Trimmed string; missing IDs flagged `Critical` and never deduplicated together | `"S1014"` |
| `form` | `string` | All | Required | Filing category name | Trimmed string; determines `recordType` (`"Accounts"` → `financial`, others → `non_financial`) | `"Accounts"` |
| `filed` | `string` | All | Required | Date the filing was submitted | Parse `YYYY-MM-DD` or `DD/MM/YYYY` with strict Gregorian validation → ISO-8601 `YYYY-MM-DD`. Original preserved verbatim; invalid dates set `normalizedFiledDate: null` | `"29/10/2019"` → `"2019-10-29"` |
| `financial_year` | `string \| null` | All (`string` expected for `Accounts` & `Annual return`; `null` for event filings) | Conditional | Indian financial year (Apr–Mar) | Trimmed string validated against `^(\d{4})-(\d{2})$` with consecutive years (e.g. `2021-22`). Nulls flagged `Critical` on `Accounts` and `Annual return` | `"2021-22"`, `null` |
| `unit` | `string` | `Accounts` | Required (for `Accounts`) | Stated monetary unit for `revenue` and `profit` | Case-insensitive trimmed match against `rupees`, `lakhs`, `crores`. Unsupported/missing units are never guessed | `"rupees"`, `"lakhs"`, `"crores"` |
| `revenue` | `number` | `Accounts` | Required (for `Accounts`) | Reported revenue in `unit` | Must be a finite `number`. Converted to INR lakhs (`rupees ÷ 100000`, `lakhs × 1`, `crores × 100`) without intermediate rounding | `1840000` → `18.4` |
| `profit` | `number` | `Accounts` | Required (for `Accounts`) | Reported net profit/loss in `unit` | Same conversion as `revenue`. **Negative values are valid** (net loss) and never classified as invalid | `-310000` → `-3.1` |
| `note` | `string` | `Accounts` (any record allowed) | Optional | Free-text filing annotation | Trimmed string; checked for explicit revision markers (`revised`, `revision`, `amended`, `restated`) | `"Revised"` |
| `shareholders` | `number` | `Annual return` | Optional | Count of shareholders at FY end | Preserved verbatim in `eventDetails.shareholders` | `5` |
| `directors` | `string[]` | `Incorporation` | Optional | Initial directors named at incorporation | Preserved verbatim in `eventDetails.directors` | `["Meera Joshi", "Arvind Rao"]` |
| `capital_inr` | `number` | `Incorporation` | Optional | Initial paid-up capital in INR | Preserved verbatim in `eventDetails.capital_inr` | `100000` |
| `shares` | `number` | `Share allotment` | Optional | Number of shares allotted | Preserved verbatim in `eventDetails.shares` | `15000` |
| `raised_inr` | `number` | `Share allotment` | Optional | Capital raised in INR | Preserved verbatim in `eventDetails.raised_inr` | `4500000` |
| `lender` | `string` | `Loan registered`, `Loan repaid` | Optional | Name of lender institution | Preserved verbatim in `eventDetails.lender`; used (trimmed/lowercased) with `amount_inr` to pair loans for chronology checks | `"Sample Bank"` |
| `amount_inr` | `number` | `Loan registered`, `Loan repaid` | Optional | Principal loan amount in INR | Preserved verbatim in `eventDetails.amount_inr` | `12000000` |
| `name` | `string` | `Director left`, `Director joined` | Optional | Director's name | Preserved verbatim in `eventDetails.name` | `"Farah Khan"` |

---

## 2. Normalization Rules Summary

### 2.1 Date Normalization (`src/utils/dateUtils.ts`)
- Accepted formats: `YYYY-MM-DD`, `DD/MM/YYYY`.
- Strict Gregorian validation rejects impossible dates (`2023-02-30`, `29/02/2019`, `15/13/2021`, `2022-04-31`) without JavaScript `Date` rollover.
- Original string is always preserved in `originalFiledDate`.

### 2.2 Monetary Normalization (`src/utils/currencyUtils.ts`)
- Standard unit across CorpFile: **`lakhs`** (INR lakhs).
- Exact conversion formulas (no intermediate rounding):
  - `rupees`: `value / 100000`
  - `lakhs`: `value`
  - `crores`: `value * 100`
- Unsupported or missing units produce `normalizedValue: null` with a descriptive error.
- Negative values are preserved as valid losses.

### 2.3 Deduplication (`src/services/deduplicationService.ts`)
- Records are grouped by trimmed filing `id`. Missing IDs are never grouped together.
- Comparable snapshots normalize `filed` dates to ISO-8601, lowercase `unit`, and convert `revenue`/`profit` to INR lakhs.
- **Exact duplicates:** One canonical record is kept in `filings` (preferring an already-ISO `filed` date); all other copies are preserved verbatim in `archivedExactDuplicates` and linked via `traceability.mergedSourceIndices`.
- **Conflicting duplicates:** Zero records are discarded; all conflicting records remain in `filings` flagged `Critical` (`duplicate_conflict`).

### 2.4 Revised Filing Resolution (`src/services/revisionService.ts`)
- Canonical `Accounts` filings are grouped by valid `financial_year`.
- If a FY has multiple filings and **exactly one** carries an explicit revision indicator (`note` matching `revised|revision|amended|restated`) with a date not earlier than the original, that filing becomes `revised_primary` and the original becomes `superseded_by_revision` (preserved in `normalized-filings.json`).
- Any other multi-filing FY is marked `ambiguous` with no automatic primary selection.

---

## 3. Normalized Output Schemas

### 3.1 `src/data/processed/normalized-filings.json`

| Path | Type | Description |
|---|---|---|
| `metadata` | `object` | Company name, source note/file, raw/unique/canonical/archived/financial/non-financial counts, target unit (`"lakhs"`), date format |
| `filings` | `NormalizedFilingRecord[]` | Canonical records sorted by `normalizedFiledDate` ascending, then `rawRecordIndex` ascending |
| `archivedExactDuplicates` | `NormalizedFilingRecord[]` | Original non-canonical exact duplicate records retained verbatim for auditability |

Common fields on every `NormalizedFilingRecord`:
- `originalFilingId`: `string | null`
- `filingCategory`: `string | null`
- `recordType`: `"financial" | "non_financial"`
- `originalFiledDate`: `string | null`
- `normalizedFiledDate`: `string | null`
- `dateValidation`: `{ originalValue, normalizedIsoDate, detectedFormat, isValid, error }`
- `financialYear`: `string | null`
- `note`: `string | null`
- `validationStatus`: `"valid" | "valid_with_warnings" | "invalid"`
- `issueIds`: `string[]` (references to `reports/data-quality-report.json`)
- `traceability`: `{ rawRecordIndex, sourceFile, duplicateOfIndex, isCanonicalDuplicate, mergedSourceIndices, originalRecord }`

Additional fields on **`financial` (`Accounts`) records only**:
- `originalFinancialUnit`: `string | null`
- `parsedFinancialUnit`: `"rupees" | "lakhs" | "crores" | null`
- `originalFinancialValues`: `{ revenue, profit }`
- `normalizedFinancials`: `{ revenue: NormalizedMonetaryValue, profit: NormalizedMonetaryValue, unit: "lakhs" }`
- `revision`: `{ status, isPrimaryForYear, hasExplicitRevisionIndicator, revisionIndicatorText, supersededByFilingId, supersedesFilingIds, selectionReason }`

Additional fields on **`non_financial` records only**:
- `eventDetails`: subset of `{ directors, capital_inr, shareholders, shares, raised_inr, lender, amount_inr, name }` containing only attributes present on that source record.

### 3.2 `src/data/processed/financial-summary.json`

| Path | Type | Description |
|---|---|---|
| `metadata` | `object` | Company, sourceFile, `normalizedUnit: "lakhs"`, `totalPrimaryYears`, `totalMissingYears` |
| `coverage` | `object` | `expectedYears`, `presentYears`, `missingYears`, `annualReturnPresentYears`, `annualReturnMissingYears` |
| `summary` | `FinancialSummaryRecord[]` | One primary Accounts record per available FY (missing FYs are omitted from `summary` and listed in `coverage.missingYears`) |

Fields on each `FinancialSummaryRecord`:
- `financialYear`, `sourceFilingId`, `filedDate`, `originalFiledDate`
- `revenueLakhs`, `profitLakhs`, `normalizedUnit` (`"lakhs"`)
- `originalFinancialUnit`, `originalRevenue`, `originalProfit`
- `revisionStatus`, `supersededFilingIds`
- `validationStatus`, `issueIds`, `isLossYear`

### 3.3 `reports/data-quality-report.json`

Includes:
- `metadata`: company, sourceFile, sourceNote, `pipelineVersion`
- `statistics`: counts across raw, unique, duplicates, revisions, primary Accounts, missing FYs, invalid dates, missing values, unit inconsistencies, chronology anomalies, severity breakdown, and resolution-status breakdown
- `duplicates`: `exactDuplicates`, `conflictingDuplicateIds`
- `revisions`: `groups`, `selectedPrimaryAccounts`
- `missingFinancialYears`, `invalidDates`, `missingFinancialValues`, `unitInconsistencies`, `chronologyAnomalies`
- `issues`: grouped by severity (`critical`, `warnings`, `informational`, `all`)
- `issueBreakdownByStatus`: grouped by lifecycle (`resolved`, `unresolved`, `noted`)
- `processingSummary`: status, counts, coverage, and integrity guarantees (`allOriginalRecordsPreserved`, `noValuesFabricated`, `noDatesSilentlyModified`)

Each `QualityIssue` contains: `issueId`, `category`, `severity` (`Critical` | `Warning` | `Informational`), `resolutionStatus` (`resolved` | `unresolved` | `noted`), `affectedFilingIds`, `financialYear`, `description`, `originalValue`, `handlingMethod`, `affectsFinancialCalculations`.
