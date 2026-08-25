'use client';

import ReadingCbtLayout from '@/components/reading';

export default function CbtExamView({ skill = 'reading', durationMinutes, ...props }) {
  const listening = skill === 'listening';
  return (
    <ReadingCbtLayout
      {...props}
      skill={listening ? 'listening' : 'reading'}
      durationMinutes={durationMinutes ?? (listening ? 30 : 60)}
      showTranscript={Boolean(props.showTranscript)}
    />
  );
}
