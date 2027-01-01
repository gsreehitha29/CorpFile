import { useState } from 'react';
import type { ChartPoint } from '../../utils/formatters.ts';

interface DivergingBarChartProps {
  title: string;
  subtitle?: string;
  unitLabel: string;
  points: readonly (ChartPoint & {
    displayLabel?: string;
    isRecovery?: boolean;
    isUnreliableComparison?: boolean;
  })[];
  positiveColor?: string;
  negativeColor?: string;
  valueFormatter: (val: number) => string;
}

/**
 * Zero-baseline diverging SVG bar chart for Net Profit/Loss and reliable YoY Revenue Growth.
 * Never plots unreliable comparisons as misleading growth bars — displays distinct amber
 * dashed placeholders instead, while preserving missing-year gaps and recovery indicators.
 */
export function DivergingBarChart({
  title,
  subtitle,
  unitLabel,
  points,
  positiveColor = 'var(--positive-solid)',
  negativeColor = 'var(--negative-solid)',
  valueFormatter,
}: DivergingBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 296;
  const padLeft = 70;
  const padRight = 24;
  const padTop = 32;
  const padBottom = 50;

  const numericValues = points
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (numericValues.length === 0) {
    return (
      <div className="card">
        <h3 className="card-title">{title}</h3>
        <div className="state-box">No comparable values available to plot.</div>
      </div>
    );
  }

  const rawMin = Math.min(...numericValues, 0);
  const rawMax = Math.max(...numericValues, 0);
  const span = rawMax - rawMin || 1;
  const yMin = rawMin < 0 ? rawMin - span * 0.24 : 0;
  const yMax = rawMax > 0 ? rawMax + span * 0.24 : span * 0.22;
  const ySpan = yMax - yMin || 1;

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const slotW = innerW / points.length;
  const barW = Math.min(50, slotW * 0.58);

  const yFor = (val: number) => padTop + ((yMax - val) / ySpan) * innerH;
  const zeroY = yFor(0);

  const yTicks = Array.from({ length: 5 }, (_, i) => {
    const val = yMin + (i / 4) * ySpan;
    return { val, y: yFor(val) };
  });

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const hasUnreliableGap = points.some((p) => p.value === null && p.hasWarning);

  return (
    <div className="card" style={{ position: 'relative' }}>
      <div className="card-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        <span className="badge badge-neutral">{unitLabel}</span>
      </div>

      <div className="chart-scroll-hint" aria-hidden="true">
        Swipe horizontally to view all years →
      </div>

      <div className="chart-container" style={{ position: 'relative' }}>
        <svg
          className="chart-svg-responsive"
          viewBox={`0 0 ${width} ${height}`}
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
                fontSize="12.5"
                fontWeight="600"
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
              const isUnreliable = Boolean(p.hasWarning || p.isUnreliableComparison);
              return (
                <g
                  key={p.label}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
                >
                  <rect
                    x={x}
                    y={padTop + 6}
                    width={barW}
                    height={innerH - 12}
                    fill={isUnreliable ? 'var(--warning-bg)' : 'var(--missing-bg)'}
                    stroke={isUnreliable ? 'var(--warning-solid)' : 'var(--chart-missing)'}
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                    rx="4"
                  />
                  <text
                    x={cx}
                    y={padTop + innerH / 2 + 3}
                    textAnchor="middle"
                    fontSize="10.2"
                    fontWeight="700"
                    fill={isUnreliable ? 'var(--warning-fg)' : 'var(--chart-axis)'}
                  >
                    {isUnreliable ? 'N/C' : p.displayLabel ?? 'MISSING'}
                  </text>
                  <text
                    x={cx}
                    y={height - 16}
                    textAnchor="middle"
                    fontSize="12.5"
                    fontWeight="600"
                    fill={isUnreliable ? 'var(--warning-fg)' : 'var(--chart-axis)'}
                    fontStyle={isUnreliable ? 'normal' : 'italic'}
                  >
                    {p.label}
                  </text>
                </g>
              );
            }

            const barTop = p.value >= 0 ? yFor(p.value) : zeroY;
            const barBottom = p.value >= 0 ? zeroY : yFor(p.value);
            const barHeight = Math.max(4, barBottom - barTop);

            const fillColor = p.hasWarning
              ? 'var(--warning-solid)'
              : p.value < 0
                ? negativeColor
                : positiveColor;

            const labelText = p.displayLabel ?? valueFormatter(p.value);
            const labelY = p.value >= 0 ? barTop - 8 : barBottom + 16;

            return (
              <g
                key={p.label}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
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
                >
                  <title>
                    {`FY ${p.label}: ${valueFormatter(p.value)}${p.filingId ? ` (Filing ${p.filingId})` : ''}${p.hasWarning ? ' — Requires data verification' : ''}`}
                  </title>
                </rect>

                {p.isRecovery ? (
                  <text
                    x={cx}
                    y={Math.max(12, labelY - 14)}
                    textAnchor="middle"
                    fontSize="9.8"
                    fontWeight="700"
                    fill="var(--positive-fg)"
                  >
                    RECOVERY
                  </text>
                ) : null}

                <text
                  x={cx}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="11.2"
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
                  fontSize="12.5"
                  fill={p.hasWarning ? 'var(--warning-fg)' : 'var(--chart-axis)'}
                  fontWeight={p.hasWarning ? '700' : '600'}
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
                : hovered.hasWarning
                  ? 'Not reliably comparable'
                  : hovered.displayLabel ?? 'No filing available'}
            </div>
            {hovered.filingId ? (
              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Filing: {hovered.filingId}
              </div>
            ) : null}
            {hovered.hasWarning ? (
              <div style={{ fontSize: '0.73rem', color: 'var(--warning-fg)' }}>
                Requires verification (reporting-unit inconsistency)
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
          {hasUnreliableGap ? 'Not reliably comparable (N/C)' : 'Requires data verification'}
        </span>
        <span className="legend-item">
          <span
            style={{
              display: 'inline-block',
              width: '12px',
              borderTop: '2px dashed var(--chart-missing)',
            }}
          />
          Missing / Not applicable
        </span>
      </div>
    </div>
  );
}
