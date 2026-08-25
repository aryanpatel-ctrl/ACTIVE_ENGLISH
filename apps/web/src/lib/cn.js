import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge conditional classes while resolving Tailwind utility conflicts. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
