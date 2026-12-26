'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

/**
 * The list half of every CMS builder: load when the list is on screen, a search box, paging, and
 * delete-with-confirmation (docs/IMPROVEMENT_PLAN.md 6.2).
 *
 *  - `active`: true while the list is the visible view (it reloads each time it becomes visible);
 *  - `fetchItems`: returns the array to list;
 *  - `matches(item, query)`: does an item fit the lower-cased, trimmed search text;
 *  - `deleteItem(id)`: removes one on the server;
 *  - `labels`: { load, delete, confirm, deleted } messages.
 *
 * Callers may pass `extraFilter(item)` (for example a type tab); changing it is their business,
 * pass a memoised function.
 */
export function useCmsList({ active, fetchItems, matches, deleteItem, labels, extraFilter }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchItems();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : labels.load);
    } finally {
      setLoading(false);
    }
  }, [fetchItems, labels.load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch when the list becomes visible
    if (active) void load();
  }, [active, load]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (extraFilter && !extraFilter(item)) return false;
      return !q || matches(item, q);
    });
  }, [extraFilter, items, matches, searchQuery]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const remove = useCallback(
    async (id) => {
      if (!window.confirm(labels.confirm)) return;
      try {
        await deleteItem(id);
        setItems((prev) => prev.filter((item) => item.id !== id));
        toast.success(labels.deleted);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : labels.delete);
      }
    },
    [deleteItem, labels.confirm, labels.delete, labels.deleted],
  );

  return {
    items,
    loading,
    searchQuery,
    setSearchQuery,
    page,
    setPage,
    rowsPerPage,
    setRowsPerPage,
    filtered,
    paginated,
    totalPages,
    remove,
  };
}
