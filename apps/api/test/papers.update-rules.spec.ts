import { PrismaClient } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PapersService } from '../src/papers/papers.service';
import { seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 4.5. PATCH /papers/:id could change a paper's skill after it had
 * questions, and could pull a paper back to draft after students had sat it.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const service = new PapersService(prisma as never);

let adminId: string;
let studentId: string;
let paperId: string;
beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  adminId = randomUUID();
  await prisma.user.create({ data: { id: adminId, email: `a-${adminId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' } });
  const seeded = await seedReadingPaper(prisma);
  studentId = seeded.studentId;
  paperId = seeded.readingPaperId; // published, reading, 3 questions
});

const attempt = () =>
  prisma.testAttempt.create({ data: { studentId, paperId, durationSeconds: 3600, serverDeadline: new Date(Date.now() + 3_600_000), status: 'submitted' } });

describe('changing the skill', () => {
  it('is refused once the paper has questions', async () => {
    await expect(service.update(paperId, { skill: 'listening' } as never, adminId)).rejects.toBeInstanceOf(BadRequestException);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: paperId } })).skill).toBe('reading');
  });

  it('is allowed on a paper with no content at all', async () => {
    const empty = await prisma.paper.create({ data: { skill: 'reading', title: 'Empty draft', status: 'draft' } });
    await expect(service.update(empty.id, { skill: 'listening' } as never, adminId)).resolves.toMatchObject({ skill: 'listening' });
  });

  it('naming the current skill again is not a change', async () => {
    await expect(service.update(paperId, { skill: 'reading', title: 'Renamed paper' } as never, adminId)).resolves.toMatchObject({ title: 'Renamed paper' });
  });
});

describe('moving a paper back to draft', () => {
  it('is refused once students have attempted it', async () => {
    await attempt();
    await expect(service.update(paperId, { status: 'draft' } as never, adminId)).rejects.toBeInstanceOf(BadRequestException);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: paperId } })).status).toBe('published');
  });

  it('archiving a paper that has attempts is still allowed (it just stops being offered)', async () => {
    await attempt();
    await expect(service.update(paperId, { status: 'archived' } as never, adminId)).resolves.toMatchObject({ status: 'archived' });
  });

  it('is allowed when nobody has attempted it', async () => {
    await expect(service.update(paperId, { status: 'draft' } as never, adminId)).resolves.toMatchObject({ status: 'draft' });
  });
});
