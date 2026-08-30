with open('apps/web/src/components/reading/shell/styles/ielts-cbt.css', 'r') as f:
    css = f.read()

target = """.ielts-reading-resize-handle div {
    position: absolute;
    left: -12px;
    border: 1px solid black;
    background-color: white;
    width: 24px;
    height: 24px;
    line-height: 24px;
    color: rgb(33, 33, 33);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: default;
    grid-row: 2;
}"""
replace = """.ielts-reading-resize-handle div {
    position: absolute;
    left: -12px;
    border: 1px solid black;
    background-color: white;
    width: 24px;
    height: 24px;
    line-height: 24px;
    color: rgb(33, 33, 33);
    display: flex;
    align-items: center;
    justify-content: center;
}"""

if target in css:
    css = css.replace(target, replace)
    with open('apps/web/src/components/reading/shell/styles/ielts-cbt.css', 'w') as f:
        f.write(css)
    print("Fixed ielts-cbt.css")
