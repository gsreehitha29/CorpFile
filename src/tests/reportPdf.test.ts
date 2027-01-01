import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  PdfGenerationError,
  buildReportPdfFilename,
  generateReportPdf,
} from '../services/api/reportPdfService.ts';
import { sanitizeCustomerText } from '../utils/businessPresentation.ts';
import type { CompanyIntelligenceReport } from '../services/companyIntelligence/companyIntelligence.types.ts';

/**
 * Walk PDF object syntax to count leaf `/Type /Page` objects and verify the root
 * `/Type /Pages` `/Count` entry matches.
 */
function inspectPdfPageTree(buffer: Buffer): {
  leafPageCount: number;
  rootPagesCount: number | null;
} {
  const raw = buffer.toString('latin1');
  const leafMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
  const pagesCountMatches = [...raw.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,200}?\/Count\s+(\d+)/g)];
  const counts = pagesCountMatches.map((m) => Number(m[1]));
  return {
    leafPageCount: leafMatches ? leafMatches.length : 0,
    rootPagesCount: counts.length > 0 ? Math.max(...counts) : null,
  };
}

function decodeHexString(hex: string): string {
  const cleaned = hex.replace(/\s+/g, '');
  const padded = cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
  const bytes = Buffer.from(padded, 'hex');
  return bytes.toString('latin1');
}

function decodePdfLiteralString(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = str[++i];
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (next && /[0-7]/.test(next)) {
      let oct = next;
      if (i + 1 < str.length && /[0-7]/.test(str[i + 1])) oct += str[++i];
      if (i + 1 < str.length && /[0-7]/.test(str[i + 1])) oct += str[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (next !== undefined) {
      out += next;
    }
  }
  return out;
}

/**
 * PDF-aware text extraction: decompresses FlateDecode content streams and decodes
 * `Tj` / `TJ` literal and hex string operands (never relies on raw compressed bytes).
 */
function extractPdfPageTexts(buffer: Buffer): string[] {
  const streamKeyword = Buffer.from('stream');
  const endStreamKeyword = Buffer.from('endstream');
  const streams: string[] = [];

  let offset = 0;
  while (offset < buffer.length) {
    const sIdx = buffer.indexOf(streamKeyword, offset);
    if (sIdx === -1) break;
    const eIdx = buffer.indexOf(endStreamKeyword, sIdx + streamKeyword.length);
    if (eIdx === -1) break;

    let dataStart = sIdx + streamKeyword.length;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) dataStart += 1;

    let dataEnd = eIdx;
    if (buffer[dataEnd - 1] === 0x0a) dataEnd -= 1;
    if (buffer[dataEnd - 1] === 0x0d) dataEnd -= 1;

    const slice = buffer.subarray(dataStart, dataEnd);
    let content: string | null = null;
    try {
      content = inflateSync(slice).toString('latin1');
    } catch {
      // Non-FlateDecode stream (e.g., uncompressed metadata/font stream)
      const fallback = slice.toString('latin1');
      if (fallback.includes('BT') && fallback.includes('ET')) {
        content = fallback;
      }
    }

    if (content && content.includes('BT') && content.includes('ET')) {
      let pageText = '';
      // Extract hex strings <...> and literal strings (...) inside TJ arrays or Tj operators
      const tokenRe = /<([0-9A-Fa-f\s]+)>|\(((?:\\.|[^\\()])*)\)/g;
      let match: RegExpExecArray | null;
      while ((match = tokenRe.exec(content)) !== null) {
        if (match[1] !== undefined) {
          pageText += decodeHexString(match[1]);
        } else if (match[2] !== undefined) {
          pageText += decodePdfLiteralString(match[2]);
        }
      }
      if (pageText.trim().length > 0) {
        streams.push(pageText.replace(/\s+/g, ' '));
      }
    }

    offset = eIdx + endStreamKeyword.length;
  }

  return streams;
}

