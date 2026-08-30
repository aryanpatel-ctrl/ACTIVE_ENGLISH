with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'r') as f:
    content = f.read()

target = """      <div className={`prim-checkbox-stem${multi ? ' prim-checkbox-stem-multi' : ''}`}>
        <span className="prim-checkbox-numbers">
          {slots.map((s) => (
            <QuestionNumber key={s} id={s} />
          ))}
        </span>
        <div className="prim-checkbox-body">
          <p className="prim-checkbox-prompt">{payload.prompt}</p>
          <p className="prim-hint">
            Choose {required} answer{required === 1 ? '' : 's'}
            {selected.length ? ` (${selected.length}/${required})` : ''}.
          </p>
        </div>
      </div>"""

replace = """      <span>
        {slots.map((s, idx) => (
          <strong key={idx} className="ielts-reading-question-number" id={`ielts-reading-question-number-${s}`} style={{ marginRight: '4px' }}>
            {s}
          </strong>
        ))}
        {' '}<span>{payload.prompt}</span>
      </span>"""

content = content.replace(target, replace)

with open('apps/web/src/components/reading/primitives/CheckboxMulti.jsx', 'w') as f:
    f.write(content)
print("Fixed CheckboxMulti.jsx stem")
