import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CompanyIntelligenceReport } from '../src/services/companyIntelligence/companyIntelligence.types.ts';
import { generateReportPdf } from '../src/services/api/reportPdfService.ts';

/** Save the report PDF as a static file so downloads work while the API is asleep. */
const report = JSON.parse(
  await readFile(path.resolve('src/data/processed/company-intelligence-report.json'), 'utf-8'),
) as CompanyIntelligenceReport;
const { buffer, filename } = await generateReportPdf(report);
await writeFile(path.resolve('public', filename), buffer);
console.log(`Wrote public/${filename} (${buffer.byteLength} bytes)`);
