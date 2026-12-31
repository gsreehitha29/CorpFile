import type { BadgeTone } from '../utils/formatters.ts';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  title?: string;
}

export function StatusBadge({ label, tone = 'neutral', title }: StatusBadgeProps) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {label}
    </span>
  );
}
