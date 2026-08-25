# Writing papers

Combined Academic Writing papers (Task 1 + Task 2 in one `skill: "writing"` JSON).

```bash
npm run db:import-writing
```

Files matched: `c21-*.json`, `demo-w-*.json`.

Task 1 chart images belong under `apps/web/public/images/writing/`
(referenced as `/images/writing/...` in JSON).

| File | Notes |
|------|--------|
| `c21-test-4.json` | Cambridge IELTS 21 Test 4 (user-provided) |
| `demo-w-001.json` | Original practice paper (commute chart + city-life essay) |

To add Cambridge Test 3: provide Task 1/2 text + chart image as a single
`c21-test-3.json` (same schema as Test 4), then re-import.
