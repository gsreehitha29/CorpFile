/** Filing ID that opens the filing itself, so every claim on a page is one click from its source. */
export function FilingLink({ id }: { id: string }) {
  return (
    <a
      className="badge badge-neutral mono filing-link"
      href={`#/filings?q=${encodeURIComponent(id)}`}
      aria-label={`Open filing ${id}`}
    >
      {id}
    </a>
  );
}
