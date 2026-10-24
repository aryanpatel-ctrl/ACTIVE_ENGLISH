import { afterEach, describe, expect, it, vi } from 'vitest';

const sendMail = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({ createTransport: () => ({ sendMail }), default: { createTransport: () => ({ sendMail }) } }));

import { MailService } from '../src/mail/mail.service';

/** docs/IMPROVEMENT_PLAN.md 4.8 leftover: a mail server that is briefly down does not lose the mail. */
const config = (extra: Record<string, string> = {}) =>
  ({ get: (key: string) => ({ SMTP_HOST: 'smtp.test', MAIL_RETRY_DELAYS_MS: '10,20', ...extra })[key] }) as never;
const mail = { to: 'a@b.test', subject: 'Hello', text: 'Body' };
const settle = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => sendMail.mockReset());

describe('MailService retries', () => {
  it('returns at once when the first attempt works', async () => {
    sendMail.mockResolvedValue({});
    const out = await new MailService(config()).send(mail);
    expect(out).toEqual({ sent: true });
    await settle(60);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('does not keep the caller waiting, then delivers on a later attempt', async () => {
    sendMail.mockRejectedValueOnce(new Error('down')).mockResolvedValue({});
    const out = await new MailService(config()).send(mail);
    expect(out).toEqual({ sent: false, retrying: true });
    expect(sendMail).toHaveBeenCalledTimes(1);
    await settle(80);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('gives up after the configured attempts', async () => {
    sendMail.mockRejectedValue(new Error('down'));
    await new MailService(config()).send(mail);
    await settle(150);
    expect(sendMail).toHaveBeenCalledTimes(3);
  });

  it('with no mail server configured it only logs, and retries nothing', async () => {
    const out = await new MailService({ get: () => undefined } as never).send(mail);
    expect(out).toEqual({ sent: false });
    expect(sendMail).not.toHaveBeenCalled();
  });
});
