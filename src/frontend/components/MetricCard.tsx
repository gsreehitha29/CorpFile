import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  badge?: ReactNode;
  accent?: boolean;
}

export function MetricCard({
  label,
  value,
  subtext,
  badge,
  accent = false,
}: MetricCardProps) {
  return (
    <div className={`kpi-card ${accent ? 'kpi-card-accent' : ''}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {badge}
      </div>
      <div className="kpi-value">{value}</div>
      {subtext ? <div className="kpi-subtext">{subtext}</div> : null}
    </div>
  );
}
