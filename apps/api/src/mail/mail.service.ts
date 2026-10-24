import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

type MailPayload = {
  to: string;
  /** Where a reply goes (the visitor, for contact-form mail). */
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT') ?? 587);
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    this.from =
      this.config.get<string>('SMTP_FROM') ??
      user ??
      'IeltsEdge <noreply@localhost>';

    if (!host) {
      this.transporter = null;
      this.logger.warn(
        'SMTP_HOST is not set — emails will be logged, not sent.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  isConfigured() {
    return Boolean(this.transporter);
  }

  async send(payload: MailPayload) {
    if (!this.transporter) {
      // The body usually holds a one-time link (password reset). Outside development
      // it must not reach logs that are shipped and retained.
      const body = (process.env.NODE_ENV ?? 'development') !== 'production' ? `\n${payload.text}` : '';
      this.logger.log(`[mail skipped] to=${payload.to} subject=${payload.subject}${body}`);
      return { sent: false };
    }

    const first = await this.deliver(payload);
    if (first) return { sent: true };
    this.scheduleRetries(payload);
    return { sent: false, retrying: true };
  }

  /** One attempt; false (and a log line) when the mail server refused or could not be reached. */
  private async deliver(payload: MailPayload): Promise<boolean> {
    if (!this.transporter) return false;
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: payload.to,
        ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
        subject: payload.subject,
        text: payload.text,
        html: payload.html ?? `<p>${payload.text.replace(/\n/g, '<br/>')}</p>`,
      });
      return true;
    } catch (err) {
      this.logger.error(
        `Failed to send mail to ${payload.to}`,
        err instanceof Error ? err.stack : undefined,
      );
      return false;
    }
  }

  /**
   * A mail server that is briefly down should not lose a password-reset or an exam announcement.
   * The caller is not kept waiting: two more attempts run in the background after RETRY_DELAYS_MS.
   * This is memory only, so a restart in between drops them; mail that must survive a restart needs
   * an outbox table (not built).
   */
  private scheduleRetries(payload: MailPayload) {
    const delays = this.retryDelays();
    const attempt = (index: number) => {
      if (index >= delays.length) {
        this.logger.error(`Giving up on mail to ${payload.to} after ${delays.length + 1} attempts.`);
        return;
      }
      const timer = setTimeout(() => {
        void this.deliver(payload).then((ok) => {
          if (ok) this.logger.log(`Mail to ${payload.to} delivered on retry ${index + 1}.`);
          else attempt(index + 1);
        });
      }, delays[index]);
      timer.unref();
    };
    attempt(0);
  }

  private retryDelays(): number[] {
    const raw = this.config.get<string>('MAIL_RETRY_DELAYS_MS');
    if (raw === undefined || raw === '') return [30_000, 300_000];
    return raw
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isFinite(v) && v >= 0);
  }
}
