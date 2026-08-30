import re

files = [
    'apps/web/src/components/reading/shell/ReadingCbtLayout.jsx',
    'apps/web/src/components/listening/shell/ListeningCbtLayout.jsx',
    'apps/web/src/components/writing/WritingCbtLayout.jsx'
]

for filepath in files:
    with open(filepath, 'r') as f:
        content = f.read()
    
    # We want to add style={{ cursor: 'default', gridRow: 2 }} to className="ielts-reading-resize-handle"
    target = 'className="ielts-reading-resize-handle"'
    replacement = 'className="ielts-reading-resize-handle"\n          style={{ cursor: \'default\', gridRow: 2 }}'
    
    if "cursor: 'default', gridRow: 2" not in content:
        content = content.replace(target, replacement)
        with open(filepath, 'w') as f:
            f.write(content)
            print(f"Fixed {filepath}")
    else:
        print(f"Already fixed {filepath}")

