'use client';

import * as React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Reusable Enterprise DataTable Component
 *
 * @param {Array} columns - Column configs: [{ key, header, render, className, headerClassName, align }]
 * @param {Array} data - Array of row records
 * @param {boolean} loading - Displays animated skeleton rows when true
 * @param {string|React.ReactNode} emptyMessage - Empty state message or custom element
 * @param {boolean|object} pagination - Pagination config: boolean or { pageSize, pageSizeOptions, showPageSize, showRange }
 * @param {number} page - Controlled page number (1-indexed)
 * @param {function} onPageChange - Callback when page changes
 * @param {number} pageSize - Controlled page size
 * @param {function} onPageSizeChange - Callback when page size changes
 * @param {number} totalItems - Controlled total items count (for server-side pagination)
 * @param {function} keyExtractor - Custom row key extractor (default: row.id || row._id || index)
 * @param {function} onRowClick - Optional callback on row click
 * @param {string|function} rowClassName - Optional custom class name for <tr>
 * @param {string} containerClassName - Outer wrapper class name
 * @param {string} tableClassName - Table element class name
 * @param {React.ReactNode} headerContent - Optional title or action buttons rendered above the table
 */
export default function DataTable({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = 'No records found.',
  pagination = true,
  page: controlledPage,
  onPageChange: controlledOnPageChange,
  pageSize: controlledPageSize,
  onPageSizeChange: controlledOnPageSizeChange,
  totalItems: controlledTotalItems,
  keyExtractor = (row, index) => row?.id || row?._id || row?.attemptId || row?.assignmentId || index,
  onRowClick,
  rowClassName,
  containerClassName,
  tableClassName,
  headerContent,
}) {
  // Default pagination options
  const paginationConfig = typeof pagination === 'object' ? pagination : {};
  const defaultPageSize = paginationConfig.pageSize || 10;
  const pageSizeOptions = paginationConfig.pageSizeOptions || [5, 10, 20, 50];
  const showPageSize = paginationConfig.showPageSize ?? true;
  const showRange = paginationConfig.showRange ?? true;

  // Uncontrolled pagination state (when not externally controlled)
  const [internalPage, setInternalPage] = React.useState(1);
  const [internalPageSize, setInternalPageSize] = React.useState(defaultPageSize);

  const rawPage = controlledPage !== undefined ? controlledPage : internalPage;
  const currentPageSize = controlledPageSize !== undefined ? controlledPageSize : internalPageSize;

  const handlePageChange = (newPage) => {
    if (controlledOnPageChange) {
      controlledOnPageChange(newPage);
    } else {
      setInternalPage(newPage);
    }
  };

  const handlePageSizeChange = (newSize) => {
    if (controlledOnPageSizeChange) {
      controlledOnPageSizeChange(newSize);
    } else {
      setInternalPageSize(newSize);
      setInternalPage(1);
    }
  };

  // Compute total items and page count
  const totalRecords = controlledTotalItems !== undefined ? controlledTotalItems : data.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / currentPageSize));
  // When the data shrinks the stored page can fall out of range. Clamp on read
  // instead of writing the correction back from an effect: every reader below
  // uses currentPage, so there is nothing left to synchronise.
  const currentPage = controlledTotalItems === undefined
    ? Math.min(rawPage, totalPages)
    : rawPage;

  // Sliced data for client-side pagination (when totalItems is not externally controlled)
  const displayData = React.useMemo(() => {
    if (!pagination) return data;
    if (controlledTotalItems !== undefined) return data; // server-side paginated already

    const start = (currentPage - 1) * currentPageSize;
    return data.slice(start, start + currentPageSize);
  }, [data, pagination, controlledTotalItems, currentPage, currentPageSize]);

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs',
        containerClassName
      )}
    >
      {/* Optional Top Header Content */}
      {headerContent && (
        <div className="border-b border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3">
          {headerContent}
        </div>
      )}

      {/* Main Table */}
      <Table className={tableClassName}>
        <TableHeader>
          <TableRow>
            {columns.map((col, colIndex) => {
              const alignClass =
                col.align === 'center'
                  ? 'text-center'
                  : col.align === 'right'
                  ? 'text-right'
                  : 'text-left';

              return (
                <TableHead
                  key={col.key || colIndex}
                  className={cn(alignClass, col.headerClassName)}
                >
                  {col.header}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>

        <TableBody>
          {loading ? (
            // Loading Skeletons
            Array.from({ length: Math.min(currentPageSize, 5) }).map((_, rowIndex) => (
              <TableRow key={`skeleton-row-${rowIndex}`}>
                {columns.map((col, colIndex) => (
                  <TableCell key={`skeleton-cell-${colIndex}`} className={col.className}>
                    <Skeleton className="h-4 w-full max-w-[140px] rounded bg-[#f0f1f2]" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : displayData.length === 0 ? (
            // Empty State
            <TableRow>
              <TableCell colSpan={columns.length} className="px-4 py-12 text-center text-xs text-[#5f6368]">
                {typeof emptyMessage === 'string' ? (
                  <div className="flex flex-col items-center justify-center">
                    <Inbox className="mb-2 size-7 text-[#8c8c8c]" />
                    <p className="font-medium text-[#1f2328]">{emptyMessage}</p>
                  </div>
                ) : (
                  emptyMessage
                )}
              </TableCell>
            </TableRow>
          ) : (
            // Data Rows
            displayData.map((row, rowIndex) => {
              const rowKey = keyExtractor(row, rowIndex);
              const customRowClass =
                typeof rowClassName === 'function' ? rowClassName(row, rowIndex) : rowClassName;

              return (
                <TableRow
                  key={rowKey}
                  onClick={() => onRowClick && onRowClick(row, rowIndex)}
                  className={cn(
                    onRowClick && 'cursor-pointer',
                    customRowClass
                  )}
                >
                  {columns.map((col, colIndex) => {
                    const alignClass =
                      col.align === 'center'
                        ? 'text-center'
                        : col.align === 'right'
                        ? 'text-right'
                        : 'text-left';

                    const cellContent = col.render
                      ? col.render(row, rowIndex)
                      : col.key
                      ? row[col.key]
                      : null;

                    return (
                      <TableCell
                        key={col.key || colIndex}
                        className={cn(alignClass, col.className)}
                      >
                        {cellContent}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      {/* Pagination Footer */}
      {pagination && !loading && totalRecords > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalRecords}
          pageSize={currentPageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          pageSizeOptions={pageSizeOptions}
          showPageSize={showPageSize}
          showRange={showRange}
        />
      )}
    </div>
  );
}
