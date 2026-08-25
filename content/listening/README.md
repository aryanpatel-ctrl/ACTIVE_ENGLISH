# Listening papers

Original 40-question Academic Listening demos (4 parts).

They follow the **question-type mix** of Cambridge Academic Listening Tests 3 and 4
(form/notes completion, choose TWO, MCQ, matching from a box, lecture notes)
but the **wording, answers, and transcripts are original** on purpose.

Audio files are user-provided Cambridge IELTS 21 Academic Listening Test 3 / 4
recordings copied into `apps/web/public/audio/listening/`. The spoken content
therefore does **not** match the demo answer keys. Use these papers to exercise
the CBT player, autosave, and grading pipeline — not as authentic Cambridge keys.

To ship Cambridge-faithful papers later you need licensed question text + keys
(or fully original audio matched to original questions).

Generate + import:

```bash
python3 scripts/generate-listening-demos.py
npm run db:import-listening
```

Player behaviour (student CBT):

- Seek only within audio already heard
- Volume control + replay after a part finishes
- “Go to Part N+1” when a part recording ends
