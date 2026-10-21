import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { truncateAll } from '../fixtures';
import { resolveTestDatabaseUrl } from '../test-db';
import { ApiClient } from './http-client';
import { startApi, type RunningApi } from './server';

/**
 * Real-HTTP role matrix (docs/IMPROVEMENT_PLAN.md item 0.3). rbac-matrix.spec.ts
 * proves every route is *declared* with a guard and role; this proves the
 * running server actually enforces it: anonymous -> 401, wrong role -> 403,
 * right role -> reaches the handler (anything but 401/403, and no 5xx).
 *
 * Guards run before validation pipes, so an empty-body POST that reaches the
 * handler answers 400/404 while a wrong role still answers 403 — no data is
 * written by any request here.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });
const PASSWORD = 'Matrix123!';
const ROLES = ['admin', 'faculty', 'student'] as const;
type Role = (typeof ROLES)[number];

let api: RunningApi;
const clients = {} as Record<Role, ApiClient>;
const anon = () => new ApiClient(api.baseUrl);
const ID = randomUUID();

type Probe = { method: 'GET' | 'POST'; path: string; role: Role };
const PROBES: Probe[] = [
  { method: 'GET', path: '/api/admin/overview', role: 'admin' },
  { method: 'GET', path: '/api/admin/audit-logs', role: 'admin' },
  { method: 'GET', path: '/api/users?role=student', role: 'admin' },
  { method: 'GET', path: '/api/papers', role: 'admin' },
  { method: 'GET', path: '/api/mock-tests', role: 'admin' },
  { method: 'GET', path: '/api/cms/passages', role: 'admin' },
  { method: 'GET', path: '/api/cms/writing-tasks', role: 'admin' },
  { method: 'GET', path: '/api/cms/listening-parts', role: 'admin' },
  { method: 'GET', path: `/api/admin/attempts/${ID}`, role: 'admin' },
  { method: 'GET', path: '/api/faculty/overview', role: 'faculty' },
  { method: 'GET', path: '/api/faculty/submissions', role: 'faculty' },
  { method: 'GET', path: '/api/faculty/results', role: 'faculty' },
  { method: 'GET', path: '/api/student/overview', role: 'student' },
  { method: 'GET', path: '/api/student/progress', role: 'student' },
  { method: 'GET', path: '/api/student/assignments', role: 'student' },
  { method: 'GET', path: '/api/student/notifications', role: 'student' },
  { method: 'GET', path: `/api/attempts/${ID}/remaining`, role: 'student' },
  { method: 'POST', path: '/api/attempts/start', role: 'student' },
];

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll(prisma as never);
  const hash = await argon2.hash(PASSWORD);
  for (const role of ROLES) {
    await prisma.user.create({
      data: {
        email: `matrix-${role}@test.local`,
        passwordHash: hash,
        fullName: `Matrix ${role}`,
        role,
        status: 'active',
      },
    });
  }
  api = await startApi(url, 4500 + Math.floor(Math.random() * 300));

  for (const role of ROLES) {
    const http = new ApiClient(api.baseUrl);
    await http.get('/api/auth/csrf');
    const login = await http.post('/api/auth/login', {
      email: `matrix-${role}@test.local`,
      password: PASSWORD,
    });
    expect(login.status, `login as ${role}`).toBe(201);
    clients[role] = http;
  }
}, 120_000);

afterAll(async () => {
  await api?.stop();
  await prisma.$disconnect();
});

const call = (http: ApiClient, p: Probe) =>
  p.method === 'GET' ? http.get(p.path) : http.post(p.path, {});

describe('role enforcement over real HTTP', () => {
  it('logged in as all three roles', () => {
    expect(Object.keys(clients).sort()).toEqual(['admin', 'faculty', 'student']);
  });

  it.each(PROBES)('anonymous gets 401 on $method $path', async (p) => {
    const http = anon();
    await http.get('/api/auth/csrf'); // POSTs need a CSRF token to even reach the auth guard
    const res = await call(http, p);
    expect(res.status).toBe(401);
  });

  it.each(PROBES)('$role-only $method $path: right role reaches the handler', async (p) => {
    const res = await call(clients[p.role], p);
    expect([401, 403]).not.toContain(res.status);
    expect(res.status).toBeLessThan(500);
  });

  it.each(
    PROBES.flatMap((p) =>
      ROLES.filter((r) => r !== p.role).map((wrong) => ({ ...p, wrong })),
    ),
  )('$wrong is refused (403) on $method $path', async (p) => {
    const res = await call(clients[p.wrong], p);
    expect(res.status).toBe(403);
  });

  it('any signed-in role can read its own profile', async () => {
    for (const role of ROLES) {
      const res = await clients[role].get('/api/auth/me');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ role });
    }
  });

  it('health is public', async () => {
    const res = await anon().get('/api/health');
    expect(res.status).toBe(200);
  });

  it('a mutating request without the CSRF header is refused even when signed in', async () => {
    const http = clients.student;
    const jar = http.cookie('ielts_csrf');
    expect(jar).toBeTruthy();
    const res = await fetch(`${api.baseUrl}/api/attempts/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `ielts_access=${http.cookie('ielts_access')}; ielts_csrf=${jar}`,
      },
      body: '{}',
    });
    expect(res.status).toBe(403);
  });
});

describe('ai-eval routes over real HTTP', () => {
  const route = `/api/ai-eval/submissions/${randomUUID()}`;

  it('anonymous gets 401', async () => {
    expect((await anon().get(route)).status).toBe(401);
  });

  it('a student is refused (403)', async () => {
    const res = await clients.student.get(route);
    expect(res.status).toBe(403);
  });

  it('a student cannot trigger an evaluation either', async () => {
    const res = await clients.student.post(`${route}/evaluate`, {});
    expect(res.status).toBe(403);
  });

  it.each(['faculty', 'admin'] as const)('%s reaches the handler', async (role) => {
    const res = await clients[role].get(route);
    expect([401, 403]).not.toContain(res.status);
  });
});
