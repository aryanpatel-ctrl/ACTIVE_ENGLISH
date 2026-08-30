'use client';

import ReadingCbtLayout from '@/components/reading';
import ListeningCbtLayout from '@/components/listening/shell/ListeningCbtLayout';

export default function CbtExamView({ skill = 'reading', durationMinutes, ...props }) {
  const listening = skill?.toLowerCase() === 'listening';
  
  if (listening) {
    return (
      <ListeningCbtLayout
        {...props}
        skill="listening"
        durationMinutes={durationMinutes ?? 30}
        showTranscript={Boolean(props.showTranscript)}
      />
    );
  }
  
  return (
    <ReadingCbtLayout
      {...props}
      skill="reading"
      durationMinutes={durationMinutes ?? 60}
      showTranscript={Boolean(props.showTranscript)}
    />
  );
}
