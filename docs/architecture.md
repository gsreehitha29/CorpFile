# Architecture

## The parts

| Part | Folder | Job |
|---|---|---|
| Pipeline | `scripts/`, `src/services/`, `src/utils/` | Clean the filings, find problems, calculate figures, write JSON |
| Processed data | `src/data/processed/` | The pipeline's output, committed so a build needs no extra step |
| Query services | `src/services/api/` | Search, filter, page and look up records |
| API | `src/api/` | HTTP around the query services: validation, CORS, errors, PDF |
| App | `src/frontend/` | Pages and charts |

The pipeline runs when the data changes, not when someone opens a page. The API only reads.

## Decisions

### The app works when the API is asleep

The API is on a free host that stops when idle and can be slow to wake. A first visitor would see a spinner or an error.

The app waits 2.5 seconds, then answers from the same processed JSON shipped with the build. The JSON is a separate download, so it costs nothing when the API is up. "Not found" and "bad input" are real answers and do not trigger the switch.

The risk with a fallback is two versions of the logic drifting apart. Here both sides run the same query services and validators through one small interface, `CompanyDataSource`. `resilientClient.test.ts` compares the two answers for 14 requests.

*Cost:* new data needs a new app build as well as an API deploy. That is fine for one fixed data set. With many companies the bundled copy should go, and the API should move to a host that stays awake.

### Suspicious figures are shown, never corrected

`unitPlausibility.ts` tests whether a different unit would fit the years on both sides. It reports an alternative only if exactly one unit fits. The filed figure stays in every table and total, and the alternative is a dashed marker labelled "unconfirmed". A CA needs to see what was filed.

*Limit:* the rule needs a year on each side, so it cannot question the newest filing.

### Risk is a word, not a number

The rules produce a score internally. We removed it from the pages because "45/100" reads like a credit score, and nothing in eighteen filings supports that precision.

### No database, no web framework

There is one company and nineteen source records, and nothing is written at run time. JSON files and `node:http` cover that with fewer parts to secure.

## With more time

- Load any company's filings. The pipeline takes a file, but some wording in `businessPresentation.ts` names this company's filing IDs and years.
- Write plain wording in the pipeline itself. `sanitizeCustomerText` currently rewrites internal terms when a page is shown, which is fragile.
- Mention the crores reading in the PDF. It currently says only that the unit needs checking.
