/**
 * Shown to staff on an attempt whose answers were written while the student's connection was down and
 * reached the server after the deadline (docs/IMPROVEMENT_PLAN.md 2.3). Nothing for a normal attempt.
 */
export default function LateSyncNotice({ at }) {
  if (!at) return null;
  const when = new Date(at);
  const text = Number.isNaN(when.getTime()) ? '' : ` Received ${when.toLocaleString()}.`;
  return (
    <div
      data-testid="late-sync-notice"
      role="note"
      className="rounded-xl border border-[#f0b36b] bg-[#fff4e5] px-4 py-3 text-xs text-[#7a4a00]"
    >
      <strong>Answers sent late.</strong> The student&apos;s connection was lost when the timer ended. What they
      wrote offline before the deadline was accepted afterwards; anything written after the deadline was
      ignored.{text}
    </div>
  );
}
