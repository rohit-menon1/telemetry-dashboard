import type { Pagination as PaginationInfo } from '@telemetry/shared';
import { PAGE_SIZES } from '../hooks/telemetryReducer';

interface Props {
  pagination: PaginationInfo;
  requestedPage: number;
  onPage: (page: number) => void;
  onPageSize: (limit: number) => void;
}

export function Pagination({ pagination, requestedPage, onPage, onPageSize }: Props) {
  const { page, limit, total } = pagination;
  const totalPages = Math.max(1, pagination.totalPages);
  const first = total === 0 ? 0 : (page - 1) * limit + 1;
  const hasPrevious = requestedPage > 1;
  const hasNext = requestedPage < totalPages;
  const last = Math.min(page * limit, total);

  return (
    <nav className="pager" aria-label="Pagination">
      <div className="pager-controls">
        <label className="page-size">
          Rows per page
          <select className="input" value={limit} onChange={(e) => onPageSize(Number(e.target.value))}>
            {PAGE_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <span>{total === 0 ? '0 readings' : `${first}–${last} of ${total}`}</span>
      </div>
      <div className="pager-controls">
        <button
          type="button"
          className="btn"
          aria-disabled={!hasPrevious}
          onClick={() => hasPrevious && onPage(requestedPage - 1)}
        >
          ‹ Previous
        </button>
        <span aria-current="page">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className="btn"
          aria-disabled={!hasNext}
          onClick={() => hasNext && onPage(requestedPage + 1)}
        >
          Next ›
        </button>
      </div>
    </nav>
  );
}
