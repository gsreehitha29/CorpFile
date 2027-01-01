import { formatLabel, getRiskTone } from '../utils/formatters.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface RiskScoreDisplayProps {
  classification: string;
  caption?: string;
}

const ASSESSMENT_EXPLANATION =
  'The assessment combines six areas of financial performance and reporting reliability using available historical filings.';

/**
 * Qualitative Overall Financial Risk panel.
 * Intentionally omits any numerical score (e.g., 45/100) so the rating is never
 * misread as a percentage, credit score, or probability of default.
 */
export function RiskScoreDisplay({
  classification,
  caption = 'Overall Financial Risk',
}: RiskScoreDisplayProps) {
  const tone = getRiskTone(classification);

  return (
    <div
      className="risk-gauge-panel"
      aria-label={`${caption}: ${formatLabel(classification)}`}
    >
      <span className="risk-gauge-caption">{caption}</span>
      <div
        style={{
          fontSize: '1.55rem',
          fontWeight: 800,
          lineHeight: 1.2,
          color: 'var(--text)',
          margin: '0.25rem 0 0.15rem',
        }}
      >
        {formatLabel(classification)}
      </div>
      <StatusBadge label={`Rating: ${formatLabel(classification)}`} tone={tone} />
      <span className="risk-gauge-disclaimer" style={{ maxWidth: '230px' }}>
        {ASSESSMENT_EXPLANATION}
      </span>
      <span className="risk-gauge-disclaimer" style={{ maxWidth: '230px' }}>
        Not a credit score or probability of default.
      </span>
    </div>
  );
}
