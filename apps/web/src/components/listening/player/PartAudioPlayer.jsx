'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import './PartAudioPlayer.css';

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function PartAudioPlayer({
  src,
  title,
  partNumber,
  disabled = false,
  allowSeekBack = true,
  hasNextPart = false,
  onEnded,
  onRequestNextPart,
}) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [maxHeard, setMaxHeard] = useState(0);
  const [volume, setVolume] = useState(1);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setMaxHeard(0);
    setFinished(false);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.volume = volume;
      el.load();
    }
    // Reset only when the part audio source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) el.volume = volume;
  }, [volume]);

  const toggle = async () => {
    const el = audioRef.current;
    if (!el || disabled || !src) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      if (finished) {
        el.currentTime = 0;
        setFinished(false);
        setCurrent(0);
      }
      await el.play();
      setPlaying(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Audio could not start');
    }
  };

  const onTime = () => {
    const el = audioRef.current;
    if (!el) return;
    setCurrent(el.currentTime);
    setMaxHeard((prev) => Math.max(prev, el.currentTime));
  };

  const onSeek = (event) => {
    const el = audioRef.current;
    if (!el || disabled) return;
    const next = Number(event.target.value);
    const cap = allowSeekBack ? maxHeard : el.currentTime;
    el.currentTime = Math.min(next, cap);
    setCurrent(el.currentTime);
    if (finished && el.currentTime < (duration || 0) - 0.25) {
      setFinished(false);
    }
  };

  const handleEnded = () => {
    setPlaying(false);
    setFinished(true);
    const el = audioRef.current;
    if (el) {
      setCurrent(el.duration || current);
      setMaxHeard((prev) => Math.max(prev, el.duration || prev));
    }
    onEnded?.({ partNumber });
  };

  const pct = duration > 0 ? (current / duration) * 100 : 0;
  const heardPct = duration > 0 ? (maxHeard / duration) * 100 : 0;

  return (
    <div className="ielts-listening-player">
      <p className="ielts-listening-player-kicker">Part {partNumber} audio</p>
      <h2 className="ielts-listening-player-title">{title || `Section ${partNumber}`}</h2>
      <p className="ielts-listening-player-hint">
        Play the recording and answer as you listen. You can rewind, but you cannot skip
        ahead of what you have already heard.
      </p>

      <audio
        ref={audioRef}
        src={src || undefined}
        preload="auto"
        onTimeUpdate={onTime}
        onLoadedMetadata={() => {
          const el = audioRef.current;
          if (el) setDuration(el.duration || 0);
        }}
        onEnded={handleEnded}
        onError={() => toast.error('Audio file could not be loaded')}
      />

      <div className="ielts-listening-player-controls">
        <button
          type="button"
          className="ielts-listening-play"
          onClick={toggle}
          disabled={disabled || !src}
        >
          {playing ? 'Pause' : finished ? 'Replay' : 'Play'}
        </button>
        <span className="ielts-listening-clock">
          {formatClock(current)} / {formatClock(duration)}
        </span>
        <label className="ielts-listening-volume">
          <span className="ielts-listening-volume-label">Vol</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            disabled={disabled || !src}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume"
          />
        </label>
      </div>

      <div className="ielts-listening-seek-wrap">
        <div
          className="ielts-listening-heard"
          style={{ width: `${heardPct}%` }}
          aria-hidden
        />
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={current}
          disabled={disabled || !src}
          onChange={onSeek}
          aria-label="Audio position"
          className="ielts-listening-seek"
          style={{ '--pct': `${pct}%` }}
        />
      </div>

      {finished ? (
        <div className="ielts-listening-finished">
          <p>Part {partNumber} recording finished.</p>
          {hasNextPart && onRequestNextPart ? (
            <button
              type="button"
              className="ielts-listening-next-part"
              onClick={() => onRequestNextPart({ partNumber })}
              disabled={disabled}
            >
              Go to Part {Number(partNumber) + 1}
            </button>
          ) : (
            <p className="ielts-listening-finished-hint">
              Check your answers, then submit when you are ready.
            </p>
          )}
        </div>
      ) : null}

      {!src ? (
        <p className="ielts-listening-error">No audio attached to this part.</p>
      ) : null}
    </div>
  );
}
