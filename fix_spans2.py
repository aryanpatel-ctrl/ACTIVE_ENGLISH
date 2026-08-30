import re

with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'r') as f:
    content = f.read()

content = content.replace("<span style={{ display: 'block', marginBottom: '8px' }}>", "<span>")

with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'w') as f:
    f.write(content)

with open('apps/web/src/components/reading/primitives/RadioSelect.jsx', 'r') as f:
    content = f.read()

content = content.replace("<span style={{ display: 'block', marginBottom: '8px' }}>", "<span>")

with open('apps/web/src/components/reading/primitives/RadioSelect.jsx', 'w') as f:
    f.write(content)

print("Fixed spans 2")
