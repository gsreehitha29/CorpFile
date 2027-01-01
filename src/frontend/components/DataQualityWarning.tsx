import type { ReactNode } from 'react';
import { AlertTriangleIcon } from './Icons.tsx';

interface DataQualityWarningProps {
  title?: string;
  children: ReactNode;
  tone?: 'warning' | 'info' | 'error';
}

export function DataQualityWarning({
  title = 'Data Quality Notice',
  children,
  tone = 'warning',
}: DataQualityWarningProps) {
  return (
    <div className={`callout callout-${tone}`} role="note">
      <div className="callout-title">
        <AlertTriangleIcon size={15} />
        <span>{title}</span>
      </div>
      <div>{children}</div>
    </div>
  );
}
