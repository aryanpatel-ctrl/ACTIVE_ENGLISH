'use client';

/** Offered when a builder item has a copy of unsaved work from an earlier session. */
export default function DraftBanner({ draft, onRestore, onDiscard }) {
  if (!draft) return null;
  const when = draft.savedAt ? new Date(draft.savedAt).toLocaleString() : 'earlier';
  return (
    <div
      role="status"
      data-testid="draft-banner"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
    >
      <span>Unsaved changes from {when} were kept on this computer.</span>
      <span className="flex gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="rounded-lg bg-[#1f2328] px-3 py-1.5 font-semibold text-white hover:bg-[#C86D3B]"
        >
          Restore them
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="rounded-lg border border-amber-300 px-3 py-1.5 font-semibold hover:bg-amber-100"
        >
          Discard
        </button>
      </span>
    </div>
  );
}
