import type { ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery.ts';
import type { ChartPoint } from '../../utils/formatters.ts';
import type { AxisScale } from './scale.ts';

/** Shared size and spacing for both chart types. Phones get a narrower drawing, not a scroll bar. */
export interface ChartLayout {
  narrow: boolean;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  fontSize: number;
  yFor: (value: number) => number;
}

export function useChartLayout(scale: AxisScale): ChartLayout {
  const narrow = useMediaQuery('(max-width: 640px)');
  const width = narrow ? 350 : 560;
  const height = narrow ? 240 : 290;
  const top = 22;
  const bottom = 44; // Leaves room for a loss label above the year.
  const plotHeight = height - top - bottom;
  return {
    narrow,
    width,
    height,
    left: narrow ? 36 : 48,
    right: 8,
    top,
    bottom,
    fontSize: narrow ? 10 : 11.5,
    yFor: (value) => top + ((scale.max - value) / (scale.max - scale.min)) * plotHeight,
  };
}

/** "2016-17" on a laptop, "16-17" on a phone. */
export function yearLabel(financialYear: string, narrow: boolean): string {
  return narrow ? financialYear.slice(2) : financialYear;
}

export function GridLines({ scale, layout }: { scale: AxisScale; layout: ChartLayout }) {
  return (
    <>
      {scale.ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={layout.left}
            x2={layout.width - layout.right}
            y1={layout.yFor(tick)}
            y2={layout.yFor(tick)}
            stroke={tick === 0 ? 'var(--chart-zero)' : 'var(--chart-grid)'}
            strokeWidth={tick === 0 ? 1.5 : 1}
          />
          <text
            x={layout.left - 7}
            y={layout.yFor(tick) + 4}
            textAnchor="end"
            fontSize={layout.fontSize}
            fill="var(--chart-axis)"
          >
            {tick.toLocaleString('en-IN')}
          </text>
        </g>
      ))}
    </>
  );
}

export interface LegendEntry {
  label: string;
  color: string;
  dashed?: boolean;
}

interface ChartFrameProps {
  title: string;
  subtitle?: string;
  legend: readonly LegendEntry[];
  hovered: ChartPoint | null;
  hoveredText: string;
  children: ReactNode;
}

export function ChartFrame({
  title,
  subtitle,
  legend,
  hovered,
  hoveredText,
  children,
}: ChartFrameProps) {
  return (
    <div className="card chart-card">
      <h3 className="card-title">{title}</h3>
      {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
      <div className="chart-container">
        {children}
        {hovered ? (
          <div className="chart-tooltip" role="status">
            <strong>FY {hovered.label}</strong>
            <div>{hoveredText}</div>
            {hovered.filingId ? (
              <div className="chart-tooltip-note">Filing {hovered.filingId}</div>
            ) : null}
            {hovered.note ? <div className="chart-tooltip-note">{hovered.note}</div> : null}
          </div>
        ) : null}
      </div>
      <div className="chart-legend">
        {legend.map((entry) => (
          <span key={entry.label} className="legend-item">
            <span
              className={entry.dashed ? 'legend-dash' : 'legend-swatch'}
              style={entry.dashed ? { borderColor: entry.color } : { background: entry.color }}
            />
            {entry.label}
          </span>
        ))}
      </div>
    </div>
  );
}
