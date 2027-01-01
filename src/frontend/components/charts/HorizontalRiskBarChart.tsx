import type { RiskCategoryItem } from '../../types/frontend.types.ts';
import {
  getRiskCategoryDisplayName,
  getShortRiskReason,
} from '../../utils/businessCopy.ts';
import { formatLabel, getRiskTone } from '../../utils/formatters.ts';
import { StatusBadge } from '../StatusBadge.tsx';

interface HorizontalRiskBarChartProps {
  categories: readonly RiskCategoryItem[];
  title?: string;
  subtitle?: string;
}

/**
 * Qualitative risk category summary cards.
 * Intentionally avoids displaying repetitive identical category numbers while honestly
 * preserving the actual approved rating and distinct evidence-based rationale per category.
 */
export function HorizontalRiskBarChart({
  categories,
  title = 'Risk Category Ratings',
  subtitle = 'Qualitative ratings derived from available historical filings — expand each category on the Risk Assessment page for full evidence.',
}: HorizontalRiskBarChartProps) {
  return (
    <div className="card">
      <div className="card-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <span className="badge badge-neutral">6 Categories</span>
      </div>

      <div className="risk-qual-list">
        {categories.map((cat) => {
          const tone = getRiskTone(cat.classification);
          const indicatorColor =
            tone === 'positive'
              ? 'var(--positive-solid)'
              : tone === 'warning'
                ? 'var(--warning-solid)'
                : tone === 'negative'
                  ? 'var(--negative-solid)'
                  : 'var(--chart-missing)';
          const fillPct =
            tone === 'positive'
              ? 30
              : tone === 'warning'
                ? 58
                : tone === 'negative'
                  ? 85
                  : 18;

          return (
            <div key={cat.category} className="risk-qual-row">
              <div className="risk-bar-meta">
                <span className="risk-bar-label">
                  {getRiskCategoryDisplayName(cat.category)}
                </span>
                <StatusBadge
                  label={`Rating: ${formatLabel(cat.classification)}`}
                  tone={tone}
                />
              </div>
              <p className="risk-qual-reason">{getShortRiskReason(cat.explanation)}</p>
              <div className="risk-bar-track risk-bar-track-slim" aria-hidden="true">
                <div
                  className="risk-bar-fill"
                  style={{ width: `${fillPct}%`, background: indicatorColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
