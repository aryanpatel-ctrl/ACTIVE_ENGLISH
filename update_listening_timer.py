import re

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

# 1. Add states for audio durations and current time
state_code = """
  const [activePartIndex, setActivePartIndex] = useState(0);
  const [playingAudioIndex, setPlayingAudioIndex] = useState(0);
  const [audioDurations, setAudioDurations] = useState({});
  const [currentAudioTime, setCurrentAudioTime] = useState(0);
  const audioRef = useRef(null);
  
  // Is the student actively taking the test (not reviewing)
  const isTesting = !readOnly && !submitted;
"""

if "const [playingAudioIndex" not in content:
    content = re.sub(r"const \[activePartIndex, setActivePartIndex\] = useState\(0\);\s*", state_code, content)

# 2. Add hidden audio tags for all parts to pre-load durations, and the active player
hidden_audio_code = """
      {/* Hidden continuous audio player and metadata pre-loaders for active test mode */}
      {isTesting && (
        <div style={{ display: 'none' }}>
          {parts.map((part, idx) => (
            <audio
              key={part.section.id || idx}
              preload="metadata"
              src={part.section?.cmsListeningPart?.audioUrl || part.section?.audioUrl}
              onLoadedMetadata={(e) => {
                setAudioDurations(prev => ({ ...prev, [idx]: e.target.duration }));
              }}
            />
          ))}
          
          {started && parts[playingAudioIndex] && (
            <audio
              key={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
              ref={audioRef}
              src={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
              autoPlay
              onTimeUpdate={(e) => setCurrentAudioTime(e.target.currentTime)}
              onEnded={() => {
                if (playingAudioIndex < parts.length - 1) {
                  setPlayingAudioIndex(playingAudioIndex + 1);
                  setActivePartIndex(playingAudioIndex + 1); // Auto-advance the screen to the next part
                } else {
                  // Last part finished! Submit the test.
                  if (typeof onSubmitAttempt === 'function') {
                    setSubmitting(true);
                    onSubmitAttempt({ answers }).finally(() => {
                      setSubmitting(false);
                      setSubmitted(true);
                    });
                  } else {
                    setSubmitted(true);
                  }
                }
              }}
            />
          )}
        </div>
      )}
"""
if "Hidden continuous audio player and metadata pre-loaders" not in content:
    header_target = """<div className="ielts-reading-part-announcement-container" style={{ margin: '20px 20px 5px' }}>"""
    content = content.replace(header_target, hidden_audio_code + "\n        " + header_target)

# 3. Modify the timer calculation
# We need to replace the `secondsLeft` calculation in the header!
header_timer_target = """<div className="ielts-reading-time-clock">
            {Math.floor(secondsLeft / 60)}:
            {String(secondsLeft % 60).padStart(2, '0')}
          </div>"""

# Replace it with a dynamic calculation if `isTesting`.
header_timer_replacement = """<div className="ielts-reading-time-clock">
            {(() => {
              if (isTesting && started) {
                const totalAudioTime = parts.reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0);
                const previousAudioTime = parts.slice(0, playingAudioIndex).reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0);
                const remaining = Math.max(0, Math.floor(totalAudioTime - (previousAudioTime + currentAudioTime)));
                return (
                  <>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</>
                );
              }
              return (
                <>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</>
              );
            })()}
          </div>"""

content = content.replace(header_timer_target, header_timer_replacement)

# Also make sure we don't accidentally auto-submit from the regular timer if we are in listening mode!
# The regular timer auto-submits when secondsLeft === 0.
auto_submit_target = """  useEffect(() => {
    if (!serverDeadline || readOnly || submitted) return undefined;
    if (secondsLeft > 0) return undefined;
    if (typeof onSubmitAttempt !== 'function') return undefined;"""

auto_submit_replacement = """  useEffect(() => {
    if (skill === 'listening' && isTesting) return undefined; // Let the audio handle auto-submission
    if (!serverDeadline || readOnly || submitted) return undefined;
    if (secondsLeft > 0) return undefined;
    if (typeof onSubmitAttempt !== 'function') return undefined;"""
    
content = content.replace(auto_submit_target, auto_submit_replacement)

# Remove the visible audio player during test
announcement_target = """                {idx === activePartIndex && !hasLeftColumn && (
                  <div style={{ marginTop: '16px' }}>
                    <PartAudioPlayer"""
announcement_replacement = """                {idx === activePartIndex && !hasLeftColumn && !isTesting && (
                  <div style={{ marginTop: '16px' }}>
                    <PartAudioPlayer"""
content = content.replace(announcement_target, announcement_replacement)

# Using regex to replace the left column PartAudioPlayer if it exists (my previous script failed to push this)
content = re.sub(
    r"(\{skill === 'listening' \? \(\s*<div className=\"ielts-reading-transcript current\">\s*)<PartAudioPlayer([\s\S]*?onRequestNextPart=\{[^}]+\}\s*/>)",
    r"\1{!isTesting && (\n                  <PartAudioPlayer\2\n                )}",
    content
)


with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
print("Done updating ListeningCbtLayout for dynamic timer and continuous playback.")
