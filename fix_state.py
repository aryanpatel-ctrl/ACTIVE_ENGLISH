with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

target = "  const audioRef = useRef(null);"
replacement = """  const audioRef = useRef(null);
  const [audioDurations, setAudioDurations] = useState({});
  const [currentAudioTime, setCurrentAudioTime] = useState(0);"""

content = content.replace(target, replacement)

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
