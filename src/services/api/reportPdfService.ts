import PDFDocument from 'pdfkit';
import {
  PLAIN_EXPLANATIONS,
  formatFilingStatusDisplay,
  formatHealthDisplayLabel,
  formatPdfLakhs,
  formatRiskCategoryName,
  getCompleteRiskDescription,
  sanitizeCustomerText,
  sanitizeSourceReference,
} from '../../utils/businessPresentation.ts';
import type {
  CompanyIntelligenceReport,
  ReportSection,
} from '../companyIntelligence/companyIntelligence.types.ts';

// A4 portrait dimensions in PDF points (72 pt = 1 inch)
const PAGE_WIDTH = 595.28;
const MARGIN_X = 34;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2; // 527.28 pt
const HEADER_BOTTOM = 44;
const BODY_TOP = 54;
const BODY_BOTTOM = 794; // Strict vertical budget bottom (footer starts at 806)
const TOTAL_EXPECTED_PAGES = 11;

const COLORS = {
  navy: '#0F172A',
  navyMid: '#1E293B',
  teal: '#0891B2',
  tealSoft: '#ECFEFF',
  tealBorder: '#A5F3FC',
  slate: '#334155',
  muted: '#64748B',
  surface: '#F8FAFC',
  surfaceAlt: '#F1F5F9',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  white: '#FFFFFF',
  positive: '#047857',
  positiveBg: '#ECFDF5',
  positiveBorder: '#A7F3D0',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  warningBorder: '#FCD34D',
  negative: '#B91C1C',
  negativeBg: '#FEF2F2',
  negativeBorder: '#FECACA',
  missing: '#475569',
  missingBg: '#F1F5F9',
} as const;

export interface GeneratedPdfResult {
  buffer: Buffer;
  pageCount: number;
  filename: string;
}

/** Deterministic, safe PDF error (never leaks filesystem paths or stack traces). */
export class PdfGenerationError extends Error {
  public readonly sectionId?: string;
  public readonly overflowPoints?: number;

  constructor(message: string, sectionId?: string, overflowPoints?: number) {
    super(message);
    this.name = 'PdfGenerationError';
    this.sectionId = sectionId;
    this.overflowPoints = overflowPoints;
  }
}

function formatLabel(raw: string | null | undefined): string {
  if (!raw) return 'N/A';
  return raw
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function cleanVersion(version: string): string {
  return version.replace(/-m\d+$/i, '');
}

function pdfText(value: string | null | undefined): string {
  return sanitizeCustomerText(value);
}

function pdfOriginLabel(origin: string): string {
  if (origin === 'source_reported') return 'Reported';
  if (origin === 'derived_from_m2') return 'Calculated';
  if (origin === 'missing') return 'Missing';
  return formatLabel(origin);
}

function pdfRoleLabel(role: string): string {
  if (role === 'supporting') return 'Supporting';
  if (role === 'quality_flagged') return 'Verify unit';
  if (role === 'contextual') return 'Context';
  if (role === 'contradicting') return 'Conflict';
  return formatLabel(role);
}

function formatNumber(val: number | string | null | undefined, digits = 2): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'string') return val;
  if (!Number.isFinite(val)) return '—';
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(digits);
}

/** Create deterministic, filesystem-safe filename from report company name. */
export function buildReportPdfFilename(companyName: string): string {
  const slug = companyName
    .toLowerCase()
    .replace(/\bprivate\b|\blimited\b|\bpvt\b|\bltd\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `corpfile-${slug || 'company'}-financial-report.pdf`;
}

function assertWithinBudget(
  y: number,
  sectionId: string,
  title: string,
): void {
  if (y > BODY_BOTTOM) {
    const overflow = Number((y - BODY_BOTTOM).toFixed(2));
    throw new PdfGenerationError(
      `PDF layout overflow in section "${sectionId}" (${title}): ended at ${y.toFixed(1)} pt, exceeding budget ${BODY_BOTTOM} pt by ${overflow} pt.`,
      sectionId,
      overflow,
    );
  }
}

type Doc = PDFKit.PDFDocument;

function drawRunningChrome(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
  pageNumber: number,
): void {
  // Top rule & running header
  doc.rect(0, 0, PAGE_WIDTH, 4).fill(COLORS.teal);

  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLORS.navy)
    .text(
      `${report.company.name.toUpperCase()}  ·  ${report.company.reportingPeriod}`,
      MARGIN_X,
      19,
      { width: 390, lineBreak: false },
    );

  // Right section badge
  const badgeText = `SECTION ${section.sectionNumber} OF 10`;
  const badgeW = 86;
  const badgeX = PAGE_WIDTH - MARGIN_X - badgeW;
  doc
    .roundedRect(badgeX, 15, badgeW, 15, 7)
    .fillAndStroke(COLORS.tealSoft, COLORS.tealBorder);
  doc
    .font('Helvetica-Bold')
    .fontSize(6.5)
    .fillColor(COLORS.teal)
    .text(badgeText, badgeX, 19.5, { width: badgeW, align: 'center', lineBreak: false });

  doc
    .moveTo(MARGIN_X, HEADER_BOTTOM - 6)
    .lineTo(PAGE_WIDTH - MARGIN_X, HEADER_BOTTOM - 6)
    .lineWidth(0.75)
    .strokeColor(COLORS.border)
    .stroke();

  // Footer rule & running footer
  doc
    .moveTo(MARGIN_X, 804)
    .lineTo(PAGE_WIDTH - MARGIN_X, 804)
    .lineWidth(0.6)
    .strokeColor(COLORS.border)
    .stroke();

  doc
    .font('Helvetica')
    .fontSize(6.5)
    .fillColor(COLORS.muted)
    .text(
      `CorpFile  ·  Company Intelligence Report v${cleanVersion(report.reportMetadata.reportVersion)}  ·  Not investment, lending, or credit advice`,
      MARGIN_X,
      812,
      { width: 420, lineBreak: false },
    );

  doc
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .fillColor(COLORS.navy)
    .text(`Page ${pageNumber} of ${TOTAL_EXPECTED_PAGES}`, PAGE_WIDTH - MARGIN_X - 75, 812, {
      width: 75,
      align: 'right',
      lineBreak: false,
    });
}

function drawSectionHeading(
  doc: Doc,
  y: number,
  section: ReportSection,
  report: CompanyIntelligenceReport,
  compactSummary = false,
): number {
  doc
    .font('Helvetica-Bold')
    .fontSize(14.5)
    .fillColor(COLORS.navy)
    .text(`${section.sectionNumber}. ${section.title}`, MARGIN_X, y, {
      width: CONTENT_WIDTH - 95,
      lineBreak: false,
    });

  doc
    .font('Helvetica')
    .fontSize(6.5)
    .fillColor(COLORS.muted)
    .text(`Report v${cleanVersion(report.reportMetadata.reportVersion)}`, PAGE_WIDTH - MARGIN_X - 88, y + 4, {
      width: 88,
      align: 'right',
      lineBreak: false,
    });

  let curY = y + 20;
  doc
    .moveTo(MARGIN_X, curY)
    .lineTo(MARGIN_X + 42, curY)
    .lineWidth(2.2)
    .strokeColor(COLORS.teal)
    .stroke();
  curY += 6;

  if (section.summary) {
    const cleanSummary = pdfText(section.summary);
    const fSize = compactSummary ? 6.8 : 7.8;
    doc.font('Helvetica').fontSize(fSize).fillColor(COLORS.slate);
    const h = doc.heightOfString(cleanSummary, {
      width: CONTENT_WIDTH,
      lineGap: 1.4,
    });
    doc.text(cleanSummary, MARGIN_X, curY, {
      width: CONTENT_WIDTH,
      lineGap: 1.4,
    });
    curY += h + (compactSummary ? 6 : 8);
  }

  return curY;
}

