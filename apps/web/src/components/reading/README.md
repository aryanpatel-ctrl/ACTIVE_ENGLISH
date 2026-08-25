# Reading CBT components

Cambridge Academic Reading UI — one folder per concern, six primitives only.

```text
reading/
  index.js                 # public exports (ReadingCbtLayout)
  shell/
    ReadingCbtLayout.jsx   # test chrome: passage, palette, timer, review
    QuestionRenderer.jsx   # primitive switch
    styles/
      ielts-cbt.css        # engnovate base
      ielts-cbt-app.css    # app overrides
  primitives/
    RadioSelect.jsx        # radio_select
    CheckboxMulti.jsx      # checkbox_multi
    TextBlank.jsx          # text_blank
    DragDropBank.jsx       # drag_drop_bank
    ClassificationGrid.jsx # classification_grid
    DiagramLabel.jsx       # diagram_label
  shared/
    Instructions.jsx
    QuestionNumber.jsx
    BlankInput.jsx
    OptionRow.jsx
    OptionsBank.jsx
    primitiveUtils.js
```

Import:

```js
import ReadingCbtLayout from '@/components/reading';
```
