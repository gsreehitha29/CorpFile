import { useState } from 'react';
import type { ChartPoint } from '../../utils/formatters.ts';

interface DivergingBarChartProps {
  title: string;
  subtitle?: string;
  unitLabel: string;
  points: readonly (ChartPoint & {
    displayLabel?: string;
    isRecovery?: boolean;
    isExtreme?: boolean;
  })[];
  positiveColor?: string;
  negativeColor?: string;
  valueFormatter: (val: number) => string;
  /** Optional cap for extreme distorted bars (e.g. CF-011 baseline +12,521%) to keep reliable bars readable. */
  visualCapAbs?: number;
}

/**
 * Zero-baseline diverging SVG bar chart for Net Profit/Loss and Revenue Growth %.
 * Preserves missing-year gaps, highlights losses below zero, marks recovery transitions,
 * and clearly calls out CF-011-affected bars without hiding exact values.
 */
export function DivergingBarChart({
  title,
  subtitle,
  unitLabel,
  points,
  positiveColor = 'var(--positive-solid)',
  negativeColor = 'var(--negative-solid)',
  valueFormatter,
  visualCapAbs,
}: DivergingBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 285;
  const padLeft = 68;
  const padRight = 24;
  const padTop = 30;
  const padBottom = 48;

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

  const effectiveValues = numericValues.map((v) =>
    visualCapAbs !== undefined ? Math.max(-visualCapAbs, Math.min(visualCapAbs, v)) : v,
  );
  const rawMin = Math.min(...effectiveValues, 0);
  const rawMax = Math.max(...effectiveValues, 0);
  const span = rawMax - rawMin || 1;
  const yMin = rawMin < 0 ? rawMin - span * 0.22 : 0;
  const yMax = rawMax > 0 ? rawMax + span * 0.22 : span * 0.2;
  const ySpan = yMax - yMin || 1;

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const slotW = innerW / points.length;
  const barW = Math.min(48, slotW * 0.58);

  const yFor = (val: number) => padTop + ((yMax - val) / ySpan) * innerH;
  const zeroY = yFor(0);

  const yTicks = Array.from({ length: 5 }, (_, i) => {
    const val = yMin + (i / 4) * ySpan;
    return { val, y: yFor(val) };
  });

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const hasCapped = points.some(
    (p) => p.value !== null && visualCapAbs !== undefined && Math.abs(p.value) > visualCapAbs,
  );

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

          {/* Prominent zero reference line */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--chart-zero)"
            strokeWidth="1.6"
          />

          {points.map((p, idx) => {
            const cx = padLeft + slotW * idx + slotW / 2;
            const x = cx - barW / 2;

            if (p.value === null) {
              return (
                <g
                  key={p.label}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <rect
                    x={x}
                    y={padTop + 4}
                    width={barW}
                    height={innerH - 8}
                    fill="var(--missing-bg)"
                    stroke="var(--chart-missing)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    rx="4"
                  />
                  <text
                    x={cx}
                    y={padTop + 18}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="var(--chart-axis)"
                  >
                    {p.displayLabel ?? 'MISSING'}
                  </text>
                  <text
                    x={cx}
                    y={height - 16}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--chart-axis)"
                    fontStyle="italic"
                  >
                    {p.label}
                  </text>
                </g>
              );
            }

            const cappedVal =
              visualCapAbs !== undefined
                ? Math.max(-visualCapAbs, Math.min(visualCapAbs, p.value))
                : p.value;
            const isCapped = visualCapAbs !== undefined && Math.abs(p.value) > visualCapAbs;
            const barTop = cappedVal >= 0 ? yFor(cappedVal) : zeroY;
            const barBottom = cappedVal >= 0 ? zeroY : yFor(cappedVal);
            const barHeight = Math.max(3, barBottom - barTop);

            const fillColor = p.hasWarning
              ? 'var(--warning-solid)'
              : p.value < 0
                ? negativeColor
                : positiveColor;

            const labelText =
              p.displayLabel ?? valueFormatter(p.value);
            const labelY = cappedVal >= 0 ? barTop - 7 : barBottom + 13;

            return (
              <g
                key={p.label}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={x}
                  y={barTop}
                  width={barW}
                  height={barHeight}
                  rx="4"
                  fill={fillColor}
                  fillOpacity={hoverIdx === idx ? 1 : 0.88}
                  stroke={p.hasWarning ? 'var(--warning-fg)' : 'none'}
                  strokeWidth={p.hasWarning ? 1.8 : 0}
                  strokeDasharray={isCapped ? '5 3' : undefined}
                >
                  <title>
                    {`FY ${p.label}: ${valueFormatter(p.value)}${p.filingId ? ` (${p.filingId})` : ''}${p.hasWarning ? ' — CF-011 quality warning' : ''}`}
                  </title>
                </rect>

                {p.isRecovery ? (
                  <text
                    x={cx}
                    y={Math.max(12, labelY - 13)}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="var(--positive-fg)"
                  >
                    RECOVERY
                  </text>
                ) : null}

                {isCapped ? (
                  <text
                    x={cx}
                    y={barTop + 14}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="800"
                    fill="#0b1323"
                  >
                    CAPPED
                  </text>
                ) : null}

                <text
                  x={cx}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={
                    p.hasWarning
                      ? 'var(--warning-fg)'
                      : p.value < 0
                        ? 'var(--negative-fg)'
                        : 'var(--text-secondary)'
                  }
                >
                  {labelText}
                </text>

                <text
                  x={cx}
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
                : hovered.displayLabel ?? 'Missing / Unavailable'}
            </div>
            {hovered.filingId ? (
              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Filing: {hovered.filingId}
              </div>
            ) : null}
            {hovered.hasWarning ? (
              <div style={{ fontSize: '0.73rem', color: 'var(--warning-fg)' }}>
                Quality-flagged (CF-011 baseline/value)
              </div>
            ) : null}
            {hovered.note && hovered.value === null ? (
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                {hovered.note}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="chart-legend">
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: positiveColor }} />
          Positive / Growth
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: negativeColor }} />
          Negative / Loss / Decline
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: 'var(--warning-solid)' }} />
          CF-011 quality-flagged
        </span>
        <span className="legend-item">
          <span
            style={{
              display: 'inline-block',
              width: '12px',
              borderTop: '2px dashed var(--chart-missing)',
            }}
          />
          Missing / N/A
        </span>
        {hasCapped ? (
          <span className="legend-item" style={{ color: 'var(--warning-fg)' }}>
            * Visual height capped at ±{visualCapAbs}% so reliable bars remain legible; exact value labelled.
          </span>
        ) : null}
      </div>
    </div>
  );
}
