import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReadingPaper, truncateAll } from '../fixtures';
import { resolveTestDatabaseUrl } from '../test-db';
import { ApiClient } from './http-client';
import { startApi, type RunningApi } from './server';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.6. The audit feared that heartbeat, autosave,
 * polling and submit share one 120/min bucket, so a chatty client could be
 * refused on its final submit. The throttler keys every counter by controller,
 * handler AND student, so each exam endpoint has its own bucket. This proves it
 * over real HTTP: exhaust one endpoint, and the others (submit included) still work.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });
const PASSWORD = 'Throttle123!';

let api: RunningApi;
let http: ApiClient;
let seeded: Awaited<ReturnType<typeof seedReadingPaper>>;
let attemptId: string;

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll(prisma as never);
  seeded = await seedReadingPaper(prisma);
  await prisma.user.update({
    where: { id: seeded.studentId },
    data: { email: 'throttle-student@test.local', passwordHash: await argon2.hash(PASSWORD) },
  });
  api = await startApi(url, 5100 + Math.floor(Math.random() * 300));

  http = new ApiClient(api.baseUrl);
  await http.get('/api/auth/csrf');
  expect((await http.post('/api/auth/login', { email: 'throttle-student@test.local', password: PASSWORD })).status).toBe(201);
  const started = await http.post('/api/attempts/start', { paperId: seeded.readingPaperId });
  expect(started.status).toBe(201);
  attemptId = (started.body as { id: string }).id;
}, 120_000);

afterAll(async () => {
  await api?.stop();
  await prisma.$disconnect();
});

describe('exam endpoints have separate rate-limit buckets', () => {
  it('refuses an endpoint that is hammered past its own limit', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 130; i += 1) {
      statuses.push((await http.get(`/api/attempts/${attemptId}/remaining`)).status);
    }
    expect(statuses.slice(0, 100).every((s) => s === 200)).toBe(true);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
  }, 60_000);

  it('still serves the other exam endpoints, including saving and the final submit', async () => {
    // /remaining is now exhausted for this student; nothing else should be affected.
    expect((await http.get(`/api/attempts/${attemptId}/remaining`)).status).toBe(429);

    expect((await http.post(`/api/attempts/${attemptId}/heartbeat`)).status).toBe(201);
    const save = await http.put(`/api/attempts/${attemptId}/answers`, {
      answers: [
        {
          questionId: seeded.questionIds[0],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
        },
      ],
    });
    expect(save.status).toBe(200);

    const submit = await http.post(`/api/attempts/${attemptId}/submit`);
    expect(submit.status).toBe(201);
    expect((submit.body as { status: string }).status).toBe('submitted');
  }, 30_000);
});
