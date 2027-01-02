import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery.ts';

/** Filters stay open on a laptop and tuck behind one button on a phone, so results come first. */
export function FilterPanel({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  const narrow = useMediaQuery('(max-width: 640px)');
  const [open, setOpen] = useState(false);

  return (
    <>
      {narrow ? (
        <button
          type="button"
          className="btn filter-toggle"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide filters' : 'Filters'}
          {activeCount > 0 ? ` (${activeCount})` : ''}
        </button>
      ) : null}
      {!narrow || open ? children : null}
    </>
  );
}
