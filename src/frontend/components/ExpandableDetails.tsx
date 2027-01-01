import { useId, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from './Icons.tsx';

interface ExpandableDetailsProps {
  label?: string;
  expandedLabel?: string;
  defaultExpanded?: boolean;
  children: ReactNode;
}

/** Accessible keyboard-friendly disclosure / accordion panel. */
export function ExpandableDetails({
  label = 'View detailed explanation',
  expandedLabel = 'Hide detailed explanation',
  defaultExpanded = false,
  children,
}: ExpandableDetailsProps) {
  const [open, setOpen] = useState(defaultExpanded);
  const panelId = useId();

  return (
    <div className="expandable">
      <button
        type="button"
        className="expandable-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{open ? expandedLabel : label}</span>
        <ChevronDownIcon
          size={16}
          className={`expandable-chevron ${open ? 'open' : ''}`}
        />
      </button>
      {open ? (
        <div id={panelId} className="expandable-body">
          {children}
        </div>
      ) : null}
    </div>
  );
}
