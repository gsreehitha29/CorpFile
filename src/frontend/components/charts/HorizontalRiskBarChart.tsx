import type { RiskCategoryItem } from '../../types/frontend.types.ts';
import { formatLabel, getRiskTone } from '../../utils/formatters.ts';

interface HorizontalRiskBarChartProps {
  categories: readonly RiskCategoryItem[];
  title?: string;
  subtitle?: string;
}

/** Horizontal comparison bar chart displaying all 6 M3 risk categories (0–100 ordinal scale). */
export function HorizontalRiskBarChart({
  categories,
  title = 'Risk Category Comparison (M3 Ordinal Score)',
  subtitle = 'Scores range 0–100 (heuristic ordinal scale, NOT probability of default).',
}: HorizontalRiskBarChartProps) {
  return (
    <div className="card">
      <div className="card-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <span className="badge badge-neutral">Scale: 0–100</span>
      </div>

      <div className="risk-bar-list" role="list" aria-label={title}>
        {categories.map((cat) => {
          const score = cat.ordinalScore ?? 0;
          const pct = Math.max(0, Math.min(100, score));
          const tone = getRiskTone(cat.classification);
          const colorVar =
            tone === 'positive'
              ? 'var(--positive-solid)'
              : tone === 'warning'
                ? 'var(--warning-solid)'
                : tone === 'negative'
                  ? 'var(--negative-solid)'
                  : 'var(--chart-missing)';

          return (
            <div key={cat.category} className="risk-bar-row" role="listitem">
              <div className="risk-bar-meta">
                <span className="risk-bar-label">{formatLabel(cat.category)}</span>
                <span className="risk-bar-values">
                  <span className={`badge badge-${tone}`}>
                    {formatLabel(cat.classification)}
                  </span>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--text)' }}>
                    {cat.ordinalScore ?? 'N/A'}
                  </span>
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    wt {cat.weight !== null ? `${(cat.weight * 100).toFixed(0)}%` : '—'}
                  </span>
                </span>
              </div>
              <div
                className="risk-bar-track"
                title={`${formatLabel(cat.category)}: score ${cat.ordinalScore ?? 'N/A'}/100, weight ${cat.weight !== null ? `${(cat.weight * 100).toFixed(1)}%` : 'N/A'}, contribution ${cat.weightedContribution?.toFixed(2) ?? 'N/A'}`}
              >
                <div
                  className="risk-bar-fill"
                  style={{ width: `${pct}%`, background: colorVar }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