function drawSubLabel(doc: Doc, y: number, label: string, color: string = COLORS.teal): number {
  doc
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .fillColor(color)
    .text(label.toUpperCase(), MARGIN_X, y, {
      width: CONTENT_WIDTH,
      lineBreak: false,
      characterSpacing: 0.4,
    });
  return y + 11;
}

function drawKpiCard(
  doc: Doc,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  subtext: string,
  accentColor: string = COLORS.teal,
  darkMode = false,
): void {
  const bg = darkMode ? '#16243D' : COLORS.surface;
  const border = darkMode ? '#294066' : COLORS.border;
  const labelCol = darkMode ? '#93C5FD' : COLORS.muted;
  const valueCol = darkMode ? COLORS.white : COLORS.navy;
  const subCol = darkMode ? '#CBD5E1' : COLORS.muted;

  doc.roundedRect(x, y, w, h, 5).fillAndStroke(bg, border);
  doc.rect(x, y + 6, 2.5, h - 12).fill(accentColor);

  doc
    .font('Helvetica-Bold')
    .fontSize(6.1)
    .fillColor(labelCol)
    .text(label.toUpperCase(), x + 9, y + 7, { width: w - 14, lineBreak: false });

  doc
    .font('Helvetica-Bold')
    .fontSize(value.length > 20 ? 9.5 : 11.5)
    .fillColor(valueCol)
    .text(value, x + 9, y + 18, { width: w - 14, lineBreak: false });

  doc
    .font('Helvetica')
    .fontSize(6.1)
    .fillColor(subCol)
    .text(subtext, x + 9, y + h - 13, { width: w - 14, lineBreak: false });
}

function drawBulletBox(
  doc: Doc,
  y: number,
  title: string,
  items: readonly string[],
  opts: {
    bg?: string;
    border?: string;
    titleColor?: string;
    fontSize?: number;
    gap?: number;
    lineGap?: number;
    padY?: number;
  } = {},
): number {
  if (items.length === 0) return y;
  const fontSize = opts.fontSize ?? 7.1;
  const gap = opts.gap ?? 2.8;
  const lineGap = opts.lineGap ?? 1.0;
  const padY = opts.padY ?? 6;
  const padX = 9;
  const innerW = CONTENT_WIDTH - padX * 2 - 9;

  doc.font('Helvetica').fontSize(fontSize);
  const heights = items.map((item) =>
    doc.heightOfString(item, { width: innerW, lineGap }),
  );
  const bodyH = heights.reduce((a, b) => a + b, 0) + Math.max(0, items.length - 1) * gap;
  const boxH = padY + 11 + bodyH + padY;

  doc
    .roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxH, 4)
    .fillAndStroke(opts.bg ?? COLORS.surface, opts.border ?? COLORS.border);

  doc
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .fillColor(opts.titleColor ?? COLORS.navy)
    .text(title.toUpperCase(), MARGIN_X + padX, y + padY, {
      width: CONTENT_WIDTH - padX * 2,
      lineBreak: false,
    });

  let curY = y + padY + 11;
  doc.font('Helvetica').fontSize(fontSize).fillColor(COLORS.slate);
  for (let i = 0; i < items.length; i += 1) {
    doc.circle(MARGIN_X + padX + 2.5, curY + fontSize * 0.48, 1.3).fill(
      opts.titleColor ?? COLORS.teal,
    );
    doc.fillColor(COLORS.slate).text(items[i], MARGIN_X + padX + 9, curY, {
      width: innerW,
      lineGap,
    });
    curY += heights[i] + gap;
  }

  return y + boxH + 7;
}

function drawEvidenceChips(
  doc: Doc,
  y: number,
  evidenceIds: readonly string[],
  label = 'Linked Evidence References',
): number {
  if (evidenceIds.length === 0) return y;
  const joined = evidenceIds.join('  ·  ');
  doc.font('Courier').fontSize(6.2);
  const h = doc.heightOfString(joined, { width: CONTENT_WIDTH - 16, lineGap: 1.5 });
  const boxH = 17 + h + 5;

  doc
    .roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxH, 4)
    .fillAndStroke(COLORS.surfaceAlt, COLORS.borderLight);

  doc
    .font('Helvetica-Bold')
    .fontSize(6.1)
    .fillColor(COLORS.muted)
    .text(`${label.toUpperCase()} (${evidenceIds.length})`, MARGIN_X + 8, y + 5, {
      width: CONTENT_WIDTH - 16,
      lineBreak: false,
    });

  doc
    .font('Courier')
    .fontSize(6.2)
    .fillColor(COLORS.navyMid)
    .text(joined, MARGIN_X + 8, y + 15, {
      width: CONTENT_WIDTH - 16,
      lineGap: 1.5,
    });

  return y + boxH + 6;
}

function drawTwoColumnBulletItems(
  doc: Doc,
  y: number,
  items: readonly string[],
  fontSize = 6.7,
  gap = 4.5,
): number {
  const colGap = 10;
  const colW = (CONTENT_WIDTH - colGap) / 2;
  const mid = Math.ceil(items.length / 2);
  const left = items.slice(0, mid);
  const right = items.slice(mid);

  const renderColumn = (x: number, colItems: readonly string[]): number => {
    let curY = y;
    for (const item of colItems) {
      doc.font('Helvetica').fontSize(fontSize);
      const h = doc.heightOfString(item, { width: colW - 14, lineGap: 0.9 });
      const cardH = h + 9;
      doc
        .roundedRect(x, curY, colW, cardH, 3)
        .fillAndStroke(COLORS.surface, COLORS.borderLight);
      doc.rect(x, curY, 2.2, cardH).fill(COLORS.teal);
      doc.fillColor(COLORS.slate).text(item, x + 8, curY + 4.5, {
        width: colW - 14,
        lineGap: 0.9,
      });
      curY += cardH + gap;
    }
    return curY;
  };

  const leftEnd = renderColumn(MARGIN_X, left);
  const rightEnd = renderColumn(MARGIN_X + colW + colGap, right);
  return Math.max(leftEnd, rightEnd) + 4;
}

function drawCompactBulletItems(
  doc: Doc,
  y: number,
  items: readonly string[],
  fontSize = 7.0,
  gap = 3.5,
  lineGap = 1.0,
): number {
  let curY = y;
  for (const item of items) {
    const colonIdx = item.indexOf(':');
    const hasLead = colonIdx > 0 && colonIdx <= 44;
    doc.font('Helvetica').fontSize(fontSize);
    const h = doc.heightOfString(item, { width: CONTENT_WIDTH - 18, lineGap });
    const cardH = h + 7.5;

    doc
      .roundedRect(MARGIN_X, curY, CONTENT_WIDTH, cardH, 3)
      .fillAndStroke(COLORS.surface, COLORS.borderLight);

    if (hasLead) {
      const lead = item.slice(0, colonIdx + 1);
      const rest = item.slice(colonIdx + 1);
      doc
        .font('Helvetica-Bold')
        .fontSize(fontSize)
        .fillColor(COLORS.navy)
        .text(lead, MARGIN_X + 10, curY + 3.8, {
          width: CONTENT_WIDTH - 18,
          continued: true,
          lineGap,
        })
        .font('Helvetica')
        .fillColor(COLORS.slate)
        .text(rest, { lineGap });
    } else {
      doc
        .font('Helvetica')
        .fontSize(fontSize)
        .fillColor(COLORS.slate)
        .text(item, MARGIN_X + 10, curY + 3.8, {
          width: CONTENT_WIDTH - 18,
          lineGap,
        });
    }

    doc.rect(MARGIN_X, curY, 2.2, cardH).fill(COLORS.teal);
    curY += cardH + gap;
  }
  return curY + 4;
}

