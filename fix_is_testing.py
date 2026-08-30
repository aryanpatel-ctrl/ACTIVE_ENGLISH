with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'r') as f:
    lines = f.readlines()

new_lines = []
is_testing_lines = []
capturing = False

for line in lines:
    if "// Is the student actively taking the test" in line:
        capturing = True
        is_testing_lines.append(line)
    elif capturing and "const isTesting =" in line:
        is_testing_lines.append(line)
        capturing = False
    elif capturing:
        is_testing_lines.append(line)
    else:
        new_lines.append(line)
        if "const [submitted, setSubmitted]" in line:
            new_lines.extend(is_testing_lines)
            is_testing_lines = []

with open('apps/web/src/components/listening/shell/ListeningCbtLayout.jsx', 'w') as f:
    f.writelines(new_lines)
