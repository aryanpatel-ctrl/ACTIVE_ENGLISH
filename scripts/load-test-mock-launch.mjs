/**
 * Mock-launch load test: the thundering herd at 10:00 when a scheduled mock
 * opens and every assigned student hits the platform at once.
 *
 * It drives the real journey (login -> start -> autosave -> submit) rather than
 * hammering one endpoint, because the interesting failures are in the
 * interaction: connection-pool exhaustion, the partial unique index under
 * concurrent starts, and argon2 CPU cost at login.
 *
 *   node scripts/load-test-mock-launch.mjs --url http://127.0.0.1:4300 \
 *        --students 1500 --concurrency 200
 */

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, []),
);

const BASE = args.url ?? 'http://127.0.0.1:4300';
const STUDENTS = Number(args.students ?? 1500);
const CONCURRENCY = Number(args.concurrency ?? 200);
const PAPER_ID = args.paper ?? '00000000-0000-4000-8000-00000000c001';
const MOCK_ID = args.mock ?? '00000000-0000-4000-8000-00000000d001';
const QUESTION_ID = args.question ?? '0489be00-1464-4305-bc85-8a271e7fc370';
const PASSWORD = 'LoadTest123!';
// Minting sessions directly is how we measure the exam endpoints past the login
// throttle. It is a measurement tool, not a claim that login scales — the login
// phase is reported separately and honestly.
const USERS_FILE = args.users ?? null;
const JWT_SECRET = args.secret ?? null;

const pct = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0;

