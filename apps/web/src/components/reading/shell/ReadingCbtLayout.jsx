'use client';

/**
 * The reading exam is CbtShell with skill="reading".
 *
 * This file and its listening counterpart were 757 and 785 lines that shared
 * 591 of them. They had also drifted: the listening copy gates its left column
 * on showTranscript and derives the clock from audio length, both correct for
 * listening and both wrong for reading. Those differences now live as explicit
 * skill branches in one component instead of two files nobody diffs.
 */
import CbtShell from '@/components/exam/CbtShell';

export default function ReadingCbtLayout(props) {
  return <CbtShell {...props} skill={props.skill ?? 'reading'} />;
}
