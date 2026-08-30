import re

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

# Add states for continuous audio
state_target = "const [activePartIndex, setActivePartIndex] = useState(0);"
state_replacement = """const [activePartIndex, setActivePartIndex] = useState(0);
  const [playingAudioIndex, setPlayingAudioIndex] = useState(0);
  const audioRef = useRef(null);
  
  // Is the student actively taking the test (not reviewing)
  const isTesting = !readOnly && !submitted;
"""
if "const [playingAudioIndex, setPlayingAudioIndex] = useState(0);" not in content:
    content = content.replace(state_target, state_replacement)


# Render hidden audio player at the top level of the layout if isTesting
hidden_audio_code = """
      {/* Hidden continuous audio player for active test mode */}
      {isTesting && started && parts[playingAudioIndex] && (
        <audio
          ref={audioRef}
          src={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
          autoPlay
          onEnded={() => {
            if (playingAudioIndex < parts.length - 1) {
              setPlayingAudioIndex(playingAudioIndex + 1);
              setActivePartIndex(playingAudioIndex + 1); // Auto-advance the screen to the next part
            }
          }}
        />
      )}
"""
if "Hidden continuous audio player" not in content:
    # Insert right after the header
    header_target = "      >"
    # Actually wait, we should find `<div className="ielts-reading-part-announcement-container"`
    header_target = """        <div className="ielts-reading-part-announcement-container" style={{ margin: '20px 20px 5px' }}>"""
    content = content.replace(header_target, hidden_audio_code + header_target)


with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
print("Done modifying ListeningCbtLayout audio logic")
