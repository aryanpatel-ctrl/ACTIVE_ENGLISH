'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Generates an array of page numbers and ellipsis tokens.
 * E.g., [1, '...', 4, 5, 6, '...', 10]
 */
export function getPaginationRange(currentPage, totalPages, siblingCount = 1) {
  const totalNumbers = siblingCount * 2 + 3; // current + siblings + first + last
  const totalBlocks = totalNumbers + 2; // + 2 ellipses

  if (totalPages <= totalBlocks) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
  const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < totalPages - 2;

  const firstPageIndex = 1;
  const lastPageIndex = totalPages;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftItemCount = 3 + 2 * siblingCount;
    const leftRange = Array.from({ length: leftItemCount }, (_, i) => i + 1);
    return [...leftRange, '...', totalPages];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightItemCount = 3 + 2 * siblingCount;
    const rightRange = Array.from(
      { length: rightItemCount },
      (_, i) => totalPages - rightItemCount + i + 1
    );
    return [firstPageIndex, '...', ...rightRange];
  }

  if (shouldShowLeftDots && shouldShowRightDots) {
    const middleRange = Array.from(
      { length: rightSiblingIndex - leftSiblingIndex + 1 },
      (_, i) => leftSiblingIndex + i
    );
    return [firstPageIndex, '...', ...middleRange, '...', lastPageIndex];
  }

  return Array.from({ length: totalPages }, (_, i) => i + 1);
}

/**
 * Complete reusable pagination bar with range summary, page size selector, and number pills.
 */
export function Pagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  showPageSize = true,
  showRange = true,
  className,
}) {
  const safeCurrentPage = Math.max(1, Math.min(currentPage, totalPages || 1));
  const pageRange = React.useMemo(
    () => getPaginationRange(safeCurrentPage, totalPages, 1),
    [safeCurrentPage, totalPages]
  );

  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endItem = Math.min(safeCurrentPage * pageSize, totalItems);

  if (totalPages <= 1 && totalItems <= pageSize && !showPageSize) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3 text-xs text-[#5f6368]',
        className
      )}
    >
      {/* Left: Range and total info */}
      <div className="flex flex-wrap items-center gap-3">
        {showRange && totalItems > 0 && (
          <p className="text-xs text-[#5f6368]">
            Showing <span className="font-semibold text-[#1f2328]">{startItem}</span> to{' '}
            <span className="font-semibold text-[#1f2328]">{endItem}</span> of{' '}
            <span className="font-semibold text-[#1f2328]">{totalItems}</span> results
          </p>
        )}

        {/* Page size dropdown */}
        {showPageSize && onPageSizeChange && totalItems > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#5f6368]">Per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                if (onPageChange) onPageChange(1);
              }}
              className="h-7 rounded-md border border-[#d8dce0] bg-white px-2 text-xs font-medium text-[#1f2328] shadow-2xs hover:bg-[#fafafa] focus:border-[#1967d2] focus:outline-none"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right: Page navigation pills */}
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          {/* Previous Button */}
          <button
            type="button"
            disabled={safeCurrentPage <= 1}
            onClick={() => onPageChange && onPageChange(safeCurrentPage - 1)}
            className="inline-flex size-7 items-center justify-center rounded-lg border border-[#dadce0] bg-white text-[#5f6368] shadow-2xs hover:bg-[#f3f4f6] hover:text-[#1f2328] disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
            title="Previous page"
          >
            <ChevronLeft className="size-3.5" />
          </button>

          {/* Page numbers */}
          {pageRange.map((page, index) => {
            if (page === '...') {
              return (
                <span
                  key={`ellipsis-${index}`}
                  className="grid size-7 place-items-center text-xs text-[#8c8c8c]"
                >
                  <MoreHorizontal className="size-3.5" />
                </span>
              );
            }

            const isCurrent = page === safeCurrentPage;
            return (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange && onPageChange(Number(page))}
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-lg text-xs font-semibold transition-all shadow-2xs',
                  isCurrent
                    ? 'border border-[#1967d2] bg-[#1967d2] text-white'
                    : 'border border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f3f4f6] hover:text-[#1f2328]'
                )}
              >
                {page}
              </button>
            );
          })}

          {/* Next Button */}
          <button
            type="button"
            disabled={safeCurrentPage >= totalPages}
            onClick={() => onPageChange && onPageChange(safeCurrentPage + 1)}
            className="inline-flex size-7 items-center justify-center rounded-lg border border-[#dadce0] bg-white text-[#5f6368] shadow-2xs hover:bg-[#f3f4f6] hover:text-[#1f2328] disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
            title="Next page"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

// ── Atomic Primitives (matching standard design systems) ──

export const PaginationContainer = ({ className, ...props }) => (
  <nav
    role="navigation"
    aria-label="pagination"
    className={cn('mx-auto flex w-full justify-center', className)}
    {...props}
  />
);

export const PaginationContent = React.forwardRef(({ className, ...props }, ref) => (
  <ul
    ref={ref}
    className={cn('flex flex-row items-center gap-1', className)}
    {...props}
  />
));
PaginationContent.displayName = 'PaginationContent';

export const PaginationItem = React.forwardRef(({ className, ...props }, ref) => (
  <li ref={ref} className={cn('', className)} {...props} />
));
PaginationItem.displayName = 'PaginationItem';

export const PaginationLink = ({
  className,
  isActive,
  size = 'icon',
  ...props
}) => (
  <button
    aria-current={isActive ? 'page' : undefined}
    className={cn(
      'inline-flex size-7 items-center justify-center rounded-lg text-xs font-semibold shadow-2xs transition-colors',
      isActive
        ? 'border border-[#1967d2] bg-[#1967d2] text-white'
        : 'border border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f3f4f6] hover:text-[#1f2328]',
      className
    )}
    {...props}
  />
);
PaginationLink.displayName = 'PaginationLink';

export const PaginationPrevious = ({
  className,
  ...props
}) => (
  <PaginationLink
    aria-label="Go to previous page"
    className={cn('gap-1', className)}
    {...props}
  >
    <ChevronLeft className="size-3.5" />
  </PaginationLink>
);
PaginationPrevious.displayName = 'PaginationPrevious';

export const PaginationNext = ({
  className,
  ...props
}) => (
  <PaginationLink
    aria-label="Go to next page"
    className={cn('gap-1', className)}
    {...props}
  >
    <ChevronRight className="size-3.5" />
  </PaginationLink>
);
PaginationNext.displayName = 'PaginationNext';

export const PaginationEllipsis = ({
  className,
  ...props
}) => (
  <span
    aria-hidden
    className={cn('flex size-7 items-center justify-center text-[#8c8c8c]', className)}
    {...props}
  >
    <MoreHorizontal className="size-3.5" />
    <span className="sr-only">More pages</span>
  </span>
);
PaginationEllipsis.displayName = 'PaginationEllipsis';
