import re

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    content = f.read()

# Remove the old hidden audio player
old_hidden = r"\s*\{/\* Hidden continuous audio player for active test mode \*/\}(.|\n)*?(?=\{/\* Hidden continuous audio player and metadata pre-loaders for active test mode \*/\})"
content = re.sub(old_hidden, "\n        ", content)

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.write(content)
