import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataTable from '@/components/ui/DataTable';

/**
 * DataTable backs the student and admin tables, so a fault here shows up in
 * several portals at once. It also carries a fix made during the main merge —
 * the page used to be clamped by writing back from an effect — and that had no
 * coverage until now.
 */

const columns = [
  { key: 'name', header: 'Name', render: (row) => row.name },
  { key: 'band', header: 'Band', render: (row) => row.band },
];

const rows = (n) =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Row ${i + 1}`, band: 6 + (i % 3) }));

afterEach(cleanup);

describe('DataTable rendering', () => {
  it('renders a row per record', () => {
    render(<DataTable columns={columns} data={rows(3)} pagination={false} />);
    expect(screen.getByText('Row 1')).toBeTruthy();
    expect(screen.getByText('Row 3')).toBeTruthy();
  });

  it('shows the empty message rather than an empty table', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="No attempts yet." />);
    expect(screen.getByText('No attempts yet.')).toBeTruthy();
  });

  it('shows a loading state instead of the empty message while loading', () => {
    render(<DataTable columns={columns} data={[]} loading emptyMessage="No attempts yet." />);
    expect(screen.queryByText('No attempts yet.')).toBeNull();
  });
});

describe('DataTable pagination', () => {
  it('shows only one page of rows at a time', () => {
    render(<DataTable columns={columns} data={rows(12)} pagination={{ pageSize: 5 }} />);
    expect(screen.getByText('Row 1')).toBeTruthy();
    expect(screen.queryByText('Row 6')).toBeNull();
  });

  it('moves to the next page', async () => {
    const { container } = render(
      <DataTable columns={columns} data={rows(12)} pagination={{ pageSize: 5 }} />,
    );
    const next = container.querySelector('[aria-label*="ext" i], [data-testid*="next" i]')
      ?? screen.getAllByRole('button').at(-1);

    await userEvent.click(next);
    expect(screen.queryByText('Row 1')).toBeNull();
    expect(screen.getByText('Row 6')).toBeTruthy();
  });

  // The regression this component shipped with: a shrinking dataset left the
  // stored page out of range, and an effect wrote the correction back.
  it('falls back to a valid page when the data shrinks beneath it', async () => {
    const { rerender } = render(
      <DataTable columns={columns} data={rows(12)} pagination={{ pageSize: 5 }} />,
    );

    const next = screen.getAllByRole('button').at(-1);
    await userEvent.click(next);
    await userEvent.click(next);
    expect(screen.getByText('Row 11')).toBeTruthy(); // page 3

    // A filter is applied and only two records remain.
    rerender(<DataTable columns={columns} data={rows(2)} pagination={{ pageSize: 5 }} />);

    // Must show the surviving rows, not an empty page 3.
    expect(screen.getByText('Row 1')).toBeTruthy();
    expect(screen.getByText('Row 2')).toBeTruthy();
  });

  it('leaves paging to the caller when it is controlled', async () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={rows(5)}
        page={2}
        onPageChange={onPageChange}
        totalItems={40}
        pagination={{ pageSize: 5 }}
      />,
    );

    // Server-side paging: the component must not slice the data itself.
    expect(screen.getByText('Row 1')).toBeTruthy();

    await userEvent.click(screen.getAllByRole('button').at(-1));
    expect(onPageChange).toHaveBeenCalled();
  });
});

describe('DataTable interaction', () => {
  it('reports the clicked row', async () => {
    const onRowClick = vi.fn();
    render(<DataTable columns={columns} data={rows(3)} pagination={false} onRowClick={onRowClick} />);

    await userEvent.click(screen.getByText('Row 2'));

    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onRowClick.mock.calls[0][0]).toMatchObject({ id: 'r2' });
  });
});
