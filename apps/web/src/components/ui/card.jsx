import { cn } from '@/lib/cn';

export function Card({ className, ...props }) {
  return (
    <section
      data-slot="card"
      className={cn('rounded-lg border border-border bg-white', className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return (
    <header
      data-slot="card-header"
      className={cn('flex items-start justify-between gap-4 border-b border-border p-5', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }) {
  return (
    <div data-slot="card-content" className={cn('p-5', className)} {...props} />
  );
}
