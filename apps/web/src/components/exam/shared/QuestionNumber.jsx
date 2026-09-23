'use client';

/** Boxed IELTS question number — palette scroll target. */
export default function QuestionNumber({ id, children = id }) {
  if (id == null || id === '') return null;
  return (
    <strong className="ielts-reading-question-number" id={`ielts-reading-question-number-${id}`}>
      {children}
    </strong>
  );
}
