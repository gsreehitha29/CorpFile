import { formatLabel, getRiskTone } from '../utils/formatters.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface RiskScoreDisplayProps {
  classification: string;
  score: number | null;
  caption?: string;
}

/**
 * Prominent radial gauge displaying the overall composite financial risk score & rating.
 * Uses CSS variables so it renders cleanly in both dark and light themes.
 */
export function RiskScoreDisplay({
  classification,
  score,
  caption = 'Overall Financial Risk',
}: RiskScoreDisplayProps) {
  const tone = getRiskTone(classification);
  const strokeVar =
    tone === 'positive'
      ? 'var(--positive-solid)'
      : tone === 'warning'
        ? 'var(--warning-solid)'
        : tone === 'negative'
          ? 'var(--negative-solid)'
          : 'var(--accent)';

  const size = 132;
  const strokeWidth = 11;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="risk-gauge-panel" aria-label={`${caption}: ${formatLabel(classification)}`}>
      <span className="risk-gauge-caption">{caption}</span>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Composite risk score ${score ?? 'unavailable'} out of 100`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--gauge-track)"
            strokeWidth={strokeWidth}
          />
          {score !== null ? (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={strokeVar}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null}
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
          <span
            style={{
              fontSize: '1.9rem',
              fontWeight: 800,
              lineHeight: 1.05,
              color: 'var(--text)',
            }}
          >
            {score !== null ? score.toFixed(0) : '—'}
          </span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            / 100
          </span>
        </div>
      </div>
      <StatusBadge label={formatLabel(classification)} tone={tone} />
      <span className="risk-gauge-disclaimer">
        Rules-based assessment from historical filings. Not a credit score or probability of default.
      </span>
    </div>
  );
}
