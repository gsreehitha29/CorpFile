import type { ReactNode } from 'react';

interface KeyFindingsListProps {
  items: readonly ReactNode[];
  emptyMessage?: string;
}

export function KeyFindingsList({
  items,
  emptyMessage = 'No items reported.',
}: KeyFindingsListProps) {
  if (items.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        {emptyMessage}
      </p>
    );
  }
  return (
    <ul className="findings-list">
      {items.map((item, idx) => (
        <li key={idx}>{item}</li>
      ))}
    </ul>
  );
}
