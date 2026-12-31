/** Display-only formatting helpers. Never recalculates financial metrics or risk scores. */

export function formatLakhs(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Missing';
  }
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} L`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatMarginPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Missing';
  }
  return `${value.toFixed(2)}%`;
}

export function formatLabel(raw: string | null | undefined): string {
  if (!raw) return 'Unavailable';
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export interface ChartPoint {
  label: string;
  value: number | null;
  status: string;
  hasWarning: boolean;
  filingId: string | null;
  note?: string;
}

/**
 * Split chart data into contiguous non-null line segments so missing financial years
 * (e.g. FY 2020-21) NEVER get bridged by a misleading connecting line.
 */
export function splitIntoContiguousSegments(
  points: readonly ChartPoint[],
): Array<Array<{ index: number; point: ChartPoint }>> {
  const segments: Array<Array<{ index: number; point: ChartPoint }>> = [];
  let current: Array<{ index: number; point: ChartPoint }> = [];

  points.forEach((point, index) => {
    if (point.value === null || !Number.isFinite(point.value)) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push({ index, point });
    }
  });

  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

export type BadgeTone =
  | 'positive'
  | 'negative'
  | 'warning'
  | 'neutral'
  | 'info'
  | 'missing';

export function getRiskTone(level: string | null | undefined): BadgeTone {
  switch (level) {
    case 'low':
    case 'stable':
    case 'high_reliability':
    case 'strong':
      return 'positive';
    case 'moderate':
    case 'moderately_volatile':
    case 'moderate_reliability':
    case 'mixed_with_concerns':
      return 'warning';
    case 'high':
    case 'critical':
    case 'highly_volatile':
    case 'declining':
    case 'low_reliability':
    case 'weak':
      return 'negative';
    case 'insufficient_data':
      return 'missing';
    default:
      return 'neutral';
  }
}

export function getEvidenceRoleTone(role: string): BadgeTone {
  switch (role) {
    case 'supporting':
      return 'positive';
    case 'quality_flagged':
      return 'warning';
    case 'contradicting':
      return 'negative';
    case 'contextual':
      return 'info';
    default:
      return 'neutral';
  }
}

export function getOriginTone(origin: string): BadgeTone {
  switch (origin) {
    case 'source_reported':
      return 'positive';
    case 'derived_from_m2':
      return 'info';
    case 'missing':
      return 'missing';
    default:
      return 'neutral';
  }
}
