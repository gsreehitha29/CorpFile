import { useState } from 'react';
import { splitIntoContiguousSegments, type ChartPoint } from '../utils/formatters.ts';
import {
  ChartFrame,
  GridLines,
  useChartLayout,
  yearLabel,
  type LegendEntry,
} from './charts/ChartFrame.tsx';
import { niceScale } from './charts/scale.ts';

interface TrendLineChartProps {
  title: string;
  subtitle?: string;
  points: readonly ChartPoint[];
  strokeColor?: string;
  valueFormatter: (val: number) => string;
  compactFormatter: (val: number) => string;
}

/**
 * Line chart that breaks at missing years instead of bridging them. A filing whose unit looks
 * wrong keeps its reported point; the alternative reading is drawn as a hollow, dashed marker.
 */
export function TrendLineChart({
  title,
  subtitle,
  points,
  strokeColor = 'var(--chart-rev)',
  valueFormatter,
  compactFormatter,
}: TrendLineChartProps) {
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
        <div className="state-box">No figures available to plot.</div>
      </div>
    );
  }

  const slot = (width - left - right) / points.length;
  const xFor = (idx: number) => left + slot * (idx + 0.5);
  const pathOf = (coords: ReadonlyArray<readonly [number, number]>) =>
    coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

  // Flagged points are left out of the solid line: joining them would draw a crash that the
  // filings do not support.
  const segments = splitIntoContiguousSegments(
    points.map((p) => (p.likelyValue === undefined ? p : { ...p, value: null })),
  );
  const hasAlternative = points.some((p) => p.likelyValue !== undefined);
  const hasWarning = points.some((p) => p.hasWarning);
  const hovered = hoverIdx === null ? null : points[hoverIdx];

  const legend: LegendEntry[] = [
    { label: 'As reported', color: strokeColor },
    ...(hasWarning ? [{ label: 'Check this filing', color: 'var(--warning-solid)' }] : []),
    ...(hasAlternative
      ? [{ label: 'If filed in crores (unconfirmed)', color: 'var(--warning-solid)', dashed: true }]
      : []),
  ];

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      legend={legend}
      hovered={hovered}
      hoveredText={hovered?.value == null ? 'No accounts filing' : valueFormatter(hovered.value)}
    >
      <svg
        className="chart-svg-responsive"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <GridLines scale={scale} layout={layout} />

        {segments.map((segment) =>
          segment.length > 1 ? (
            <path
              key={segment[0].index}
              d={pathOf(
                segment.map(({ index, point }) => [xFor(index), yFor(point.value!)] as const),
              )}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ) : null,
        )}

        {points.map((p, idx) => {
          if (p.likelyValue === undefined) return null;
          const around = [idx - 1, idx, idx + 1]
            .filter((i) => points[i] && (i === idx || points[i].value !== null))
            .map((i) => [xFor(i), yFor(i === idx ? p.likelyValue! : points[i].value!)] as const);
          return (
            <g key={`likely-${p.label}`}>
              <path
                d={pathOf(around)}
                fill="none"
                stroke="var(--warning-solid)"
                strokeWidth="2"
                strokeDasharray="5 5"
              />
              <circle
                cx={xFor(idx)}
                cy={yFor(p.likelyValue)}
                r="5"
                fill="var(--surface)"
                stroke="var(--warning-solid)"
                strokeWidth="2"
              />
              <text
                x={xFor(idx)}
                y={yFor(p.likelyValue) - 11}
                textAnchor="middle"
                fontSize={fontSize}
                fontWeight="700"
                fill="var(--warning-fg)"
              >
                {compactFormatter(p.likelyValue)}?
              </text>
            </g>
          );
        })}

        {points.map((p, idx) => {
          const x = xFor(idx);
          const color = p.hasWarning
            ? 'var(--warning-solid)'
            : p.value !== null && p.value < 0
              ? 'var(--negative-solid)'
              : strokeColor;
          return (
            <g
              key={p.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
            >
              {/* Full-height hit area so touch users don't have to land on a 5px dot. */}
              <rect x={x - slot / 2} y={0} width={slot} height={height} fill="transparent" />
              {p.value === null ? (
                <text
                  x={x}
                  y={(top + height - bottom) / 2}
                  textAnchor="middle"
                  fontSize={fontSize - 1.5}
                  fill="var(--chart-axis)"
                >
                  {narrow ? '—' : 'MISSING'}
                </text>
              ) : (
                <>
                  <circle
                    cx={x}
                    cy={yFor(p.value)}
                    r={hoverIdx === idx ? 6.5 : 4.8}
                    fill={color}
                    stroke="var(--chart-node-stroke)"
                    strokeWidth="1.5"
                  >
                    <title>{`FY ${p.label}: ${valueFormatter(p.value)}${p.filingId ? ` (filing ${p.filingId})` : ''}`}</title>
                  </circle>
                  <text
                    x={x}
                    y={p.value < 0 ? yFor(p.value) + 17 : yFor(p.value) - 10}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontWeight="600"
                    fill={p.hasWarning ? 'var(--warning-fg)' : 'var(--text-secondary)'}
                  >
                    {compactFormatter(p.value)}
                  </text>
                </>
              )}
              <text
                x={x}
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
