import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedMock, seedReadingPaper, truncateAll } from '../fixtures';
import { resolveTestDatabaseUrl } from '../test-db';
import { ApiClient } from './http-client';
import { startApi, type RunningApi } from './server';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const STUDENT_PASSWORD = 'Student123!';
let api: RunningApi;
let seeded: Awaited<ReturnType<typeof seedReadingPaper>>;
let mockTestId: string;
let studentEmail: string;

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll(prisma as never);

  seeded = await seedReadingPaper(prisma);
  ({ mockTestId } = await seedMock(prisma, {
    readingPaperId: seeded.readingPaperId,
    studentId: seeded.studentId,
  }));

  // The fixture user has a placeholder hash; give it a password we can log in with.
  studentEmail = `journey-${randomUUID()}@test.local`;
  await prisma.user.update({
    where: { id: seeded.studentId },
    data: {
      email: studentEmail,
      passwordHash: await argon2.hash(STUDENT_PASSWORD),
    },
  });

  api = await startApi(url, 4200 + Math.floor(Math.random() * 300));
}, 120_000);

afterAll(async () => {
  await api?.stop();
  await prisma.$disconnect();
});

describe('student journey: log in, sit a mock, results released', () => {
  const client = () => new ApiClient(api.baseUrl);

  it('completes the whole path end to end', async () => {
    const http = client();

    // 1 — anonymous access is refused
    const anon = await http.get('/api/student/assignments');
    expect(anon.status).toBe(401);

    // 2 — CSRF token, then log in
    const csrf = await http.get('/api/auth/csrf');
    expect(csrf.status).toBe(200);
    expect(http.cookie('ielts_csrf')).toBeTruthy();

    const login = await http.post('/api/auth/login', {
      email: studentEmail,
      password: STUDENT_PASSWORD,
    });
    expect(login.status).toBe(201);
    expect(http.cookie('ielts_access')).toBeTruthy();
    expect(http.cookie('ielts_refresh')).toBeTruthy();

    // 3 — the session is real
    const me = await http.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: studentEmail, role: 'student' });

    // 4 — the assigned mock is visible
    const assignments = await http.get('/api/student/assignments');
    expect(assignments.status).toBe(200);
    const list = (assignments.body as Array<{ mockTest?: { id?: string }; id?: string }>) ?? [];
    expect(JSON.stringify(list)).toContain(mockTestId);

    // 5 — start the reading paper within that mock
    const start = await http.post('/api/attempts/start', {
      paperId: seeded.readingPaperId,
      mockTestId,
    });
    expect(start.status).toBe(201);
    const attempt = start.body as { id: string; status: string; remainingSeconds?: number };
    expect(attempt.status).toBe('in_progress');
    expect(attempt.id).toBeTruthy();

    // 6 — the timer is server-side
    const remaining = await http.get(`/api/attempts/${attempt.id}/remaining`);
    expect(remaining.status).toBe(200);
    expect((remaining.body as { remainingSeconds: number }).remainingSeconds).toBeGreaterThan(3500);

    // 7 — answer: two right, one wrong
    const save = await http.put(`/api/attempts/${attempt.id}/answers`, {
      answers: [
        {
          questionId: seeded.questionIds[0],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
        },
        {
          questionId: seeded.questionIds[1],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'NOT_GIVEN' },
        },
        {
          questionId: seeded.questionIds[2],
          studentAnswer: { primitive: 'text_blank', blanks: { b1: 'granite' } },
        },
      ],
    });
    expect(save.status).toBe(200);

    // 8 — submit
    const submit = await http.post(`/api/attempts/${attempt.id}/submit`);
    expect(submit.status).toBe(201);

    // 9 — a paper sat on a mock shows the student no score; the marks are stored and right
    const result = await http.get(`/api/attempts/${attempt.id}`);
    expect(result.status).toBe(200);
    const shown = result.body as {
      status: string;
      resultsHidden: boolean;
      rawScore: unknown;
      bandScore: unknown;
    };
    expect(shown.status).toBe('submitted');
    expect(shown.resultsHidden).toBe(true);
    expect([shown.rawScore, shown.bandScore]).toEqual([null, null]);
    const stored = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(Number(stored.rawScore)).toBe(2);
    expect(Number(stored.maxScore)).toBe(3);
    expect(stored.bandScore).not.toBeNull();

    // 10 — this mock has only a Reading paper, so its result was released as soon as it was
    // marked, and it now surfaces on the student's own overview
    const overview = await http.get('/api/student/overview');
    expect(overview.status).toBe(200);
    expect(JSON.stringify(overview.body)).toContain(attempt.id);
  }, 60_000);

  it('refuses a write without the CSRF header', async () => {
    const http = client();
    await http.get('/api/auth/csrf');
    const login = await http.post('/api/auth/login', {
      email: studentEmail,
      password: STUDENT_PASSWORD,
    });
    expect(login.status).toBe(201);

    // Same cookies, but no x-csrf-token header — what a cross-site form would do.
    const res = await fetch(`${api.baseUrl}/api/attempts/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `ielts_access=${http.cookie('ielts_access')}; ielts_csrf=${http.cookie('ielts_csrf')}`,
      },
      body: JSON.stringify({ paperId: seeded.readingPaperId }),
    });
    expect(res.status).toBe(403);
  }, 30_000);

  it('does not let one student read another student’s attempt', async () => {
    const other = await prisma.user.create({
      data: {
        email: `intruder-${randomUUID()}@test.local`,
        passwordHash: await argon2.hash(STUDENT_PASSWORD),
        fullName: 'Other Student',
        role: 'student',
        status: 'active',
      },
    });

    const victim = client();
    await victim.get('/api/auth/csrf');
    await victim.post('/api/auth/login', {
      email: studentEmail,
      password: STUDENT_PASSWORD,
    });
    const started = await victim.post('/api/attempts/start', {
      paperId: seeded.readingPaperId,
    });
    expect(started.status).toBe(201);
    const attemptId = (started.body as { id: string }).id;

    const intruder = client();
    await intruder.get('/api/auth/csrf');
    await intruder.post('/api/auth/login', {
      email: other.email,
      password: STUDENT_PASSWORD,
    });

    const stolen = await intruder.get(`/api/attempts/${attemptId}`);
    expect([403, 404]).toContain(stolen.status);
  }, 30_000);
});
