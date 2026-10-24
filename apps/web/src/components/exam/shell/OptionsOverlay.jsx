import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Contrast, Type, Check } from 'lucide-react';

/**
 * Official CBT Options sheet: contrast + text size.
 * Colors come from accessibility.css via theme tokens (no hardcoded whites).
 */
export default function OptionsOverlay({
  onClose,
  theme,
  setTheme,
  textSize,
  setTextSize,
}) {
  const [view, setView] = useState('main');
  const closeRef = useRef(null);

  // The parents pass a fresh onClose on every render (the exam clock re-renders them each second),
  // so it is read through a ref: depending on it re-ran this effect every second and pulled focus
  // back to the Close button while a keyboard user was choosing a contrast or text size.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // A dialog: Esc closes it, focus starts inside it once and returns to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <div className="options-overlay" role="dialog" aria-modal="true" aria-labelledby="options-overlay-title">
      <div className="options-overlay-header">
        {view !== 'main' ? (
          <button
            type="button"
            className="options-overlay-back"
            onClick={() => setView('main')}
          >
            <ChevronLeft size={20} />
            Options
          </button>
        ) : null}
        <h1 className="options-overlay-title" id="options-overlay-title">
          {view === 'main'
            ? 'Options'
            : view === 'contrast'
              ? 'Contrast'
              : 'Text size'}
        </h1>
        <button
          type="button"
          className="options-overlay-close"
          onClick={onClose}
          ref={closeRef}
          aria-label="Close options"
        >
          <X size={28} />
        </button>
      </div>

      <div className="options-overlay-panel">
        {view === 'main' ? (
          <>
            <button
              type="button"
              className="options-overlay-item"
              onClick={() => setView('contrast')}
            >
              <span className="options-overlay-item-left">
                <Contrast size={20} />
                Contrast
              </span>
              <ChevronRight size={20} />
            </button>
            <button
              type="button"
              className="options-overlay-item options-overlay-item-divider"
              onClick={() => setView('text-size')}
            >
              <span className="options-overlay-item-left">
                <Type size={20} />
                Text size
              </span>
              <ChevronRight size={20} />
            </button>
          </>
        ) : null}

        {view === 'contrast' ? (
          <>
            <button
              type="button"
              className="options-overlay-item"
              onClick={() => setTheme('default')}
            >
              <span>Black on white</span>
              {theme === 'default' ? <Check size={20} /> : null}
            </button>
            <button
              type="button"
              className="options-overlay-item options-overlay-item-divider"
              onClick={() => setTheme('white-on-black')}
            >
              <span>White on black</span>
              {theme === 'white-on-black' ? <Check size={20} /> : null}
            </button>
            <button
              type="button"
              className="options-overlay-item"
              onClick={() => setTheme('yellow-on-black')}
            >
              <span>Yellow on black</span>
              {theme === 'yellow-on-black' ? <Check size={20} /> : null}
            </button>
          </>
        ) : null}

        {view === 'text-size' ? (
          <>
            <button
              type="button"
              className="options-overlay-item"
              onClick={() => setTextSize('regular')}
            >
              <span>Regular</span>
              {textSize === 'regular' ? <Check size={20} /> : null}
            </button>
            <button
              type="button"
              className="options-overlay-item options-overlay-item-divider"
              onClick={() => setTextSize('large')}
            >
              <span>Large</span>
              {textSize === 'large' ? <Check size={20} /> : null}
            </button>
            <button
              type="button"
              className="options-overlay-item"
              onClick={() => setTextSize('extra-large')}
            >
              <span>Extra large</span>
              {textSize === 'extra-large' ? <Check size={20} /> : null}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
