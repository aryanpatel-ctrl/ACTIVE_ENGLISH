export function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export function assignmentStatusLabel(status) {
  switch (status) {
    case 'not_started':
      return 'Not started';
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    default:
      return status || 'Unknown';
  }
}

export function assignmentStatusTone(status) {
  switch (status) {
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'in_progress':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    default:
      return 'border-border bg-secondary text-muted-foreground';
  }
}
