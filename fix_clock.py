with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

target = """            <div className="archive-exam-timer" style={{ fontSize: '12px', fontWeight: 'normal' }}>
              <strong id="archive-timer-text" style={{ fontWeight: 'normal' }}>
                {formatTimer(secondsLeft)}
              </strong>
            </div>"""

replacement = """            <div className="archive-exam-timer" style={{ fontSize: '12px', fontWeight: 'normal' }}>
              <strong id="archive-timer-text" style={{ fontWeight: 'normal' }}>
                {(() => {
                  if (isTesting && started) {
                    const totalAudioTime = parts.reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0);
                    const previousAudioTime = parts.slice(0, playingAudioIndex).reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0);
                    const remaining = Math.max(0, Math.floor(totalAudioTime - (previousAudioTime + currentAudioTime)));
                    return formatTimer(remaining);
                  }
                  return formatTimer(secondsLeft);
                })()}
              </strong>
            </div>"""

content = content.replace(target, replacement)

# Fix the auto-submit effect which I also missed because the target string was wrong
auto_target = """  useEffect(() => {
    if (!serverDeadline || readOnly || submitted) return undefined;
    if (secondsLeft > 0) return undefined;
    if (typeof onSubmitAttempt !== 'function') return undefined;"""

auto_replacement = """  useEffect(() => {
    if (skill === 'listening' && isTesting) return undefined;
    if (!serverDeadline || readOnly || submitted) return undefined;
    if (secondsLeft > 0) return undefined;
    if (typeof onSubmitAttempt !== 'function') return undefined;"""

content = content.replace(auto_target, auto_replacement)

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