/** Page 1 — Executive Cover Page */
function renderCoverPage(doc: Doc, report: CompanyIntelligenceReport): void {
  // Deep navy hero top band
  doc.rect(0, 0, PAGE_WIDTH, 340).fill(COLORS.navy);
  doc.rect(0, 336, PAGE_WIDTH, 5).fill(COLORS.teal);

  // Subtle decorative geometric accent lines (pure vector, print-safe)
  doc
    .moveTo(PAGE_WIDTH - 180, 0)
    .lineTo(PAGE_WIDTH, 180)
    .lineWidth(0.75)
    .strokeColor('#1E3A5F')
    .stroke();
  doc
    .moveTo(PAGE_WIDTH - 120, 0)
    .lineTo(PAGE_WIDTH, 120)
    .lineWidth(0.75)
    .strokeColor('#1E3A5F')
    .stroke();

  // Brand mark
  doc.roundedRect(MARGIN_X, 54, 34, 34, 7).fill(COLORS.teal);
  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor(COLORS.white)
    .text('CF', MARGIN_X, 63, { width: 34, align: 'center', lineBreak: false });

  doc
    .font('Helvetica-Bold')
    .fontSize(18)
    .fillColor(COLORS.white)
    .text('CorpFile', MARGIN_X + 46, 56, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#93C5FD')
    .text('Beyond Filings. Into Insights.', MARGIN_X + 46, 76, { lineBreak: false });

  // Report eyebrow & title
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor('#67E8F9')
    .text('EXECUTIVE SUMMARY & COMPANY INTELLIGENCE REPORT', MARGIN_X, 134, {
      characterSpacing: 0.9,
      lineBreak: false,
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(26)
    .fillColor(COLORS.white)
    .text(report.company.name, MARGIN_X, 156, {
      width: CONTENT_WIDTH,
      lineGap: 3,
    });

  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor('#CBD5E1')
    .text(
      `Reporting Period: ${report.company.reportingPeriod}  ·  Currency: ${report.company.currency} (normalized to ${report.company.normalizedUnit})`,
      MARGIN_X,
      230,
      { width: CONTENT_WIDTH, lineBreak: false },
    );

  // Badges inside hero
  const pillY = 258;
  const drawDarkPill = (x: number, w: number, text: string, accent: string) => {
    doc.roundedRect(x, pillY, w, 19, 9).fillAndStroke('#16243D', accent);
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(COLORS.white)
      .text(text, x, pillY + 6, { width: w, align: 'center', lineBreak: false });
  };
  drawDarkPill(MARGIN_X, 134, `Intelligence Report v${cleanVersion(report.reportMetadata.reportVersion)}`, COLORS.teal);
  drawDarkPill(MARGIN_X + 142, 136, 'Verified Filing Data', '#3B82F6');
  drawDarkPill(MARGIN_X + 286, 118, 'A4 · 11 Pages Exact', '#10B981');

  // 4 KPI Cards directly below hero
  const es = report.executiveSummary;
  const cardGap = 10;
  const cardW = (CONTENT_WIDTH - cardGap * 3) / 4;
  const kpiY = 368;
  const kpiH = 62;
  drawKpiCard(
    doc,
    MARGIN_X,
    kpiY,
    cardW,
    kpiH,
    'Financial Health',
    formatHealthDisplayLabel(es.overallFinancialHealthFromM3),
    'Historical filing review',
    COLORS.warning,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cardW + cardGap),
    kpiY,
    cardW,
    kpiH,
    'Overall Financial Risk',
    formatLabel(es.overallRiskClassificationFromM3),
    'Not a credit score',
    COLORS.warning,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cardW + cardGap) * 2,
    kpiY,
    cardW,
    kpiH,
    'Reporting Coverage',
    `${es.availableYearsCount} / ${es.expectedYearsCount} FYs`,
    `Missing: ${es.missingYears.join(', ') || 'None'}`,
    COLORS.teal,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cardW + cardGap) * 3,
    kpiY,
    cardW,
    kpiH,
    'Evidence Records',
    `${report.evidenceReferences.length}`,
    'EVD-001 to EVD-029',
    COLORS.positive,
  );

  // Table of Contents (Pages 2–11)
  let tocY = 458;
  tocY = drawSubLabel(doc, tocY, 'Report Contents — One Section Per Page', COLORS.navy);
  doc
    .moveTo(MARGIN_X, tocY)
    .lineTo(PAGE_WIDTH - MARGIN_X, tocY)
    .lineWidth(0.75)
    .strokeColor(COLORS.border)
    .stroke();
  tocY += 8;

  for (const sec of report.reportSections) {
    const pageNum = sec.sectionNumber + 1;
    doc
      .roundedRect(MARGIN_X, tocY, CONTENT_WIDTH, 21, 3)
      .fill(sec.sectionNumber % 2 === 1 ? COLORS.surface : COLORS.white);

    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COLORS.teal)
      .text(`${String(sec.sectionNumber).padStart(2, '0')}`, MARGIN_X + 8, tocY + 6.5, {
        width: 22,
        lineBreak: false,
      });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor(COLORS.navy)
      .text(sec.title, MARGIN_X + 34, tocY + 6.2, {
        width: 390,
        lineBreak: false,
      });

    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(COLORS.muted)
      .text(`${sec.relatedEvidenceIds.length} evd`, PAGE_WIDTH - MARGIN_X - 96, tocY + 6.8, {
        width: 44,
        align: 'right',
        lineBreak: false,
      });

    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COLORS.navyMid)
      .text(`Page ${pageNum}`, PAGE_WIDTH - MARGIN_X - 48, tocY + 6.5, {
        width: 42,
        align: 'right',
        lineBreak: false,
      });

    tocY += 23;
  }

  // Bottom Metadata & Disclaimer Notice
  const noticeY = 720;
  doc
    .roundedRect(MARGIN_X, noticeY, CONTENT_WIDTH, 70, 5)
    .fillAndStroke(COLORS.warningBg, COLORS.warningBorder);

  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLORS.warning)
    .text('IMPORTANT NOTICE & DATA PROVENANCE', MARGIN_X + 10, noticeY + 8, {
      lineBreak: false,
    });

  const noteLines = [
    report.company.sourceNote
      ? `Dataset Note: ${pdfText(report.company.sourceNote)} (Synthetic corporate filing dataset.)`
      : 'Derived strictly from normalized corporate filing records.',
    `Generated From: Company Intelligence Report v${cleanVersion(report.reportMetadata.reportVersion)} (Generated: ${report.reportMetadata.generatedAt})  ·  Deterministic analysis from filed records.`,
    pdfText(report.reportMetadata.citationDisclaimer),
  ];
  doc
    .font('Helvetica')
    .fontSize(6.7)
    .fillColor(COLORS.slate)
    .text(noteLines.join('\n'), MARGIN_X + 10, noticeY + 21, {
      width: CONTENT_WIDTH - 20,
      lineGap: 2,
    });

  // Cover footer
  doc
    .font('Helvetica')
    .fontSize(6.8)
    .fillColor(COLORS.muted)
    .text(
      `CorpFile  ·  Executive Summary PDF  ·  Page 1 of ${TOTAL_EXPECTED_PAGES}`,
      MARGIN_X,
      812,
      { width: CONTENT_WIDTH, align: 'center', lineBreak: false },
    );
}

