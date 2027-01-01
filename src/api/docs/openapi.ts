/** OpenAPI 3.1 specification describing the exact implemented CorpFile M5 read-only API. */
export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'CorpFile Company Intelligence API',
    version: '1.0.0-m5',
    description:
      'Read-only API exposing approved M1–M4 corporate filing intelligence outputs for CorpFile. Zero independent financial metric or risk-score recalculation.',
  },
  servers: [
    {
      url: '/',
      description: 'Current API host (relative; resolves to local dev or deployed backend host)',
    },
  ],
  components: {
    schemas: {
      ErrorEnvelope: {
        type: 'object',
        required: ['success', 'error', 'metadata'],
        properties: {
          success: { type: 'boolean', const: false },
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string', example: 'FILING_NOT_FOUND' },
              message: { type: 'string', example: 'Filing "S9999" was not found.' },
            },
          },
          metadata: {
            type: 'object',
            properties: { timestamp: { type: 'string', format: 'date-time' } },
          },
        },
      },
      SuccessEnvelope: {
        type: 'object',
        required: ['success', 'data', 'metadata'],
        properties: {
          success: { type: 'boolean', const: true },
          data: { type: 'object' },
          metadata: {
            type: 'object',
            properties: { timestamp: { type: 'string', format: 'date-time' } },
          },
        },
      },
    },
  },
  paths: {
    '/api/v1/health': {
      get: {
        summary: 'API liveness check',
        responses: {
          '200': {
            description: 'API is healthy',
            content: {
              'application/json': {
                example: {
                  success: true,
                  data: {
                    status: 'ok',
                    application: 'CorpFile Company Intelligence API',
                    apiVersion: '1.0.0-m5',
                  },
                  metadata: { timestamp: '2026-12-31T12:00:00.000Z' },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/health/data': {
      get: {
        summary: 'Validate readability and schema integrity of all M1–M4 JSON outputs',
        responses: {
          '200': { description: 'All data sources valid and readable' },
          '503': { description: 'One or more required data sources unavailable or invalid' },
        },
      },
    },
    '/api/v1/company': {
      get: {
        summary: 'Company profile, coverage, and M3 headline classifications',
        responses: {
          '200': { description: 'Company metadata and M3 classifications' },
          '503': { description: 'Required source data unavailable' },
        },
      },
    },
    '/api/v1/company/summary': {
      get: {
        summary: 'M4 executive summary verbatim',
        responses: { '200': { description: 'Executive summary' } },
      },
    },
    '/api/v1/financial/overview': {
      get: {
        summary: 'Yearly financial snapshots (revenue, profit, margin, status, issue IDs)',
        responses: { '200': { description: 'Financial overview' } },
      },
    },
    '/api/v1/financial/trends': {
      get: {
        summary: 'Revenue trends, profit movements, margins, recoveries, and missing-year effects',
        responses: { '200': { description: 'Financial trend narratives and M2 trend summary' } },
      },
    },
    '/api/v1/financial/metrics/{financialYear}': {
      get: {
        summary: 'M2 financial metric and YoY comparisons for a single FY (returns nulls for missing FY 2020-21)',
        parameters: [
          {
            name: 'financialYear',
            in: 'path',
            required: true,
            schema: { type: 'string', example: '2022-23' },
          },
        ],
        responses: {
          '200': { description: 'Metric record for requested FY' },
          '400': { description: 'Invalid FY format' },
          '404': { description: 'FY outside coverage range' },
        },
      },
    },
    '/api/v1/risk/assessment': {
      get: {
        summary: 'Complete M3 financial risk assessment',
        responses: { '200': { description: 'Full M3 assessment' } },
      },
    },
    '/api/v1/risk/summary': {
      get: {
        summary: 'Overall risk, composite score, health classification, concerns, and limitations',
        responses: { '200': { description: 'Risk summary' } },
      },
    },
    '/api/v1/risk/categories': {
      get: {
        summary: 'All six M3 risk categories with scores, weights, contributions, and evidence IDs',
        responses: { '200': { description: 'Six M3 risk categories' } },
      },
    },
    '/api/v1/filings': {
      get: {
        summary: 'Search, filter, and paginate canonical filing records',
        parameters: [
          { name: 'financialYear', in: 'query', schema: { type: 'string', example: '2022-23' } },
          { name: 'filingType', in: 'query', schema: { type: 'string', example: 'Accounts' } },
          { name: 'recordType', in: 'query', schema: { type: 'string', enum: ['financial', 'non_financial'] } },
          { name: 'revisionStatus', in: 'query', schema: { type: 'string', enum: ['single', 'original', 'revised_primary', 'superseded_by_revision', 'ambiguous'] } },
          { name: 'isPrimary', in: 'query', schema: { type: 'boolean' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'Paginated filing list' },
          '400': { description: 'Invalid query parameter' },
        },
      },
    },
    '/api/v1/filings/{filingId}': {
      get: {
        summary: 'Retrieve a single filing by original filing ID (e.g. S1171 or S1166)',
        parameters: [
          { name: 'filingId', in: 'path', required: true, schema: { type: 'string', example: 'S1171' } },
        ],
        responses: {
          '200': { description: 'Filing record' },
          '400': { description: 'Invalid identifier format' },
          '404': { description: 'Filing not found' },
        },
      },
    },
    '/api/v1/evidence': {
      get: {
        summary: 'Filter and paginate M4 filing-level evidence references',
        parameters: [
          { name: 'filingId', in: 'query', schema: { type: 'string', example: 'S1239' } },
          { name: 'financialYear', in: 'query', schema: { type: 'string', example: '2023-24' } },
          { name: 'metric', in: 'query', schema: { type: 'string', example: 'revenue' } },
          { name: 'evidenceRole', in: 'query', schema: { type: 'string', enum: ['supporting', 'contradicting', 'quality_flagged', 'contextual'] } },
          { name: 'valueOrigin', in: 'query', schema: { type: 'string', enum: ['source_reported', 'derived_from_m2', 'missing'] } },
          { name: 'isPrimaryRecord', in: 'query', schema: { type: 'boolean' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'Paginated evidence references' },
          '400': { description: 'Invalid query parameter' },
        },
      },
    },
    '/api/v1/evidence/{evidenceId}': {
      get: {
        summary: 'Retrieve a single M4 evidence reference by ID (e.g. EVD-020)',
        parameters: [
          { name: 'evidenceId', in: 'path', required: true, schema: { type: 'string', example: 'EVD-020' } },
        ],
        responses: {
          '200': { description: 'Evidence reference' },
          '404': { description: 'Evidence reference not found' },
        },
      },
    },
    '/api/v1/report': {
      get: {
        summary: 'Retrieve the complete validated M4 company intelligence report',
        responses: { '200': { description: 'Full M4 report' } },
      },
    },
    '/api/v1/report/pdf': {
      get: {
        summary: 'Download the validated M4 company intelligence report as an 11-page A4 PDF',
        responses: {
          '200': {
            description: 'Generated A4 PDF executive report (1 cover + 10 sections)',
            content: {
              'application/pdf': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          '503': { description: 'Required M4 report data unavailable or invalid' },
        },
      },
    },
    '/api/v1/report/sections/{sectionId}': {
      get: {
        summary: 'Retrieve a single structured report section by sectionId',
        parameters: [
          { name: 'sectionId', in: 'path', required: true, schema: { type: 'string', example: 'executive-summary' } },
        ],
        responses: {
          '200': { description: 'Report section' },
          '404': { description: 'Section not found' },
        },
      },
    },
  },
} as const;

/** Render a clean, self-contained HTML documentation page at /api/docs. */
export function renderDocsHtml(): string {
  const rows = Object.entries(OPENAPI_SPEC.paths)
    .map(
      ([endpoint, def]) =>
        `<tr><td><code>GET</code></td><td><code>${endpoint}</code></td><td>${def.get.summary}</td></tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CorpFile API Docs (v1.0.0-m5)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 960px; padding: 0 1rem; color: #1f2937; }
    h1 { margin-bottom: 0.25rem; }
    p.meta { color: #4b5563; margin-top: 0; }
    table { border-collapse: collapse; width: 100%; margin-top: 1.5rem; }
    th, td { border: 1px solid #e5e7eb; padding: 0.6rem 0.75rem; text-align: left; }
    th { background: #f9fafb; }
    code { background: #f3f4f6; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.9em; }
  </style>
</head>
<body>
  <h1>CorpFile Company Intelligence API</h1>
  <p class="meta">Version <code>1.0.0-m5</code> · Read-only GET API · OpenAPI 3.1 JSON: <a href="/api/docs/openapi.json">/api/docs/openapi.json</a></p>
  <table>
    <thead><tr><th>Method</th><th>Endpoint</th><th>Description</th></tr></thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
</body>
</html>`;
}
