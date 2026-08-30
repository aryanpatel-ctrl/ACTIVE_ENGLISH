import re
with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

target = """        <audio
          ref={audioRef}
          src={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
          autoPlay"""

replacement = """        <audio
          key={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
          ref={audioRef}
          src={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
          autoPlay"""

content = content.replace(target, replacement)

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
