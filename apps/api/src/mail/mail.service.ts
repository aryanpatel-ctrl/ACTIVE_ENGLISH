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

    try {
      await this.transporter.sendMail({
        from: this.from,
        to: payload.to,
        ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
        subject: payload.subject,
        text: payload.text,
        html: payload.html ?? `<p>${payload.text.replace(/\n/g, '<br/>')}</p>`,
      });
      return { sent: true };
    } catch (err) {
      this.logger.error(
        `Failed to send mail to ${payload.to}`,
        err instanceof Error ? err.stack : undefined,
      );
      return { sent: false };
    }
  }
}
