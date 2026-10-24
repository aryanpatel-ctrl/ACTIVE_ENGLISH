'use client';

import { Maximize, Menu, Minimize } from 'lucide-react';

const iconButton = {
  cursor: 'pointer',
  color: '#333',
  display: 'flex',
  alignItems: 'center',
  background: 'none',
  border: 'none',
  padding: '4px',
};

/**
 * The bar across the top of every exam screen: brand, candidate, countdown, save status and the
 * full-screen and options buttons (docs/IMPROVEMENT_PLAN.md 6.4). Reading, Listening and Writing
 * each carried their own copy of this, which kept drifting apart.
 *
 * `onOpenOptions` may be left out to hide the options button (a preview embedded in another page).
 */
export default function ExamHeader({
  candidateName,
  timerText,
  urgent = false,
  saveStatus = '',
  isFullScreen = false,
  onToggleFullScreen,
  onOpenOptions = null,
}) {
  return (
    <header
      className="ielts-reading-site-header"
      id="cms-exam-header"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        padding: '5px',
        backgroundColor: urgent ? '#ffcccc' : 'white',
        borderBottom: '2px solid #e4e4e4',
        transition: 'background-color 0.3s ease',
        zIndex: 100,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div
          style={{
            fontSize: '26px',
            fontWeight: 700,
            color: '#C86D3B',
            fontFamily: 'var(--font-quicksand), var(--ielts-cbt-font, sans-serif)',
            letterSpacing: '0.2px',
            marginLeft: '7px',
          }}
        >
          ieltsedge
        </div>
        <div style={{ marginLeft: '24px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontWeight: 'bold', fontSize: '12px' }}>{candidateName}</div>
          <div
            className="archive-exam-timer"
            role="timer"
            aria-label="Time remaining"
            style={{ fontSize: '12px', fontWeight: 'normal' }}
          >
            <strong id="archive-timer-text" style={{ fontWeight: 'normal' }}>
              {timerText}
            </strong>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', marginRight: '10px', gap: '16px' }}>
        {saveStatus ? (
          <span style={{ fontSize: '13px', color: '#555', fontWeight: '500' }}>{saveStatus}</span>
        ) : null}
        <button
          type="button"
          style={iconButton}
          onClick={onToggleFullScreen}
          title="Toggle Full Screen"
          aria-label={isFullScreen ? 'Leave full screen' : 'Enter full screen'}
        >
          {isFullScreen ? <Minimize size={20} aria-hidden="true" /> : <Maximize size={20} aria-hidden="true" />}
        </button>
        {onOpenOptions ? (
          <button
            type="button"
            style={iconButton}
            onClick={onOpenOptions}
            aria-label="Options: contrast and text size"
            aria-haspopup="dialog"
          >
            <Menu size={24} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </header>
  );
}
