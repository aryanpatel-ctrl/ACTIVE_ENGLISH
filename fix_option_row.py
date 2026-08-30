with open('apps/web/src/components/reading/shared/OptionRow.jsx', 'r') as f:
    content = f.read()

target = """  return (
    <div className="ielts-reading-option">
      {code && (
        <label className="ielts-reading-option-letter" htmlFor={inputId}>
          {code}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        name={name}
        value={option.id}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {text ? <span>{text}</span> : null}
    </div>
  );"""

replace = """  return (
    <div className="ielts-reading-option" style={{ opacity: disabled && !checked ? 0.6 : 1 }}>
      {code && (
        <label className="ielts-reading-option-letter" htmlFor={inputId} style={{ cursor: disabled ? 'not-allowed' : 'pointer' }}>
          {code}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        name={name}
        value={option.id}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {text ? <label htmlFor={inputId} style={{ cursor: disabled ? 'not-allowed' : 'pointer', marginLeft: '8px' }}>{text}</label> : null}
    </div>
  );"""

content = content.replace(target, replace)

with open('apps/web/src/components/reading/shared/OptionRow.jsx', 'w') as f:
    f.write(content)
print("Fixed OptionRow.jsx")