async function loadM4Report(): Promise<CompanyIntelligenceReport> {
  const raw = await readFile(
    path.resolve(process.cwd(), 'src/data/processed/company-intelligence-report.json'),
    'utf-8',
  );
  return JSON.parse(raw) as CompanyIntelligenceReport;
}

describe('M8 Executive Summary PDF Export Service', () => {
  it('generates a valid 11-page A4 PDF with exact page tree, header, trailer, and filename', async () => {
    const report = await loadM4Report();
    const result = await generateReportPdf(report);

    expect(result.filename).toBe('corpfile-tarangini-packaging-financial-report.pdf');
    expect(buildReportPdfFilename('ACME Pvt. Ltd.')).toBe('corpfile-acme-financial-report.pdf');
    expect(result.buffer.byteLength).toBeGreaterThan(20_000);
    expect(result.pageCount).toBe(11);

    const header = result.buffer.subarray(0, 8).toString('latin1');
    const trailer = result.buffer.subarray(result.buffer.length - 32).toString('latin1');
    expect(header.startsWith('%PDF-')).toBe(true);
    expect(trailer).toContain('%%EOF');

    const tree = inspectPdfPageTree(result.buffer);
    expect(tree.leafPageCount).toBe(11);
    expect(tree.rootPagesCount).toBe(11);
  });

  it('retains all 10 section titles in order, key figures, caveats, all 29 evidence IDs, and all 10 limitations', async () => {
    const report = await loadM4Report();
    const { buffer } = await generateReportPdf(report);
    const pageTexts = extractPdfPageTexts(buffer);
    const fullText = pageTexts.join(' ');

    // Normalize minor PDF spacing differences between glyphs for robust substring assertions
    const compact = fullText.replace(/\s+/g, '');

    // Company & reporting period
    expect(compact).toContain('TaranginiPackagingPrivateLimited');
    expect(compact).toContain('FY2016-17toFY2024-25');

    // All 10 section titles appear in exact ascending order across the document
    let lastPos = -1;
    for (const section of report.reportSections) {
      const needle = `${section.sectionNumber}.${section.title}`.replace(/\s+/g, '');
      const pos = compact.indexOf(needle, lastPos + 1);
      expect(pos, `Expected section "${section.title}" after index ${lastPos}`).toBeGreaterThan(
        lastPos,
      );
      lastPos = pos;
    }

    // Core figures, classifications & plain-language explanations
    for (const token of [
      '1,124.60',
      '102.30',
      '8.91',
      '0.77',
      '-INR3.10L',
      'Mixedfinancialperformance',
      'Moderate',
      '2020-21',
      'Missing',
      'S1171',
      'S1166',
      'S1239',
      'S1266',
      'Notreliablycomparable',
      'reportingunitsmaynotbecomparable',
      'unexpectedorder',
      'notbeinterpretedasevidenceofmisconduct',
      'Reported',
      'Calculated',
      'Verifyunit',
      'Superseded',
    ]) {
      expect(compact, `Missing expected token "${token}" in PDF text`).toContain(token);
    }

    // Forbidden internal codes, milestone labels, misleading growth %, and ordinal formulas
    expect(fullText).not.toMatch(/CF-\d{3}/);
    expect(fullText).not.toMatch(/\bM[1-8]\b/);
    expect(fullText).not.toMatch(/12,?521/);
    expect(compact).not.toContain('-98.60%');
    expect(fullText).not.toMatch(/ordinal/i);
    expect(compact).not.toContain('45×25');
    expect(compact).not.toContain('source_reported');
    expect(compact).not.toContain('derived_from_m2');
    expect(compact).not.toContain('quality_flagged');
    expect(compact).not.toContain('mixed_with_concerns');
    expect(compact).not.toContain('INR-3.10');
    expect(compact).not.toContain('45/100');
    expect(compact).not.toContain('45.00/100');
    expect(compact).toContain(
      'Theassessmentcombinessixareasoffinancialperformanceandreportingreliability',
    );

    // All 29 evidence IDs present
    for (let i = 1; i <= 29; i += 1) {
      const evd = `EVD-${String(i).padStart(3, '0')}`;
      expect(compact, `Missing evidence ID ${evd}`).toContain(evd);
    }

    // All 10 assessment limitations + conclusion disclaimer preserved (in customer-friendly text)
    const allLimitations = [
      ...report.assessmentLimitations.dataLimitations,
      ...report.assessmentLimitations.methodologyLimitations,
      ...report.assessmentLimitations.scopeRestrictions,
      report.assessmentLimitations.conclusionDisclaimer,
    ];
    for (const lim of allLimitations) {
      const cleanLim = sanitizeCustomerText(lim);
      const prefix = cleanLim.slice(0, 28).replace(/\s+/g, '');
      expect(compact, `Missing limitation starting with "${cleanLim.slice(0, 28)}"`).toContain(
        prefix,
      );
    }

    // All 11 page footers present
    for (let p = 1; p <= 11; p += 1) {
      expect(compact).toContain(`Page${p}of11`);
    }
  });

  it('fails loudly with PdfGenerationError instead of silently clipping when a section overflows its page budget', async () => {
    const report = await loadM4Report();
    const oversized = structuredClone(report);
    const trendSection = oversized.reportSections.find(
      (s) => s.sectionId === 'financial-trend-observations',
    )!;
    for (let i = 0; i < 40; i += 1) {
      trendSection.contentItems.push(
        `Synthetic overflow item ${i + 1}: This intentionally long paragraph verifies strict single-page budget enforcement prevents silent content loss or unplanned pagination.`,
      );
    }

    await expect(generateReportPdf(oversized)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(oversized)).rejects.toThrow(/overflow/i);
  });

  it('rejects reports with missing canonical sections before PDF generation', async () => {
    const report = await loadM4Report();
    const incomplete = structuredClone(report);
    incomplete.reportSections = incomplete.reportSections.slice(0, 9);
    await expect(generateReportPdf(incomplete)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(incomplete)).rejects.toThrow(
      /Expected exactly 10 canonical report sections.*conclusion-and-assessment-limitations/,
    );
  });

  it('rejects reordered canonical sections before PDF generation', async () => {
    const report = await loadM4Report();
    const reordered = structuredClone(report);
    const first = reordered.reportSections[0];
    const second = reordered.reportSections[1];
    reordered.reportSections[0] = { ...second, sectionNumber: 1 };
    reordered.reportSections[1] = { ...first, sectionNumber: 2 };

    await expect(generateReportPdf(reordered)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(reordered)).rejects.toThrow(
      /Invalid report section order at position 1: expected "executive-summary", received "company-financial-overview"/,
    );
  });

  it('rejects duplicate section IDs before PDF generation', async () => {
    const report = await loadM4Report();
    const duplicated = structuredClone(report);
    duplicated.reportSections[1] = {
      ...duplicated.reportSections[0],
      sectionNumber: 2,
    };

    await expect(generateReportPdf(duplicated)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(duplicated)).rejects.toThrow(
      /Duplicate report section ID "executive-summary"/,
    );
  });

  it('rejects unknown section IDs before PDF generation', async () => {
    const report = await loadM4Report();
    const unknown = structuredClone(report);
    unknown.reportSections[4] = {
      ...unknown.reportSections[4],
      sectionId: 'custom-unrecognized-section',
    };

    await expect(generateReportPdf(unknown)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(unknown)).rejects.toThrow(
      /Unknown report section ID "custom-unrecognized-section"/,
    );
  });

  it('rejects incorrect sectionNumber values before PDF generation', async () => {
    const report = await loadM4Report();
    const wrongNumber = structuredClone(report);
    wrongNumber.reportSections[2] = {
      ...wrongNumber.reportSections[2],
      sectionNumber: 9,
    };

    await expect(generateReportPdf(wrongNumber)).rejects.toThrow(PdfGenerationError);
    await expect(generateReportPdf(wrongNumber)).rejects.toThrow(
      /Invalid sectionNumber for "revenue-performance": expected 3, received 9/,
    );
  });
});