/** Page 2 — Section 1: Executive Summary */
function renderExecutiveSummary(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report);
  const es = report.executiveSummary;

  const gap = 8;
  const cw = (CONTENT_WIDTH - gap * 2) / 3;
  drawKpiCard(
    doc,
    MARGIN_X,
    y,
    cw,
    46,
    'Overall Financial Health',
    formatHealthDisplayLabel(es.overallFinancialHealthFromM3),
    'Strengths weighed vs losses & gaps',
    COLORS.warning,
  );
  drawKpiCard(
    doc,
    MARGIN_X + cw + gap,
    y,
    cw,
    46,
    'Overall Financial Risk',
    formatLabel(es.overallRiskClassificationFromM3),
    'Not a credit score',
    COLORS.warning,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cw + gap) * 2,
    y,
    cw,
    46,
    'Accounts Reporting Coverage',
    `${es.availableYearsCount} of ${es.expectedYearsCount} FYs`,
    `Missing: ${es.missingYears.join(', ') || 'None'}`,
    COLORS.teal,
  );
  y += 55;

  const cleanPositives = es.majorPositiveObservations.map(pdfText);
  const cleanNegatives = es.majorNegativeObservations.map(pdfText);
  const cleanWarnings = es.importantDataReliabilityWarnings.map(pdfText);
  const cleanSectionItems = section.contentItems.map(pdfText);
  const cleanSectionLimitations = section.limitations.map(pdfText);

  // Two-column Positives vs Negatives summary
  const halfGap = 10;
  const halfW = (CONTENT_WIDTH - halfGap) / 2;
  const measureList = (items: readonly string[]) => {
    doc.font('Helvetica').fontSize(6.55);
    return items.reduce((sum, it) => sum + doc.heightOfString(it, { width: halfW - 22, lineGap: 0.8 }) + 2.4, 0);
  };
  const posH = measureList(cleanPositives);
  const negH = measureList(cleanNegatives);
  const boxH = Math.max(posH, negH) + 21;

  const drawSideBox = (
    x: number,
    title: string,
    items: readonly string[],
    bg: string,
    border: string,
    color: string,
  ) => {
    doc.roundedRect(x, y, halfW, boxH, 4).fillAndStroke(bg, border);
    doc
      .font('Helvetica-Bold')
      .fontSize(6.4)
      .fillColor(color)
      .text(title.toUpperCase(), x + 9, y + 5.5, { lineBreak: false });
    let iy = y + 16;
    doc.font('Helvetica').fontSize(6.55);
    for (const it of items) {
      doc.circle(x + 11.5, iy + 3.0, 1.25).fill(color);
      const h = doc.heightOfString(it, { width: halfW - 22, lineGap: 0.8 });
      doc.fillColor(COLORS.slate).text(it, x + 17, iy, { width: halfW - 22, lineGap: 0.8 });
      iy += h + 2.4;
    }
  };
  drawSideBox(
    MARGIN_X,
    `Major Positive Observations (${cleanPositives.length})`,
    cleanPositives,
    COLORS.positiveBg,
    COLORS.positiveBorder,
    COLORS.positive,
  );
  drawSideBox(
    MARGIN_X + halfW + halfGap,
    `Major Negative Observations (${cleanNegatives.length})`,
    cleanNegatives,
    COLORS.negativeBg,
    COLORS.negativeBorder,
    COLORS.negative,
  );
  y += boxH + 6;

  y = drawBulletBox(
    doc,
    y,
    `Data Reliability Warnings (${cleanWarnings.length})`,
    cleanWarnings,
    {
      bg: COLORS.warningBg,
      border: COLORS.warningBorder,
      titleColor: COLORS.warning,
      fontSize: 6.55,
      gap: 2.0,
      padY: 4.5,
    },
  );

  y = drawSubLabel(doc, y, `Summary Findings (${cleanSectionItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, cleanSectionItems, 6.45, 2.0, 0.7);

  y = drawBulletBox(doc, y, `Section Caveats (${cleanSectionLimitations.length})`, cleanSectionLimitations, {
    bg: COLORS.surfaceAlt,
    border: COLORS.border,
    titleColor: COLORS.slate,
    fontSize: 6.3,
    gap: 1.8,
    padY: 4.2,
  });

  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 3 — Section 2: Company Financial Overview */
function renderFinancialOverview(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report);
  const fo = report.financialOverview;

  // 4-card metadata strip
  const gap = 8;
  const cw = (CONTENT_WIDTH - gap * 3) / 4;
  drawKpiCard(doc, MARGIN_X, y, cw, 40, 'Canonical Filings', String(fo.totalCanonicalFilings), `${fo.totalFinancialFilings} financial · ${fo.totalNonFinancialFilings} non-financial`, COLORS.teal);
  drawKpiCard(doc, MARGIN_X + cw + gap, y, cw, 40, 'Primary FYs', String(fo.primaryAccountsYears.length), `Missing: ${fo.missingAccountsYears.join(', ') || 'None'}`, COLORS.positive);
  drawKpiCard(doc, MARGIN_X + (cw + gap) * 2, y, cw, 40, 'Currency / Unit', `${fo.currency} · ${fo.normalizedUnit}`, 'Standardized scale', COLORS.teal);
  drawKpiCard(doc, MARGIN_X + (cw + gap) * 3, y, cw, 40, 'Revised FY 2021-22', 'S1171 Primary', 'S1166 superseded (excluded)', COLORS.warning);
  y += 49;

  // 9-row Yearly Snapshot Table
  y = drawSubLabel(doc, y, 'Yearly Financial Snapshot (Primary Accounts Filings Only)', COLORS.navy);
  const cols = [
    { label: 'FY', w: 54 },
    { label: 'Filing ID', w: 54 },
    { label: 'Orig. Unit', w: 54 },
    { label: 'Revenue (L)', w: 72, align: 'right' as const },
    { label: 'Profit (L)', w: 68, align: 'right' as const },
    { label: 'Margin (%)', w: 68, align: 'right' as const },
    { label: 'Filing Status', w: 157.28 },
  ];

  // Header
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, 16).fill(COLORS.navy);
  let cx = MARGIN_X;
  for (const col of cols) {
    doc
      .font('Helvetica-Bold')
      .fontSize(6.6)
      .fillColor(COLORS.white)
      .text(col.label, cx + 4, y + 5, {
        width: col.w - 8,
        align: col.align ?? 'left',
        lineBreak: false,
      });
    cx += col.w;
  }
  y += 16;

  for (let i = 0; i < fo.yearlySnapshot.length; i += 1) {
    const row = fo.yearlySnapshot[i];
    const isMissing = row.filingId === null;
    const isFlagged = row.m1IssueIds.length > 0;
    const rowH = 16;

    const bg = isMissing
      ? COLORS.missingBg
      : isFlagged
        ? COLORS.warningBg
        : i % 2 === 1
          ? COLORS.surface
          : COLORS.white;
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowH).fillAndStroke(bg, COLORS.borderLight);

    const statusStr = isMissing
      ? 'Missing reporting year'
      : isFlagged
        ? 'Requires unit verification'
        : formatFilingStatusDisplay(row.calculationStatus);
    const vals = [
      row.financialYear,
      row.filingId ?? 'Missing',
      row.originalUnit ?? '—',
      isMissing ? 'Missing' : formatPdfLakhs(row.revenueLakhs),
      isMissing ? 'Missing' : formatPdfLakhs(row.profitLakhs),
      isMissing ? 'Missing' : `${formatNumber(row.netProfitMarginPercent, 2)}%`,
      statusStr,
    ];

    cx = MARGIN_X;
    for (let c = 0; c < cols.length; c += 1) {
      const col = cols[c];
      const textColor = isMissing
        ? COLORS.missing
        : isFlagged && c >= 3
          ? COLORS.warning
          : c === 4 && row.profitLakhs !== null && row.profitLakhs < 0
            ? COLORS.negative
            : COLORS.slate;
      doc
        .font(isMissing ? 'Helvetica-Oblique' : c === 0 || c === 1 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(6.6)
        .fillColor(textColor)
        .text(vals[c], cx + 4, y + 4.8, {
          width: col.w - 8,
          align: col.align ?? 'left',
          lineBreak: false,
        });
      cx += col.w;
    }
    y += rowH;
  }
  y += 10;

  // Embedded Vector Mini Bar Charts (Revenue & Profit/Loss — verbatim snapshot, missing FY gap)
  const chartGap = 14;
  const chartW = (CONTENT_WIDTH - chartGap) / 2;
  const chartH = 98;
  const drawMiniBarChart = (
    x: number,
    title: string,
    values: Array<{ fy: string; val: number | null; flagged: boolean }>,
    posColor: string,
    allowNeg: boolean,
  ) => {
    doc.roundedRect(x, y, chartW, chartH, 4).fillAndStroke(COLORS.surface, COLORS.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor(COLORS.navy)
      .text(title, x + 8, y + 6, { width: chartW - 16, lineBreak: false });

    const plotX = x + 10;
    const plotW = chartW - 20;
    const plotTop = y + 22;
    const plotH = chartH - 38;
    const nums = values.map((v) => v.val).filter((v): v is number => v !== null);
    const maxV = Math.max(...nums, 1);
    const minV = allowNeg ? Math.min(...nums, 0) : 0;
    const span = maxV - minV || 1;
    const yFor = (v: number) => plotTop + ((maxV - v) / span) * plotH;
    const zeroY = yFor(0);

    doc
      .moveTo(plotX, zeroY)
      .lineTo(plotX + plotW, zeroY)
      .lineWidth(0.75)
      .strokeColor(COLORS.muted)
      .stroke();

    const slotW = plotW / values.length;
    const barW = Math.min(16, slotW * 0.6);

    values.forEach((pt, idx) => {
      const cxBar = plotX + idx * slotW + slotW / 2;
      const bx = cxBar - barW / 2;
      if (pt.val === null) {
        doc
          .save()
          .dash(2, { space: 2 })
          .rect(bx, plotTop + 4, barW, plotH - 6)
          .lineWidth(0.6)
          .strokeColor(COLORS.muted)
          .stroke()
          .restore();
      } else {
        const top = pt.val >= 0 ? yFor(pt.val) : zeroY;
        const bot = pt.val >= 0 ? zeroY : yFor(pt.val);
        const h = Math.max(2, bot - top);
        const fill = pt.flagged
          ? COLORS.warning
          : pt.val < 0
            ? COLORS.negative
            : posColor;
        doc.rect(bx, top, barW, h).fill(fill);
      }
      doc
        .font('Helvetica')
        .fontSize(4.9)
        .fillColor(pt.flagged ? COLORS.warning : COLORS.muted)
        .text(pt.fy.slice(2), cxBar - slotW / 2, y + chartH - 12, {
          width: slotW,
          align: 'center',
          lineBreak: false,
        });
    });
  };

  drawMiniBarChart(
    MARGIN_X,
    'Revenue Trend (INR Lakhs) — Gap: 2020-21 · Amber: Verify unit',
    fo.yearlySnapshot.map((s) => ({
      fy: s.financialYear,
      val: s.revenueLakhs,
      flagged: s.m1IssueIds.length > 0,
    })),
    COLORS.teal,
    false,
  );
  drawMiniBarChart(
    MARGIN_X + chartW + chartGap,
    'Net Profit / Loss (INR Lakhs) — Red: Loss · Amber: Verify unit',
    fo.yearlySnapshot.map((s) => ({
      fy: s.financialYear,
      val: s.profitLakhs,
      flagged: s.m1IssueIds.length > 0,
    })),
    COLORS.positive,
    true,
  );
  y += chartH + 10;

  y = drawSubLabel(doc, y, `Year-by-Year Summary Items (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 7.0, 3.0, 1.0);

  y = drawBulletBox(doc, y, `Section Caveats (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.8,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 4 — Section 3: Revenue Performance */
function renderRevenuePerformance(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report);

  // Compact YoY growth table extracted verbatim from M4 performanceNarrative
  const yoyObs = report.performanceNarrative.revenueTrends.filter(
    (o) => o.topic === 'yoy_change',
  );
  if (yoyObs.length > 0) {
    y = drawSubLabel(doc, y, 'Consecutive Year-on-Year Revenue Movements', COLORS.navy);
    const cols = [
      { label: 'FY Period', w: 94 },
      { label: 'Prev (INR L)', w: 64, align: 'right' as const },
      { label: 'Curr (INR L)', w: 64, align: 'right' as const },
      { label: 'YoY Growth', w: 96, align: 'right' as const },
      { label: 'Filings', w: 68 },
      { label: 'Reliability', w: 141.28 },
    ];
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, 16).fill(COLORS.navy);
    let cx = MARGIN_X;
    for (const c of cols) {
      doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.white).text(c.label, cx + 4, y + 5, {
        width: c.w - 8,
        align: c.align ?? 'left',
        lineBreak: false,
      });
      cx += c.w;
    }
    y += 16;

    yoyObs.forEach((obs, idx) => {
      const lowRel = obs.reliabilityQualification === 'low';
      const bg = lowRel ? COLORS.warningBg : idx % 2 === 1 ? COLORS.surface : COLORS.white;
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 16).fillAndStroke(bg, COLORS.borderLight);

      const pct = obs.metrics.growthPercentage;
      const pctStr = lowRel
        ? 'Not reliably comparable'
        : typeof pct === 'number'
          ? `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`
          : 'Not available';
      const vals = [
        obs.financialYears.join(' -> '),
        formatPdfLakhs(typeof obs.metrics.previousRevenueLakhs === 'number' ? obs.metrics.previousRevenueLakhs : null),
        formatPdfLakhs(typeof obs.metrics.currentRevenueLakhs === 'number' ? obs.metrics.currentRevenueLakhs : null),
        pctStr,
        obs.supportingFilingIds.join(' -> '),
        lowRel ? 'Requires unit verification' : 'Comparable consecutive filings',
      ];
      cx = MARGIN_X;
      vals.forEach((v, ci) => {
        doc
          .font(ci === 0 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(6.2)
          .fillColor(lowRel && ci >= 3 ? COLORS.warning : COLORS.slate)
          .text(v, cx + 4, y + 4.8, {
            width: cols[ci].w - 8,
            align: cols[ci].align ?? 'left',
            lineBreak: false,
          });
        cx += cols[ci].w;
      });
      y += 16;
    });
    y += 8;

    y = drawBulletBox(
      doc,
      y,
      'Revenue growth: Not reliably comparable (FY 2023-24 to FY 2024-25)',
      [
        PLAIN_EXPLANATIONS.revenueGrowthUnreliableExplanation,
        'Reported revenue figures are preserved separately without adjustment: FY 2023-24: INR 8.91 lakh (Filing S1239) and FY 2024-25: INR 1,124.60 lakh (Filing S1266).',
      ],
      {
        bg: COLORS.warningBg,
        border: COLORS.warningBorder,
        titleColor: COLORS.warning,
        fontSize: 6.7,
        gap: 2.0,
        padY: 4.5,
      },
    );
  }

  y = drawSubLabel(doc, y, `Revenue Observations (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 6.95, 3.5, 1.0);

  y = drawBulletBox(doc, y, `Data Limitations & Caveats (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.8,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 5 — Section 4: Profitability Analysis (14 items — clean 2-column layout) */
function renderProfitabilityAnalysis(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report, true);

  y = drawSubLabel(doc, y, `Profitability, Margin & Recovery Observations (${section.contentItems.length} full items)`, COLORS.navy);
  y = drawTwoColumnBulletItems(doc, y, section.contentItems.map(pdfText), 6.45, 4.2);

  y = drawBulletBox(doc, y, `Section Caveats (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.7,
    gap: 2.5,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 6 — Section 5: Financial Trend Observations */
function renderFinancialTrends(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report);

  const missingYrs = report.executiveSummary.missingYears;
  doc
    .roundedRect(MARGIN_X, y, CONTENT_WIDTH, 34, 4)
    .fillAndStroke(COLORS.tealSoft, COLORS.tealBorder);
  doc
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .fillColor(COLORS.teal)
    .text('MISSING-YEAR-AWARE TREND ANALYSIS', MARGIN_X + 10, y + 7, { lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(7.2)
    .fillColor(COLORS.slate)
    .text(
      missingYrs.length > 0
        ? `Missing reporting year(s) (${missingYrs.join(', ')}) strictly break consecutive-year trend sequences and are never treated as zero.`
        : 'All expected reporting years are present in the dataset.',
      MARGIN_X + 10,
      y + 18,
      { width: CONTENT_WIDTH - 20, lineBreak: false },
    );
  y += 44;

  y = drawSubLabel(doc, y, `Trend Observations (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 7.8, 6.5, 1.4);

  y = drawBulletBox(doc, y, `Section Caveats (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 7.4,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 7 — Section 6: Financial Risk Assessment */
function renderFinancialRisk(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report, true);
  const rn = report.riskNarrative;

  // Overall Financial Risk banner (qualitative rating only, no numeric score)
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, 42, 4).fillAndStroke(COLORS.surface, COLORS.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .fillColor(COLORS.navy)
    .text(
      `Overall Financial Risk: ${formatLabel(rn.overallRiskClassification)}`,
      MARGIN_X + 10,
      y + 7,
      { width: CONTENT_WIDTH - 190, lineBreak: false },
    );
  doc
    .font('Helvetica')
    .fontSize(6.0)
    .fillColor(COLORS.muted)
    .text('Internal rules-based score — NOT a credit score', PAGE_WIDTH - MARGIN_X - 185, y + 8.5, {
      width: 175,
      align: 'right',
      lineBreak: false,
    });
  doc
    .font('Helvetica')
    .fontSize(6.4)
    .fillColor(COLORS.slate)
    .text(PLAIN_EXPLANATIONS.riskMethodology, MARGIN_X + 10, y + 21, {
      width: CONTENT_WIDTH - 20,
      lineGap: 0.9,
    });
  y += 50;

  // 6-row Qualitative Risk Categories Table (no misleading numeric columns or bars)
  y = drawSubLabel(doc, y, 'Six Qualitative Financial Risk Areas', COLORS.navy);
  const cols = [
    { label: 'Assessment Area', w: 120 },
    { label: 'Qualitative Rating', w: 96 },
    { label: 'Evidence-Based Explanation', w: 311.28 },
  ];
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, 15).fill(COLORS.navy);
  let cx = MARGIN_X;
  for (const c of cols) {
    doc.font('Helvetica-Bold').fontSize(6.3).fillColor(COLORS.white).text(c.label, cx + 4, y + 4.5, {
      width: c.w - 8,
      lineBreak: false,
    });
    cx += c.w;
  }
  y += 15;

  rn.categories.forEach((cat, idx) => {
    const vals = [
      formatRiskCategoryName(cat.category),
      formatLabel(cat.classification),
      getCompleteRiskDescription(cat.category, cat.whyAssigned),
    ];
    doc.font('Helvetica').fontSize(6.2);
    let maxH = 0;
    for (let ci = 0; ci < cols.length; ci += 1) {
      const h = doc.heightOfString(vals[ci], { width: cols[ci].w - 8, lineGap: 0.8 });
      if (h > maxH) maxH = h;
    }
    const rowH = Math.max(20, maxH + 8);
    const bg = idx % 2 === 1 ? COLORS.surface : COLORS.white;
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowH).fillAndStroke(bg, COLORS.borderLight);

    cx = MARGIN_X;
    vals.forEach((v, ci) => {
      doc
        .font(ci === 0 || ci === 1 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(6.2)
        .fillColor(ci === 1 ? COLORS.warning : ci === 0 ? COLORS.navy : COLORS.slate)
        .text(v, cx + 4, y + 4, {
          width: cols[ci].w - 8,
          lineGap: 0.8,
        });
      cx += cols[ci].w;
    });
    y += rowH;
  });
  y += 8;

  y = drawSubLabel(doc, y, `Key Assessment Findings (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 6.45, 2.8, 0.85);

  y = drawBulletBox(doc, y, `Risk Caveats & Limitations (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.4,
    gap: 2.0,
    padY: 4.5,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 8 — Section 7: Financial Distress Indicators */
function renderDistressIndicators(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report);
  const indicators = report.riskNarrative.distressIndicators;

  y = drawSubLabel(doc, y, `Observable Warning Indicators (${indicators.length} — Non-Predictive)`, COLORS.navy);

  const gap = 8;
  const cardW = (CONTENT_WIDTH - gap) / 2;
  for (let i = 0; i < indicators.length; i += 2) {
    const rowInds = indicators.slice(i, i + 2);
    const heights = rowInds.map((ind) => {
      doc.font('Helvetica').fontSize(6.6);
      const eH = doc.heightOfString(pdfText(ind.explanation), { width: cardW - 18, lineGap: 1 });
      const cH = doc.heightOfString(pdfText(ind.caveat), { width: cardW - 18, lineGap: 0.9 });
      return 42 + eH + cH;
    });
    const rowH = Math.max(...heights);

    rowInds.forEach((ind, colIdx) => {
      const x = MARGIN_X + colIdx * (cardW + gap);
      const isLow = ind.severity === 'low';
      const accent = isLow ? COLORS.teal : COLORS.warning;
      doc
        .roundedRect(x, y, cardW, rowH, 4)
        .fillAndStroke(COLORS.surface, isLow ? COLORS.tealBorder : COLORS.warningBorder);
      doc.rect(x, y, 3, rowH).fill(accent);

      doc
        .font('Helvetica-Bold')
        .fontSize(6.4)
        .fillColor(accent)
        .text(`${formatLabel(ind.severity).toUpperCase()} INDICATOR`, x + 10, y + 6, {
          width: cardW - 20,
          lineBreak: false,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(COLORS.navy)
        .text(pdfText(ind.indicatorName), x + 10, y + 16, { width: cardW - 18, lineBreak: false });
      doc
        .font('Courier')
        .fontSize(6)
        .fillColor(COLORS.muted)
        .text(
          `FY: ${ind.financialYears.join(', ')}  |  Filings: ${ind.supportingFilingIds.join(', ')}`,
          x + 10,
          y + 27,
          { width: cardW - 18, lineBreak: false },
        );

      const cleanExp = pdfText(ind.explanation);
      const cleanCav = pdfText(ind.caveat);
      doc.font('Helvetica').fontSize(6.6).fillColor(COLORS.slate);
      const eH = doc.heightOfString(cleanExp, { width: cardW - 18, lineGap: 1 });
      doc.text(cleanExp, x + 10, y + 37, { width: cardW - 18, lineGap: 1 });

      doc
        .font('Helvetica-Oblique')
        .fontSize(6.2)
        .fillColor(COLORS.warning)
        .text(`Caveat: ${cleanCav}`, x + 10, y + 40 + eH, {
          width: cardW - 18,
          lineGap: 0.9,
        });
    });

    y += rowH + 8;
  }

  y = drawSubLabel(doc, y, `Summary Observations (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 6.9, 4.0, 1.05);

  y = drawBulletBox(doc, y, `Section Caveats (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.8,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 9 — Section 8: Data Reliability and Reporting Limitations */
function renderDataReliability(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report, true);
  const dr = report.dataReliability;

  const gap = 8;
  const cw = (CONTENT_WIDTH - gap * 3) / 4;
  drawKpiCard(
    doc,
    MARGIN_X,
    y,
    cw,
    46,
    'Missing Reporting Year',
    `${dr.missingFinancialYears.length} Year`,
    dr.missingFinancialYears.map((m) => m.financialYear).join(', ') || 'None',
    COLORS.missing,
  );
  drawKpiCard(
    doc,
    MARGIN_X + cw + gap,
    y,
    cw,
    46,
    'Unit Inconsistency',
    `${dr.unresolvedUnitAnomalies.length} Unresolved`,
    dr.unresolvedUnitAnomalies.map((u) => u.filingId).join(', ') || 'None',
    COLORS.warning,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cw + gap) * 2,
    y,
    cw,
    46,
    'Revised Filing',
    `${dr.revisedAndSupersededFilings.length} Resolved`,
    'S1171 primary · S1166 excl.',
    COLORS.positive,
  );
  drawKpiCard(
    doc,
    MARGIN_X + (cw + gap) * 3,
    y,
    cw,
    46,
    'Filing Chronology',
    `${dr.chronologyAnomalies.length} Review`,
    'Filing dates need clarification',
    COLORS.warning,
  );
  y += 55;

  y = drawSubLabel(doc, y, `Reliability Findings (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 6.95, 3.8, 1.0);

  if (dr.affectedComparisons.length > 0) {
    y = drawBulletBox(
      doc,
      y,
      `Affected Period Comparisons (${dr.affectedComparisons.length})`,
      dr.affectedComparisons.map(
        (c) => `FY ${c.financialYear} (${formatLabel(c.comparisonType)}) — ${formatFilingStatusDisplay(c.status)}: ${pdfText(c.reason)}`,
      ),
      {
        bg: COLORS.surfaceAlt,
        border: COLORS.border,
        titleColor: COLORS.navyMid,
        fontSize: 6.2,
        gap: 1.8,
        lineGap: 0.75,
        padY: 4.5,
      },
    );
  }

  y = drawBulletBox(doc, y, `Section Limitations (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.6,
    gap: 2.2,
    padY: 4.5,
  });
  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

/** Page 10 — Section 9: Filing-Level Evidence References (ALL 29 records, ALL 10 columns) */
function renderEvidenceReferences(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report, true);

  // Legend & disclaimer strip
  doc
    .roundedRect(MARGIN_X, y, CONTENT_WIDTH, 18, 3)
    .fillAndStroke(COLORS.surfaceAlt, COLORS.borderLight);
  doc
    .font('Helvetica')
    .fontSize(5.9)
    .fillColor(COLORS.slate)
    .text(
      `Total: ${report.evidenceReferences.length} records  |  Amber row = Verify unit (filing S1239 requires verification)  |  Calculated = derived from reported figures  |  No page-level citations exist.`,
      MARGIN_X + 7,
      y + 6,
      { width: CONTENT_WIDTH - 14, lineBreak: false },
    );
  y += 23;

  // 10-column Evidence Table — sum = 527.28 pt
  const cols = [
    { label: 'ID', w: 32 },
    { label: 'FY', w: 31 },
    { label: 'Filing', w: 27 },
    { label: 'Metric', w: 70 },
    { label: 'Origin', w: 52 },
    { label: 'Value', w: 58, align: 'right' as const },
    { label: 'Unit', w: 28 },
    { label: 'Role', w: 48 },
    { label: 'Pri.', w: 21, align: 'center' as const },
    { label: 'Source Reference', w: 160.28 },
  ];

  // Header
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, 15).fill(COLORS.navy);
  let cx = MARGIN_X;
  for (const col of cols) {
    doc
      .font('Helvetica-Bold')
      .fontSize(5.8)
      .fillColor(COLORS.white)
      .text(col.label, cx + 2.5, y + 4.5, {
        width: col.w - 5,
        align: col.align ?? 'left',
        lineBreak: false,
      });
    cx += col.w;
  }
  y += 15;

  for (let i = 0; i < report.evidenceReferences.length; i += 1) {
    const ev = report.evidenceReferences[i];
    const isQualityFlagged = ev.evidenceRole === 'quality_flagged';
    const isMissing = ev.valueOrigin === 'missing';
    const isDerived = ev.valueOrigin === 'derived_from_m2';

    const valueDisplay = isMissing
      ? 'Missing'
      : isDerived
        ? formatNumber(ev.derivedValue, 2)
        : formatNumber(ev.reportedValue, 2);

    const cells = [
      ev.evidenceId,
      ev.financialYear ?? '—',
      ev.filingId ?? '—',
      ev.metricOrFieldName,
      pdfOriginLabel(ev.valueOrigin),
      valueDisplay,
      ev.unit ?? '—',
      pdfRoleLabel(ev.evidenceRole),
      ev.isPrimaryRecord ? 'Yes' : 'No',
      sanitizeSourceReference(ev.sourceRecordReference),
    ];

    // Measure wrapped height per row dynamically so zero text is ever clipped
    const cellFontSize = 5.45;
    doc.font('Helvetica').fontSize(cellFontSize);
    let maxH = 0;
    for (let c = 0; c < cols.length; c += 1) {
      const h = doc.heightOfString(cells[c], {
        width: cols[c].w - 5,
        lineGap: 0.4,
      });
      if (h > maxH) maxH = h;
    }
    const rowH = Math.max(14.5, maxH + 5);

    const bg = isQualityFlagged
      ? COLORS.warningBg
      : isMissing
        ? COLORS.missingBg
        : i % 2 === 1
          ? COLORS.surface
          : COLORS.white;
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowH).fillAndStroke(bg, COLORS.borderLight);

    if (isQualityFlagged) {
      doc.rect(MARGIN_X, y, 2, rowH).fill(COLORS.warning);
    }

    cx = MARGIN_X;
    for (let c = 0; c < cols.length; c += 1) {
      const col = cols[c];
      const textColor = isQualityFlagged && (c === 0 || c === 7)
        ? COLORS.warning
        : isDerived && c === 4
          ? '#6D28D9'
          : isMissing
            ? COLORS.missing
            : COLORS.slate;
      doc
        .font(c === 0 ? 'Helvetica-Bold' : c === 9 ? 'Courier' : 'Helvetica')
        .fontSize(c === 9 ? 4.95 : cellFontSize)
        .fillColor(textColor)
        .text(cells[c], cx + 2.5, y + 2.6, {
          width: col.w - 5,
          align: col.align ?? 'left',
          lineGap: 0.4,
        });
      cx += col.w;
    }
    y += rowH;
  }

  y += 7;
  y = drawBulletBox(doc, y, `Evidence Limitations (${section.limitations.length})`, section.limitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.3,
    gap: 2.0,
    padY: 4.5,
  });
  return y;
}

/** Page 11 — Section 10: Conclusion and Assessment Limitations */
function renderConclusion(
  doc: Doc,
  report: CompanyIntelligenceReport,
  section: ReportSection,
): number {
  let y = drawSectionHeading(doc, BODY_TOP, section, report, true);
  const es = report.executiveSummary;
  const al = report.assessmentLimitations;

  // Final Assessment Summary Banner
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, 42, 5).fill(COLORS.navy);
  doc
    .font('Helvetica-Bold')
    .fontSize(6.5)
    .fillColor('#67E8F9')
    .text('FINAL FINANCIAL ASSESSMENT SUMMARY', MARGIN_X + 12, y + 7, { lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(COLORS.white)
    .text(
      `Health: ${formatHealthDisplayLabel(es.overallFinancialHealthFromM3)}   ·   Overall Financial Risk: ${formatLabel(es.overallRiskClassificationFromM3)}`,
      MARGIN_X + 12,
      y + 19,
      { width: CONTENT_WIDTH - 24, lineBreak: false },
    );
  y += 50;

  y = drawSubLabel(doc, y, `Synthesis Findings (${section.contentItems.length})`, COLORS.navy);
  y = drawCompactBulletItems(doc, y, section.contentItems.map(pdfText), 6.75, 2.8, 0.9);

  // All 10 assessmentLimitations grouped cleanly (4 Data + 3 Methodology + 3 Scope)
  y = drawBulletBox(doc, y, `Data Limitations (${al.dataLimitations.length})`, al.dataLimitations.map(pdfText), {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    titleColor: COLORS.warning,
    fontSize: 6.45,
    gap: 2.2,
    padY: 4.5,
  });
  y = drawBulletBox(
    doc,
    y,
    `Methodology Limitations (${al.methodologyLimitations.length})`,
    al.methodologyLimitations.map(pdfText),
    {
      bg: COLORS.surface,
      border: COLORS.border,
      titleColor: COLORS.navyMid,
      fontSize: 6.45,
      gap: 2.2,
      padY: 4.5,
    },
  );
  y = drawBulletBox(
    doc,
    y,
    `Scope Restrictions (${al.scopeRestrictions.length})`,
    al.scopeRestrictions.map(pdfText),
    {
      bg: COLORS.surfaceAlt,
      border: COLORS.border,
      titleColor: COLORS.slate,
      fontSize: 6.45,
      gap: 2.2,
      padY: 4.5,
    },
  );

  // Prominent Conclusion Disclaimer Box
  const cleanDisclaimer = pdfText(al.conclusionDisclaimer);
  doc.font('Helvetica-Bold').fontSize(6.9);
  const discH = doc.heightOfString(cleanDisclaimer, {
    width: CONTENT_WIDTH - 22,
    lineGap: 1.4,
  });
  const boxH = discH + 22;
  doc
    .roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxH, 4)
    .fillAndStroke(COLORS.negativeBg, COLORS.negativeBorder);
  doc
    .font('Helvetica-Bold')
    .fontSize(6.4)
    .fillColor(COLORS.negative)
    .text('ASSESSMENT DISCLAIMER', MARGIN_X + 11, y + 6, { lineBreak: false });
  doc
    .font('Helvetica-Bold')
    .fontSize(6.9)
    .fillColor(COLORS.navy)
    .text(cleanDisclaimer, MARGIN_X + 11, y + 16, {
      width: CONTENT_WIDTH - 22,
      lineGap: 1.4,
    });
  y += boxH + 7;

  y = drawEvidenceChips(doc, y, section.relatedEvidenceIds);
  return y;
}

export const CANONICAL_SECTION_IDS = [
  'executive-summary',
  'company-financial-overview',
  'revenue-performance',
  'profitability-analysis',
  'financial-trend-observations',
  'financial-risk-assessment',
  'financial-distress-indicators',
  'data-reliability-and-reporting-limitations',
  'filing-level-evidence-references',
  'conclusion-and-assessment-limitations',
] as const;

export type CanonicalSectionId = (typeof CANONICAL_SECTION_IDS)[number];

const CANONICAL_SECTION_SET = new Set<string>(CANONICAL_SECTION_IDS);

type SectionRenderer = (
  d: Doc,
  r: CompanyIntelligenceReport,
  s: ReportSection,
) => number;

const SECTION_RENDERERS: Record<CanonicalSectionId, SectionRenderer> = {
  'executive-summary': renderExecutiveSummary,
  'company-financial-overview': renderFinancialOverview,
  'revenue-performance': renderRevenuePerformance,
  'profitability-analysis': renderProfitabilityAnalysis,
  'financial-trend-observations': renderFinancialTrends,
  'financial-risk-assessment': renderFinancialRisk,
  'financial-distress-indicators': renderDistressIndicators,
  'data-reliability-and-reporting-limitations': renderDataReliability,
  'filing-level-evidence-references': renderEvidenceReferences,
  'conclusion-and-assessment-limitations': renderConclusion,
};

/**
 * Strictly validate canonical M4 report section IDs, uniqueness, completeness,
 * exact ordering, and 1-based sectionNumber values before creating any PDF document.
 */
function validateCanonicalSections(sections: readonly ReportSection[]): void {
  const seen = new Set<string>();

  for (const section of sections) {
    if (!CANONICAL_SECTION_SET.has(section.sectionId)) {
      throw new PdfGenerationError(
        `Unknown report section ID "${section.sectionId}".`,
        section.sectionId,
      );
    }
    if (seen.has(section.sectionId)) {
      throw new PdfGenerationError(
        `Duplicate report section ID "${section.sectionId}".`,
        section.sectionId,
      );
    }
    seen.add(section.sectionId);
  }

  const missingIds = CANONICAL_SECTION_IDS.filter((id) => !seen.has(id));
  if (sections.length !== CANONICAL_SECTION_IDS.length || missingIds.length > 0) {
    throw new PdfGenerationError(
      `Expected exactly ${CANONICAL_SECTION_IDS.length} canonical report sections, received ${sections.length}${missingIds.length > 0 ? ` (missing: ${missingIds.join(', ')})` : ''}.`,
    );
  }

  for (let i = 0; i < CANONICAL_SECTION_IDS.length; i += 1) {
    const expectedId = CANONICAL_SECTION_IDS[i];
    const expectedNumber = i + 1;
    const section = sections[i];

    if (section.sectionId !== expectedId) {
      throw new PdfGenerationError(
        `Invalid report section order at position ${expectedNumber}: expected "${expectedId}", received "${section.sectionId}".`,
        section.sectionId,
      );
    }
    if (section.sectionNumber !== expectedNumber) {
      throw new PdfGenerationError(
        `Invalid sectionNumber for "${section.sectionId}": expected ${expectedNumber}, received ${section.sectionNumber}.`,
        section.sectionId,
      );
    }
  }
}

/**
 * Deterministically render the complete M4 Company Intelligence Report into an
 * exact 11-page A4 PDF buffer (1 cover page + 10 section pages).
 * Throws PdfGenerationError if canonical section validation fails or any section
 * overflows its single-page vertical budget.
 */
export async function generateReportPdf(
  report: CompanyIntelligenceReport,
): Promise<GeneratedPdfResult> {
  validateCanonicalSections(report.reportSections);

  const filename = buildReportPdfFilename(report.company.name);

  return new Promise<GeneratedPdfResult>((resolve, reject) => {
    const doc = new PDFDocument({
      autoFirstPage: false,
      bufferPages: true,
      compress: true,
      info: {
        Title: `${report.company.name} — CorpFile Executive Summary Report`,
        Author: 'CorpFile Intelligence Platform',
        Subject: `Company Intelligence Report (${report.company.reportingPeriod})`,
        Creator: 'CorpFile PDF Export',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', (err) =>
      reject(
        new PdfGenerationError(
          err instanceof Error ? `PDF generation failed: ${err.message}` : 'PDF generation failed.',
        ),
      ),
    );

    try {
      // Page 1 — Cover
      doc.addPage({ size: 'A4', margin: 0 });
      renderCoverPage(doc, report);

      // Pages 2–11 — Strictly 1 canonical section per page (no unknown-section fallback)
      for (const section of report.reportSections) {
        const renderer = SECTION_RENDERERS[section.sectionId as CanonicalSectionId];
        if (!renderer) {
          throw new PdfGenerationError(
            `No PDF renderer registered for canonical section "${section.sectionId}".`,
            section.sectionId,
          );
        }

        const pageNumber = section.sectionNumber + 1;
        doc.addPage({ size: 'A4', margin: 0 });
        drawRunningChrome(doc, report, section, pageNumber);

        const endY = renderer(doc, report, section);
        assertWithinBudget(endY, section.sectionId, section.title);
      }

      const pageCount = doc.bufferedPageRange().count;
      if (pageCount !== TOTAL_EXPECTED_PAGES) {
        throw new PdfGenerationError(
          `Expected exactly ${TOTAL_EXPECTED_PAGES} PDF pages, generated ${pageCount}.`,
        );
      }

      doc.on('end', () => {
        resolve({
          buffer: Buffer.concat(chunks),
          pageCount,
          filename,
        });
      });

      doc.end();
    } catch (error) {
      reject(
        error instanceof PdfGenerationError
          ? error
          : new PdfGenerationError(
              error instanceof Error ? error.message : 'PDF generation failed.',
            ),
      );
    }
  });
}
