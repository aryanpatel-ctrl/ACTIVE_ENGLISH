import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCmsList } from '@/hooks/useCmsList';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

/** docs/IMPROVEMENT_PLAN.md 6.2: one list/search/paging/delete hook for the three builders. */
const rows = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}`, title: i % 2 ? `Odd ${i}` : `Even ${i}`, kind: i % 2 ? 'a' : 'b' }));
const labels = { load: 'load failed', delete: 'delete failed', confirm: 'Delete?', deleted: 'Deleted' };
const matches = (item, query) => item.title.toLowerCase().includes(query);

const fetchRows = async () => rows;
const noDelete = async () => undefined;
// The hook's callbacks must be stable (module-level in the builders), or it would reload forever.
const setup = (over = {}) =>
  renderHook(() =>
    useCmsList({
      active: true,
      fetchItems: over.fetchItems ?? fetchRows,
      matches,
      deleteItem: over.deleteItem ?? noDelete,
      labels,
      extraFilter: over.extraFilter,
    }),
  );

afterEach(() => vi.restoreAllMocks());

const refuse = async () => { throw new Error('in use'); };

describe('useCmsList', () => {
  it('loads, pages by ten, and searches the title', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toHaveLength(25);
    expect(result.current.paginated).toHaveLength(10);
    expect(result.current.totalPages).toBe(3);

    act(() => result.current.setPage(3));
    expect(result.current.paginated).toHaveLength(5);

    act(() => result.current.setSearchQuery('  ODD '));
    expect(result.current.filtered.every((row) => row.title.startsWith('Odd'))).toBe(true);
    expect(result.current.filtered).toHaveLength(12);
  });

  it('does not load while the list is hidden', async () => {
    const fetchItems = vi.fn(async () => rows);
    renderHook(() => useCmsList({ active: false, fetchItems, matches, deleteItem: async () => {}, labels }));
    await Promise.resolve();
    expect(fetchItems).not.toHaveBeenCalled();
  });

  it('deletes only after confirmation and drops the row from the list', async () => {
    const deleteItem = vi.fn(async () => undefined);
    const { result } = setup({ deleteItem });
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await act(() => result.current.remove('r0'));
    expect(deleteItem).not.toHaveBeenCalled();
    await act(() => result.current.remove('r0'));
    expect(deleteItem).toHaveBeenCalledWith('r0');
    expect(result.current.items.some((row) => row.id === 'r0')).toBe(false);
  });

  it('keeps the row when the server refuses the delete', async () => {
    const { result } = setup({ deleteItem: refuse });
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await act(() => result.current.remove('r1'));
    expect(result.current.items.some((row) => row.id === 'r1')).toBe(true);
  });
});
