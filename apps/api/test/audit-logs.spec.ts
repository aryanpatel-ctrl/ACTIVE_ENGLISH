import { PrismaClient } from '@prisma/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminOverviewService } from '../src/admin/admin-overview.service';
import { AuditLogRetentionService } from '../src/admin/audit-log-retention.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 5.9. The audit-log filter was "contains, any case", which cannot use the
 * index; it is now a prefix match on the action name ("mock_test." lists every mock event). Old rows
 * can be removed on a retention schedule that is off until someone chooses a number.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const admin = new AdminOverviewService(prisma as never, {} as never);

const log = (action: string, daysOld = 0) =>
  prisma.auditLog.create({ data: { action, target: 'x', createdAt: new Date(Date.now() - daysOld * 86_400_000) } });

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(() => truncateAll(prisma as never));
afterEach(() => vi.unstubAllEnvs());

describe('audit-log filter', () => {
  beforeEach(async () => {
    for (const a of ['mock_test.create', 'mock_test.launch', 'attempt.submit', 'user.mock_test_import']) await log(a);
  });

  it('is a prefix match on the action', async () => {
    const out = await admin.listAuditLogs({ action: 'mock_test.' });
    expect(out.items.map((r) => r.action).sort()).toEqual(['mock_test.create', 'mock_test.launch']);
    expect((await admin.listAuditLogs({ action: 'att' })).items.map((r) => r.action)).toEqual(['attempt.submit']);
  });

  it('ignores capitals and spaces around what was typed', async () => {
    expect((await admin.listAuditLogs({ action: '  Mock_Test.CREATE ' })).items).toHaveLength(1);
  });

  it('lists everything with no filter, and treats % and _ as plain characters', async () => {
    expect((await admin.listAuditLogs({})).meta.total).toBe(4);
    expect((await admin.listAuditLogs({ action: '%' })).meta.total).toBe(0);
    expect((await admin.listAuditLogs({ action: 'mock_t_st' })).meta.total).toBe(0);
  });
});

describe('audit-log retention', () => {
  it('does nothing until AUDIT_LOG_RETENTION_DAYS is set', async () => {
    await log('old', 900);
    expect(await new AuditLogRetentionService(prisma as never).purge()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(1);
  });

  it('removes rows older than the configured number of days and keeps the rest', async () => {
    vi.stubEnv('AUDIT_LOG_RETENTION_DAYS', '365');
    await log('ancient', 900); await log('old', 400); await log('recent', 30); await log('today');
    expect(await new AuditLogRetentionService(prisma as never).purge()).toBe(2);
    expect((await prisma.auditLog.findMany()).map((r) => r.action).sort()).toEqual(['recent', 'today']);
  });

  it('ignores a retention value that is not a sensible number of days', async () => {
    await log('old', 900);
    for (const bad of ['abc', '-5', '0', '3']) {
      vi.stubEnv('AUDIT_LOG_RETENTION_DAYS', bad);
      expect(await new AuditLogRetentionService(prisma as never).purge()).toBe(0); // under 30 days is refused as a typo
    }
    expect(await prisma.auditLog.count()).toBe(1);
  });
});
