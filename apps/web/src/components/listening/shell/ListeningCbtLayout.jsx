'use client';

/**
 * The listening exam is CbtShell with skill="listening".
 *
 * Listening differs from reading in three ways, all of them deliberate and all
 * now expressed as skill branches inside CbtShell: there is no passage column
 * during the sitting (the left column carries the transcript on review only),
 * the clock runs to the combined audio length plus the grace minute rather than
 * a fixed duration, and only the active part is mounted.
 */
import CbtShell from '@/components/exam/CbtShell';

export default function ListeningCbtLayout(props) {
  return <CbtShell {...props} skill={props.skill ?? 'listening'} />;
}
