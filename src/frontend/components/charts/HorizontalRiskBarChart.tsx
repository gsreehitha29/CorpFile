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
 * Qualitative risk category rating cards.
 * Intentionally avoids horizontal progress bars or equal-length visual indicators that
 * would imply numerical distinctions not produced by the approved qualitative assessment.
 */
export function HorizontalRiskBarChart({
  categories,
  title = 'Risk Category Ratings',
  subtitle = 'Qualitative ratings derived from available historical filings — no synthetic category scores are implied.',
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
              <p className="risk-qual-reason">
                {getShortRiskReason(cat.explanation, cat.category)}
              </p>
              {cat.supportingFilingIds.length > 0 ? (
                <div className="pill-row">
                  <span className="risk-source-label">Source filings:</span>
                  {cat.supportingFilingIds.map((fid) => (
                    <span key={fid} className="badge badge-neutral mono">
                      {fid}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
