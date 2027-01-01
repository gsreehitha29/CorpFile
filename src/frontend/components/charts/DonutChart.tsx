import type { DonutSlice } from './chartUtils.ts';

interface DonutChartProps {
  title: string;
  subtitle?: string;
  centerLabel?: string;
  slices: readonly DonutSlice[];
}

/** Crisp zero-dependency SVG donut chart for actual API classification distributions. */
export function DonutChart({
  title,
  subtitle,
  centerLabel = 'Total',
  slices,
}: DonutChartProps) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const size = 168;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  if (total === 0) {
    return (
      <div className="card">
        <h3 className="card-title">{title}</h3>
        <div className="state-box">No distribution data available.</div>
      </div>
    );
  }

  let cumulativeOffset = 0;

  return (
    <div className="card">
      <div className="card-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
      </div>

      <div className="donut-layout">
        <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={title}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="var(--gauge-track)"
              strokeWidth={strokeWidth}
            />
            {slices.map((slice) => {
              const frac = slice.count / total;
              const dashLength = frac * circumference;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              return (
                <circle
                  key={slice.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                >
                  <title>{`${slice.label}: ${slice.count} (${(frac * 100).toFixed(0)}%)`}</title>
                </circle>
              );
            })}
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text)' }}>
              {total}
            </span>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {centerLabel}
            </span>
          </div>
        </div>

        <ul className="donut-legend">
          {slices.map((slice) => (
            <li key={slice.label} className="donut-legend-row">
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: slice.color }} />
                <span>{slice.label}</span>
              </span>
              <span className="mono" style={{ fontWeight: 700, color: 'var(--text)' }}>
                {slice.count}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
