# Reading content (Cambridge CBT format lock)

## Golden papers (locked)

These five papers define the accepted Cambridge Academic Reading CBT format:

- `cam-c20-t1.json` … `cam-c20-t4.json`
- `cam-c21-t1.json`

Fingerprints live in `cambridge.lock.json`. **Do not edit golden JSON casually.**

## Rules

Every paper imported to the DB must pass `finalizePtpPaper({ strict: true, cambridge: true })`:

- Exactly **40** questions, **3** passages
- Part ranges: Q1–13 → Passage 1, Q14–26 → Passage 2, Q27–40 → Passage 3
- Only the six CBT primitives + allowed IELTS question types
- No truncated summaries, no spurious O/R options, no jammed A./B. lists in instructions
- Notes keep full outline (headings + all bullets); blanks present in prompts

## Commands

```bash
# Validate all papers + check golden lock
npm run content:validate-cambridge

# After intentional golden updates, rewrite the lock
npm run content:lock-cambridge

# Import (runs validator first — fails if format is wrong)
npm run db:import-ptp
```
