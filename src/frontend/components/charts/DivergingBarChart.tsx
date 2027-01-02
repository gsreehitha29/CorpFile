import { useState } from 'react';
import type { ChartPoint } from '../../utils/formatters.ts';
import {
  ChartFrame,
  GridLines,
  useChartLayout,
  yearLabel,
  type LegendEntry,
} from './ChartFrame.tsx';
import { niceScale } from './scale.ts';

interface DivergingBarChartProps {
  title: string;
  subtitle?: string;
  points: readonly (ChartPoint & { displayLabel?: string })[];
  positiveColor?: string;
  positiveLabel?: string;
  negativeLabel?: string;
  valueFormatter: (val: number) => string;
}

/**
 * Bars above and below a shared zero line. Years that cannot be compared get a dashed "N/C"
 * slot instead of a bar, so an unreliable percentage is never drawn.
 */
export function DivergingBarChart({
  title,
  subtitle,
  points,
  positiveColor = 'var(--positive-solid)',
  positiveLabel = 'Profit',
  negativeLabel = 'Loss',
  valueFormatter,
}: DivergingBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const values = points.flatMap((p) =>
    [p.value, p.likelyValue ?? null].filter((v): v is number => v !== null),
  );
  const scale = niceScale(values);
  const layout = useChartLayout(scale);
  const { narrow, width, height, left, right, top, bottom, fontSize, yFor } = layout;

  if (values.length === 0) {
    return (
      <div className="card">
        <h3 className="card-title">{title}</h3>
        <div className="state-box">No comparable figures available to plot.</div>
      </div>
    );
  }

  const slot = (width - left - right) / points.length;
  const barW = Math.min(36, slot * 0.64);
  const hovered = hoverIdx === null ? null : points[hoverIdx];

  const legend: LegendEntry[] = [
    { label: positiveLabel, color: positiveColor },
    ...(values.some((v) => v < 0)
      ? [{ label: negativeLabel, color: 'var(--negative-solid)' }]
      : []),
    ...(points.some((p) => p.hasWarning && p.value !== null)
      ? [{ label: 'Check this filing', color: 'var(--warning-solid)' }]
      : []),
    ...(points.some((p) => p.hasWarning && p.value === null)
      ? [{ label: 'Not reliably comparable (N/C)', color: 'var(--warning-solid)', dashed: true }]
      : []),
    ...(points.some((p) => p.likelyValue !== undefined)
      ? [{ label: 'If filed in crores (unconfirmed)', color: 'var(--warning-solid)', dashed: true }]
      : []),
  ];

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      legend={legend}
      hovered={hovered}
      hoveredText={
        hovered?.value != null
          ? valueFormatter(hovered.value)
          : hovered?.hasWarning
            ? 'Not reliably comparable'
            : (hovered?.displayLabel ?? 'No accounts filing')
      }
    >
      <svg
        className="chart-svg-responsive"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <GridLines scale={scale} layout={layout} />

        {points.map((p, idx) => {
          const cx = left + slot * (idx + 0.5);
          const x = cx - barW / 2;
          const unreliable = p.value === null && p.hasWarning;
          const barTop = p.value === null ? 0 : yFor(Math.max(p.value, 0));
          const barBottom = p.value === null ? 0 : yFor(Math.min(p.value, 0));
          const likelyTop = p.likelyValue === undefined ? null : yFor(p.likelyValue);

          return (
            <g
              key={p.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
            >
              <rect x={cx - slot / 2} y={0} width={slot} height={height} fill="transparent" />

              {likelyTop !== null ? (
                <>
                  <rect
                    x={x}
                    y={likelyTop}
                    width={barW}
                    height={yFor(0) - likelyTop}
                    rx="3"
                    fill="var(--warning-bg)"
                    stroke="var(--warning-solid)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={cx}
                    y={likelyTop - 7}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontWeight="700"
                    fill="var(--warning-fg)"
                  >
                    {p.likelyValue!.toFixed(0)}?
                  </text>
                </>
              ) : null}

              {p.value === null ? (
                <>
                  {unreliable ? (
                    <rect
                      x={x}
                      y={top + 6}
                      width={barW}
                      height={yFor(0) - top - 6}
                      rx="3"
                      fill="var(--warning-bg)"
                      stroke="var(--warning-solid)"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                  <text
                    x={cx}
                    y={(top + height - bottom) / 2}
                    textAnchor="middle"
                    fontSize={fontSize - 1.5}
                    fontWeight={unreliable ? '700' : '500'}
                    fill={unreliable ? 'var(--warning-fg)' : 'var(--chart-axis)'}
                  >
                    {unreliable ? 'N/C' : narrow ? '—' : (p.displayLabel ?? 'MISSING')}
                  </text>
                </>
              ) : (
                <>
                  <rect
                    x={x}
                    y={barTop}
                    width={barW}
                    height={Math.max(2, barBottom - barTop)}
                    rx="3"
                    fill={
                      p.hasWarning
                        ? 'var(--warning-solid)'
                        : p.value < 0
                          ? 'var(--negative-solid)'
                          : positiveColor
                    }
                    fillOpacity={hoverIdx === idx ? 1 : 0.9}
                  >
                    <title>{`FY ${p.label}: ${valueFormatter(p.value)}${p.filingId ? ` (filing ${p.filingId})` : ''}`}</title>
                  </rect>
                  <text
                    x={cx}
                    y={p.value < 0 || likelyTop !== null ? barBottom + 14 : barTop - 7}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontWeight="600"
                    fill={
                      p.hasWarning
                        ? 'var(--warning-fg)'
                        : p.value < 0
                          ? 'var(--negative-fg)'
                          : 'var(--text-secondary)'
                    }
                  >
                    {p.displayLabel ?? valueFormatter(p.value)}
                  </text>
                </>
              )}

              <text
                x={cx}
                y={height - 9}
                textAnchor="middle"
                fontSize={fontSize}
                fontWeight={p.hasWarning ? '700' : '500'}
                fill={p.hasWarning ? 'var(--warning-fg)' : 'var(--chart-axis)'}
              >
                {yearLabel(p.label, narrow)}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}