class Phase {
  constructor(name) {
    this.name = name;
    this.ms = [];
    this.errors = new Map();
    this.ok = 0;
  }
  record(ms, status, detail) {
    this.ms.push(ms);
    if (status >= 200 && status < 300) this.ok++;
    else {
      const key = `${status} ${detail ?? ''}`.trim().slice(0, 70);
      this.errors.set(key, (this.errors.get(key) ?? 0) + 1);
    }
  }
  report() {
    const s = [...this.ms].sort((a, b) => a - b);
    const total = this.ms.length;
    return {
      name: this.name,
      total,
      ok: this.ok,
      failed: total - this.ok,
      p50: pct(s, 50),
      p95: pct(s, 95),
      p99: pct(s, 99),
      max: s.at(-1) ?? 0,
      errors: [...this.errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }
}

import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const b64 = (o) =>
  Buffer.from(typeof o === 'string' ? o : JSON.stringify(o))
    .toString('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

function mintAccessToken(user, secret) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub: user.id, email: user.email, role: user.role, iat: now, exp: now + 3600 });
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${head}.${body}.${sig}`;
}

function mintedJar(user, secret) {
  const csrf = randomBytes(16).toString('hex');
  const access = mintAccessToken(user, secret);
  const jar = new Map([['ielts_access', access], ['ielts_csrf', csrf]]);
  return {
    store(res) {
      const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
      for (const line of raw) {
        const [pair] = line.split(';');
        const i = pair.indexOf('=');
        if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header() {
      return {
        'Content-Type': 'application/json',
        Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        'x-csrf-token': jar.get('ielts_csrf'),
      };
    },
    get: (k) => jar.get(k),
  };
}

function cookieJar() {
  const jar = new Map();
  return {
    store(res) {
      const raw =
        typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
      for (const line of raw) {
        const [pair] = line.split(';');
        const i = pair.indexOf('=');
        if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header() {
      const h = { 'Content-Type': 'application/json' };
      if (jar.size) h.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      const csrf = jar.get('ielts_csrf');
      if (csrf) h['x-csrf-token'] = csrf;
      return h;
    },
    get: (k) => jar.get(k),
  };
}

async function timed(phase, fn) {
  const t0 = performance.now();
  try {
    const res = await fn();
    phase.record(performance.now() - t0, res.status, res.detail);
    return res;
  } catch (err) {
    phase.record(performance.now() - t0, 0, err.code ?? err.message);
    return { status: 0 };
  }
}

async function pool(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

const phases = {
  login: new Phase('login (argon2 verify)'),
  start: new Phase('POST /attempts/start'),
  autosave: new Phase('PUT /attempts/:id/answers'),
  submit: new Phase('POST /attempts/:id/submit'),
};

const sessions = [];

console.log(`target      : ${BASE}`);
console.log(`students    : ${STUDENTS}`);
console.log(`concurrency : ${CONCURRENCY}`);
console.log('');

const wallStart = performance.now();

// ---- phase 1: everyone logs in at once ------------------------------------
if (USERS_FILE && JWT_SECRET) {
  const users = JSON.parse(readFileSync(USERS_FILE, 'utf8')).slice(0, STUDENTS);
  for (const u of users) sessions.push(mintedJar(u, JWT_SECRET));
  console.log(`[1/4] login storm SKIPPED - minted ${sessions.length} sessions directly`);
  console.log('      (run without --users/--secret to measure real login)');
} else {
process.stdout.write('[1/4] login storm... ');
await pool([...Array(STUDENTS).keys()], CONCURRENCY, async (i) => {
  const jar = cookieJar();
  const csrf = await fetch(`${BASE}/api/auth/csrf`, { headers: jar.header() });
  jar.store(csrf);

  const res = await timed(phases.login, async () => {
    const r = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: jar.header(),
      body: JSON.stringify({ email: `load${i + 1}@drill.local`, password: PASSWORD }),
    });
    jar.store(r);
    let detail;
    if (!r.ok) detail = JSON.stringify((await r.json().catch(() => ({}))).message ?? '');
    return { status: r.status, detail };
  });
  if (res.status === 201) sessions.push(jar);
});
console.log(`${sessions.length}/${STUDENTS} logged in`);
}

// ---- phase 2: the actual launch -------------------------------------------
process.stdout.write('[2/4] start storm... ');
const attempts = [];
await pool(sessions, CONCURRENCY, async (jar) => {
  const res = await timed(phases.start, async () => {
    const r = await fetch(`${BASE}/api/attempts/start`, {
      method: 'POST',
      headers: jar.header(),
      body: JSON.stringify({ paperId: PAPER_ID, mockTestId: MOCK_ID }),
    });
    jar.store(r);
    const body = await r.json().catch(() => ({}));
    if (r.ok) attempts.push({ jar, id: body.id });
    return { status: r.status, detail: JSON.stringify(body.message ?? '') };
  });
  return res;
});
console.log(`${attempts.length} attempts started`);

// ---- phase 3: autosave storm ----------------------------------------------
process.stdout.write('[3/4] autosave storm... ');
await pool(attempts, CONCURRENCY, async ({ jar, id }) => {
  await timed(phases.autosave, async () => {
    const r = await fetch(`${BASE}/api/attempts/${id}/answers`, {
      method: 'PUT',
      headers: jar.header(),
      body: JSON.stringify({
        answers: [
          {
            questionId: QUESTION_ID,
            studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
          },
        ],
      }),
    });
    const body = await r.json().catch(() => ({}));
    return { status: r.status, detail: JSON.stringify(body.message ?? '') };
  });
});
console.log('done');

// ---- phase 4: submit storm -------------------------------------------------
process.stdout.write('[4/4] submit storm... ');
await pool(attempts, CONCURRENCY, async ({ jar, id }) => {
  await timed(phases.submit, async () => {
    const r = await fetch(`${BASE}/api/attempts/${id}/submit`, {
      method: 'POST',
      headers: jar.header(),
    });
    const body = await r.json().catch(() => ({}));
    return { status: r.status, detail: JSON.stringify(body.message ?? '') };
  });
});
console.log('done');

const wall = ((performance.now() - wallStart) / 1000).toFixed(1);

console.log('\n' + '='.repeat(78));
console.log(
  'phase'.padEnd(28) + 'n'.padStart(6) + 'ok'.padStart(6) + 'fail'.padStart(6) +
  'p50'.padStart(9) + 'p95'.padStart(9) + 'p99'.padStart(9) + 'max'.padStart(9),
);
console.log('-'.repeat(78));
for (const p of Object.values(phases)) {
  const r = p.report();
  if (!r.total) continue;
  console.log(
    r.name.padEnd(28) +
      String(r.total).padStart(6) +
      String(r.ok).padStart(6) +
      String(r.failed).padStart(6) +
      `${r.p50.toFixed(0)}ms`.padStart(9) +
      `${r.p95.toFixed(0)}ms`.padStart(9) +
      `${r.p99.toFixed(0)}ms`.padStart(9) +
      `${r.max.toFixed(0)}ms`.padStart(9),
  );
}
console.log('='.repeat(78));
console.log(`wall clock: ${wall}s`);

let anyErrors = false;
for (const p of Object.values(phases)) {
  const r = p.report();
  if (!r.errors.length) continue;
  anyErrors = true;
  console.log(`\n${r.name} errors:`);
  for (const [msg, n] of r.errors) console.log(`  ${String(n).padStart(5)} x  ${msg}`);
}
if (!anyErrors) console.log('\nno errors');
