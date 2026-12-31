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
  valueFormatter: (val: number) => string;
}

/**
 * Responsive SVG line chart that strictly breaks lines across missing periods
 * (e.g. FY 2020-21) and visually highlights quality-flagged points (e.g. CF-011).
 */
export function TrendLineChart({
  title,
  subtitle,
  unitLabel,
  points,
  strokeColor = '#2563eb',
  showZeroLine = false,
  valueFormatter,
}: TrendLineChartProps) {
  const width = 760;
  const height = 270;
  const padLeft = 72;
  const padRight = 28;
  const padTop = 26;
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
  const yMin = minVal - span * 0.12;
  const yMax = maxVal + span * 0.12;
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

  return (
    <div className="card">
      <div className="card-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        <span className="badge badge-neutral">{unitLabel}</span>
      </div>

      <div className="chart-container">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: '520px', height: 'auto', display: 'block' }}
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
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748b"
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
              stroke="#64748b"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
          ) : null}

          {/* Missing-year bands (never filled with zero!) */}
          {points.map((p, idx) =>
            p.value === null ? (
              <g key={`missing-${p.label}`}>
                <line
                  x1={xFor(idx)}
                  x2={xFor(idx)}
                  y1={padTop}
                  y2={height - padBottom}
                  stroke="#94a3b8"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                />
                <text
                  x={xFor(idx)}
                  y={padTop + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                  fontWeight="600"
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
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}

          {/* Data points with native SVG tooltips */}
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
                  fill="#94a3b8"
                  fontStyle="italic"
                >
                  {p.label}
                </text>
              );
            }
            const y = yFor(p.value);
            return (
              <g key={`pt-${p.label}`}>
                {p.hasWarning ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={9}
                    fill="#fef3c7"
                    stroke="#d97706"
                    strokeWidth="2"
                  />
                ) : null}
                <circle
                  cx={x}
                  cy={y}
                  r={4.5}
                  fill={p.hasWarning ? '#d97706' : strokeColor}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                >
                  <title>
                    {`FY ${p.label}: ${valueFormatter(p.value)} (${p.filingId ?? 'N/A'})${p.hasWarning ? ' — Quality warning (CF-011)' : ''}`}
                  </title>
                </circle>
                <text
                  x={x}
                  y={height - 16}
                  textAnchor="middle"
                  fontSize="11"
                  fill={p.hasWarning ? '#b45309' : '#475569'}
                  fontWeight={p.hasWarning ? '700' : '500'}
                >
                  {p.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="chart-legend">
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: strokeColor }} />
          Verified primary filing
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: '#d97706' }} />
          Quality-flagged (CF-011 — verify source)
        </span>
        <span className="legend-item">
          <span
            style={{
              display: 'inline-block',
              width: '14px',
              borderTop: '2px dashed #94a3b8',
            }}
          />
          Missing period (line intentionally broken)
        </span>
      </div>
    </div>
  );
}
