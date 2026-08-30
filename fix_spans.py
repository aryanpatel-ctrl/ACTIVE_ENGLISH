with open('apps/web/src/components/reading/primitives/RadioSelect.jsx', 'r') as f:
    content = f.read()

target = """      <span style={{ display: 'block', marginBottom: '8px' }}>
        <QuestionNumber id={questionNumber} /> {payload.prompt}
      </span>"""
replace = """      <span>
        <QuestionNumber id={questionNumber} />{' '}
        <span>{payload.prompt}</span>
      </span>"""
content = content.replace(target, replace)

with open('apps/web/src/components/reading/primitives/RadioSelect.jsx', 'w') as f:
    f.write(content)

with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'r') as f:
    content2 = f.read()
target2 = """      <span>
        {slots.map((s, idx) => (
          <strong key={idx} className="ielts-reading-question-number" id={`ielts-reading-question-number-${s}`} style={{ marginRight: '4px' }}>
            {s}
          </strong>
        ))}
        {' '}<span>{payload.prompt}</span>
      </span>"""
replace2 = """      <span style={{ display: 'block', marginBottom: '8px' }}>
        {slots.map((s, idx) => (
          <strong key={idx} className="ielts-reading-question-number" id={`ielts-reading-question-number-${s}`} style={{ marginRight: '4px' }}>
            {s}
          </strong>
        ))}
        {' '}<span>{payload.prompt}</span>
      </span>"""
content2 = content2.replace(target2, replace2)
with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'w') as f:
    f.write(content2)

print("Fixed spans")
