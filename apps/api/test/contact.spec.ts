import 'reflect-metadata';
import { BadRequestException, HttpException, ValidationPipe } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactService } from '../src/contact/contact.service';
import { ContactDto } from '../src/contact/contact.dto';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 4.18. The contact form said "submitted" and threw the message away.
 * Now every message is stored, then emailed to CONTACT_TO. A mail failure never loses the message.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const sent: Array<Record<string, any>> = [];
let mailResult: { sent: boolean } = { sent: true };
const mail = { send: vi.fn(async (m: Record<string, any>) => { sent.push(m); return mailResult; }) } as never;
const config = (vals: Record<string, string>) => ({ get: (k: string) => vals[k] }) as never;
const make = (vals: Record<string, string> = { CONTACT_TO: 'inbox@ieltsedge.test' }) => new ContactService(prisma as never, mail, config(vals));

const form = (over: Record<string, unknown> = {}): ContactDto =>
  Object.assign(new ContactDto(), {
    name: 'Asha Patel', company: 'Apex Academy', email: 'asha@example.com', phone: '+91 98765 43210',
    inquiryType: 'Classes', message: 'We have 120 students and want weekly mocks.', ...over,
  });

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await prisma.contactMessage.deleteMany();
  sent.length = 0;
  mailResult = { sent: true };
});

describe('ContactService.submit', () => {
  it('stores the message and emails it to the inbox, replying to the sender', async () => {
    const out = await make().submit(form(), '203.0.113.7');
    expect(out).toEqual({ ok: true });
    const rows = await prisma.contactMessage.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Asha Patel', email: 'asha@example.com', inquiryType: 'Classes' });
    expect(rows[0].emailedAt).not.toBeNull();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('inbox@ieltsedge.test');
    expect(sent[0].replyTo).toBe('asha@example.com');
    expect(sent[0].text).toContain('We have 120 students');
    expect(sent[0].text).toContain('Apex Academy');
  });

  it('cannot be used to inject mail headers through the name', async () => {
    await make().submit(form({ name: 'Eve\r\nBcc: victim@example.com' }), '203.0.113.8');
    // Header injection needs a line break; the subject is one line, so the text is just text.
    expect(sent[0].subject).not.toMatch(/[\r\n]/);
    expect(Object.keys(sent[0])).not.toContain('bcc');
  });

  it('keeps the message when no inbox is configured (nothing is emailed)', async () => {
    await expect(make({}).submit(form(), '203.0.113.9')).resolves.toEqual({ ok: true });
    expect(await prisma.contactMessage.count()).toBe(1);
    expect(sent).toHaveLength(0);
  });

  it('keeps the message when the email fails, and records that it was not emailed', async () => {
    mailResult = { sent: false };
    await expect(make().submit(form(), '203.0.113.10')).resolves.toEqual({ ok: true });
    const row = await prisma.contactMessage.findFirstOrThrow();
    expect(row.emailedAt).toBeNull();
  });

  it('silently drops a submission that fills the hidden trap field', async () => {
    await expect(make().submit(form({ website: 'http://spam.example' }), '203.0.113.11')).resolves.toEqual({ ok: true });
    expect(await prisma.contactMessage.count()).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('allows five messages an hour from one address, then answers 429', async () => {
    const svc = make();
    for (let i = 0; i < 5; i += 1) await svc.submit(form({ email: `p${i}@example.com` }), '198.51.100.20');
    await expect(svc.submit(form(), '198.51.100.20')).rejects.toMatchObject({ status: 429 });
    await expect(svc.submit(form(), '198.51.100.21')).resolves.toEqual({ ok: true }); // another visitor is unaffected
  });
});

describe('ContactDto', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const run = (value: unknown) => pipe.transform(value, { type: 'body', metatype: ContactDto, data: '' });
  const good = { name: 'Asha', company: 'Apex', email: 'a@b.com', phone: '+91 98765 43210', inquiryType: 'Student', message: 'Hello there' };

  it('accepts a normal message and the empty trap field', async () => {
    await expect(run(good)).resolves.toBeTruthy();
    await expect(run({ ...good, website: '' })).resolves.toBeTruthy();
  });
  it.each([
    ['no name', { name: '' }], ['bad email', { email: 'nope' }], ['unknown inquiry type', { inquiryType: 'Hacking' }],
    ['huge message', { message: 'x'.repeat(5001) }], ['huge name', { name: 'x'.repeat(101) }], ['phone with letters', { phone: 'call me' }],
    ['unknown field', { admin: true }],
  ])('refuses %s', async (_l, over) => {
    await expect(run({ ...good, ...over })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('errors', () => {
  it('the limit error is a proper HTTP exception', async () => {
    const svc = make();
    for (let i = 0; i < 5; i += 1) await svc.submit(form({ email: `q${i}@example.com` }), '198.51.100.30');
    await expect(svc.submit(form(), '198.51.100.30')).rejects.toBeInstanceOf(HttpException);
  });
});
