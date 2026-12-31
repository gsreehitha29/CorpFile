interface PaginationControlsProps {
  totalMatchingRecords: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}

export function PaginationControls({
  totalMatchingRecords,
  currentPage,
  pageSize,
  totalPages,
  onPageChange,
}: PaginationControlsProps) {
  const safeTotalPages = Math.max(totalPages, 1);
  const start = totalMatchingRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalMatchingRecords);

  return (
    <div className="pagination">
      <span>
        Showing <strong>{start}</strong>–<strong>{end}</strong> of{' '}
        <strong>{totalMatchingRecords}</strong> record(s)
      </span>
      <div className="pagination-controls">
        <button
          className="btn"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          Previous
        </button>
        <span>
          Page {currentPage} / {safeTotalPages}
        </span>
        <button
          className="btn"
          disabled={currentPage >= safeTotalPages || totalPages === 0}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
