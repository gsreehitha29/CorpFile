import type { RiskCategoryItem } from '../types/frontend.types.ts';
import { getRiskCategoryDisplayName, getShortRiskReason } from '../utils/businessCopy.ts';
import { formatLabel, getRiskTone } from '../utils/formatters.ts';
import { FilingLink } from './FilingLink.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface RiskRatingListProps {
  categories: readonly RiskCategoryItem[];
  /** Names and ratings only, for the Overview. */
  compact?: boolean;
}

/** Word ratings only: bars or scores would suggest a precision these rules do not have. */
export function RiskRatingList({ categories, compact = false }: RiskRatingListProps) {
  return (
    <ul className={compact ? 'rating-list rating-list-compact' : 'rating-list'}>
      {categories.map((cat) => (
        <li key={cat.category}>
          <div className="rating-head">
            <strong>{getRiskCategoryDisplayName(cat.category)}</strong>
            <StatusBadge
              label={formatLabel(cat.classification)}
              tone={getRiskTone(cat.classification)}
            />
          </div>
          {compact ? null : (
            <>
              <p>{getShortRiskReason(cat.explanation, cat.category)}</p>
              {cat.supportingFilingIds.length > 0 ? (
                <div className="pill-row">
                  <span className="risk-source-label">Based on</span>
                  {cat.supportingFilingIds.map((id) => (
                    <FilingLink key={id} id={id} />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
