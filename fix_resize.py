import re

def fix_file(filepath, state_var):
    with open(filepath, 'r') as f:
        content = f.read()
    
    target = f"const [{state_var}, set{state_var[0].upper() + state_var[1:]}] = useState(0);"
    replacement = target + f"\n\n  useEffect(() => {{\n    setPassageWidthPct(50);\n  }}, [{state_var}]);"
    
    if "setPassageWidthPct(50);" not in content:
        content = content.replace(target, replacement)
        with open(filepath, 'w') as f:
            f.write(content)
            print(f"Fixed {filepath}")
    else:
        print(f"Already fixed {filepath}")

fix_file('apps/web/src/components/reading/shell/ReadingCbtLayout.jsx', 'activePartIndex')
fix_file('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'activePartIndex')
fix_file('apps/web/src/components/writing/WritingCbtLayout.jsx', 'activeIndex')
