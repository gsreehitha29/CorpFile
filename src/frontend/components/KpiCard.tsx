import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  badge?: ReactNode;
}

export function KpiCard({ label, value, subtext, badge }: KpiCardProps) {
  return (
    <div className="kpi-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <span className="kpi-label">{label}</span>
        {badge}
      </div>
      <div className="kpi-value">{value}</div>
      {subtext ? <div className="kpi-subtext">{subtext}</div> : null}
    </div>
  );
}
