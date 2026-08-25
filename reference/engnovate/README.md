# Engnovate Cambridge IELTS Reading — UI reference

Offline snapshots for **HTML structure + CSS spacing**. Passages are copyrighted — product content comes from PTP/DB.

## Pages

| ID | Local file |
|----|------------|
| Cambridge 21 Test 1 | `html/cambridge-ielts-21-academic-reading-test-1.html` |
| Cambridge 20 Test 1–4 | `html/cambridge-ielts-20-academic-reading-test-*.html` |

CSS: `css/single_ielts_reading_test.css` → synced into `apps/web/.../ielts-cbt.css`.

## Primitive → engnovate markup

| Primitive | Engnovate pattern | App component |
|-----------|-------------------|---------------|
| `radio_select` | `Questions N–M` + instructions (no box) + `.question-item` with **A → radio → label** | `RadioSelect` |
| `checkbox_multi` | Same choice layout | `CheckboxMulti` |
| `text_blank` | Instructions + bordered wrapper; notes=`ul/li` inline inputs; table=grid; flowchart=nodes | `TextBlank` |
| `drag_drop_bank` | Summary/title + inline `options-drop-zone` + `dnd-panel` bank | `DragDropBank` |
| `classification_grid` | Instructions + optional bank + `.ielts-reading-matching-table` | `ClassificationGrid` |
| `diagram_label` | Instructions + image + positioned blanks | `DiagramLabel` |

## Shell (right pane)

```
h2.ielts-reading-question-section-heading
div.ielts-reading-question-section-content   ← instructions (TFNG/matching)
div.ielts-reading-section-content-wrapper    ← notes/summary/DnD/diagram body
div.ielts-reading-questions-list             ← stacked TFNG/MCQ items
```

## Shell (left pane)

```
div.ielts-reading-test-transcripts
  div.ielts-reading-transcript.current
    <p><em>You should spend about 20 minutes…</em></p>
    <p class="ielts-reading-passage-subhead"><strong>Title</strong></p>
    <p>…passage paragraphs…</p>
```

## Pattern files

See `patterns/` for TFNG, notes, matching table, DnD panel, summary DnD, spacing CSS.

## Key spacing

| Selector | Value |
|----------|--------|
| `.ielts-reading-questions` | `margin-bottom: 4rem` |
| `.ielts-reading-question-item` | `margin-bottom: 1.5rem` |
| `.ielts-reading-option` | `margin: 1rem 0` |
| `.ielts-reading-option-letter` | `margin-left: 20px` (indent) |
