import { useState } from 'react';
import {
  splitIntoContiguousSegments,
  type ChartPoint,
} from '../utils/formatters.ts';

interface TrendLineChartProps {
  title: string;
  subtitle?: string;
  unitLabel: string;
  points: readonly ChartPoint[];
  strokeColor?: string;
  showZeroLine?: boolean;
  showValueLabels?: boolean;
  highlightLosses?: boolean;
  valueFormatter: (val: number) => string;
  compactFormatter?: (val: number) => string;
}

/**
 * Theme-aware interactive SVG line chart that strictly breaks lines across missing
 * periods (e.g. FY 2020-21), highlights quality-flagged points (CF-011), optionally
 * shows year-wise inline value labels, and exposes hover tooltips.
 */
export function TrendLineChart({
  title,
  subtitle,
  unitLabel,
  points,
  strokeColor = 'var(--chart-rev)',
  showZeroLine = false,
  showValueLabels = true,
  highlightLosses = false,
  valueFormatter,
  compactFormatter,
}: TrendLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 278;
  const padLeft = 72;
  const padRight = 28;
  const padTop = 30;
  const padBottom = 46;

  const numericValues = points
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (numericValues.length === 0) {
    return (
      <div className="card">
        <h3 className="card-title">{title}</h3>
        <div className="state-box">No numeric values available to plot.</div>
      </div>
    );
  }

  let minVal = Math.min(...numericValues);
  let maxVal = Math.max(...numericValues);
  if (showZeroLine) {
    minVal = Math.min(minVal, 0);
    maxVal = Math.max(maxVal, 0);
  }
  const span = maxVal - minVal || 1;
  const yMin = minVal - span * 0.16;
  const yMax = maxVal + span * 0.18;
  const ySpan = yMax - yMin || 1;

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    points.length === 1
      ? padLeft + innerW / 2
      : padLeft + (idx / (points.length - 1)) * innerW;
  const yFor = (val: number) => padTop + ((yMax - val) / ySpan) * innerH;

  const segments = splitIntoContiguousSegments(points);
  const gridTicks = 4;
  const yTicks = Array.from({ length: gridTicks + 1 }, (_, i) => {
    const val = yMin + (i / gridTicks) * ySpan;
    return { val, y: yFor(val) };
  });

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="card" style={{ position: 'relative' }}>
      <div className="card-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        <span className="badge badge-neutral">{unitLabel}</span>
      </div>

      <div className="chart-container" style={{ position: 'relative' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: '320px', height: 'auto', display: 'block' }}
          role="img"
          aria-label={title}
        >
          {/* Horizontal grid lines */}
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={t.y}
                y2={t.y}
                stroke="var(--chart-grid)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--chart-axis)"
              >
                {t.val.toFixed(0)}
              </text>
            </g>
          ))}

          {/* Optional zero reference line */}
          {showZeroLine && yMin <= 0 && yMax >= 0 ? (
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={yFor(0)}
              y2={yFor(0)}
              stroke="var(--chart-zero)"
              strokeWidth="1.4"
              strokeDasharray="4 4"
            />
          ) : null}

          {/* Missing-year bands (never filled with zero!) */}
          {points.map((p, idx) =>
            p.value === null ? (
              <g
                key={`missing-${p.label}`}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <line
                  x1={xFor(idx)}
                  x2={xFor(idx)}
                  y1={padTop}
                  y2={height - padBottom}
                  stroke="var(--chart-missing)"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                />
                <text
                  x={xFor(idx)}
                  y={padTop + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--chart-axis)"
                  fontWeight="700"
                >
                  MISSING
                </text>
              </g>
            ) : null,
          )}

          {/* Disjoint line segments across gaps */}
          {segments.map((seg, sIdx) => {
            if (seg.length < 2) return null;
            const d = seg
              .map(
                ({ index, point }, pIdx) =>
                  `${pIdx === 0 ? 'M' : 'L'} ${xFor(index).toFixed(1)} ${yFor(point.value!).toFixed(1)}`,
              )
              .join(' ');
            return (
              <path
                key={`seg-${sIdx}`}
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.6"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}

          {/* Data points with inline value labels & hover tooltip trigger */}
          {points.map((p, idx) => {
            const x = xFor(idx);
            if (p.value === null) {
              return (
                <text
                  key={`x-${p.label}`}
                  x={x}
                  y={height - 16}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--chart-axis)"
                  fontStyle="italic"
                >
                  {p.label}
                </text>
              );
            }
            const y = yFor(p.value);
            const isLoss = highlightLosses && p.value < 0;
            const dotColor = p.hasWarning
              ? 'var(--warning-solid)'
              : isLoss
                ? 'var(--negative-solid)'
                : strokeColor;
            const shortVal = compactFormatter
              ? compactFormatter(p.value)
              : p.value.toFixed(Math.abs(p.value) < 20 ? 1 : 0);
            const labelY = p.value < 0 ? y + 18 : y - 12;

            return (
              <g
                key={`pt-${p.label}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {p.hasWarning ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={10}
                    fill="var(--warning-bg)"
                    stroke="var(--warning-solid)"
                    strokeWidth="2"
                  />
                ) : null}
                <circle
                  cx={x}
                  cy={y}
                  r={hoverIdx === idx ? 6.5 : 4.8}
                  fill={dotColor}
                  stroke="var(--chart-node-stroke)"
                  strokeWidth="1.7"
                >
                  <title>
                    {`FY ${p.label}: ${valueFormatter(p.value)} (${p.filingId ?? 'N/A'})${p.hasWarning ? ' — Quality warning (CF-011)' : ''}`}
                  </title>
                </circle>

                {showValueLabels ? (
                  <text
                    x={x}
                    y={Math.max(13, Math.min(height - padBottom - 4, labelY))}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={
                      p.hasWarning
                        ? 'var(--warning-fg)'
                        : isLoss
                          ? 'var(--negative-fg)'
                          : 'var(--text-secondary)'
                    }
                  >
                    {shortVal}
                  </text>
                ) : null}

                <text
                  x={x}
                  y={height - 16}
                  textAnchor="middle"
                  fontSize="11"
                  fill={p.hasWarning ? 'var(--warning-fg)' : 'var(--chart-axis)'}
                  fontWeight={p.hasWarning ? '700' : '500'}
                >
                  {p.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered ? (
          <div className="chart-tooltip" role="status">
            <strong>FY {hovered.label}</strong>
            <div>
              {hovered.value !== null
                ? valueFormatter(hovered.value)
                : 'Missing (no filing)'}
            </div>
            {hovered.filingId ? (
              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Filing: {hovered.filingId}
              </div>
            ) : null}
            {hovered.hasWarning ? (
              <div style={{ fontSize: '0.73rem', color: 'var(--warning-fg)' }}>
                CF-011 quality-flagged — verify source
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="chart-legend">
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: strokeColor }} />
          Verified primary filing
        </span>
        {highlightLosses ? (
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--negative-solid)' }} />
            Negative / loss period
          </span>
        ) : null}
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: 'var(--warning-solid)' }} />
          Quality-flagged (CF-011 — verify source)
        </span>
        <span className="legend-item">
          <span
            style={{
              display: 'inline-block',
              width: '14px',
              borderTop: '2px dashed var(--chart-missing)',
            }}
          />
          Missing period (line intentionally broken)
        </span>
      </div>
    </div>
  );
}
