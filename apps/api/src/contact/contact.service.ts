import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ContactDto } from './contact.dto';

const MAX_PER_HOUR = 5;
const HOUR_MS = 3_600_000;

/** One line, no control characters: safe to put in an email header. */
const oneLine = (value: string) => value.replace(/[\r\n\u0000-\u001f]+/g, ' ').trim();

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Stores the message, then emails it to CONTACT_TO. The stored copy is what counts: if the email
   * fails (or no inbox is set) the message is still there and `emailedAt` stays empty.
   */
  async submit(dto: ContactDto, ip: string): Promise<{ ok: true }> {
    // Filled in only by a bot: pretend it worked and keep nothing.
    if (dto.website && dto.website.trim() !== '') return { ok: true };

    const senderHash = createHash('sha256')
      .update(`${this.config.get<string>('JWT_ACCESS_SECRET') ?? 'contact'}|${ip}`)
      .digest('hex');

    const recent = await this.prisma.contactMessage.count({
      where: { senderHash, createdAt: { gt: new Date(Date.now() - HOUR_MS) } },
    });
    if (recent >= MAX_PER_HOUR) {
      throw new HttpException('Too many messages. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const row = await this.prisma.contactMessage.create({
      data: {
        name: dto.name.trim(),
        company: dto.company.trim(),
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        inquiryType: dto.inquiryType,
        message: dto.message.trim(),
        senderHash,
      },
    });

    const inbox = this.config.get<string>('CONTACT_TO')?.trim();
    if (!inbox) {
      this.logger.warn('CONTACT_TO is not set: contact message stored but not emailed.');
      return { ok: true };
    }

    try {
      const result = await this.mail.send({
        to: inbox,
        replyTo: row.email,
        subject: oneLine(`[Contact: ${row.inquiryType}] ${row.name} (${row.company})`).slice(0, 200),
        text:
          `New message from the website contact form\n\n` +
          `Name: ${row.name}\nInstitute: ${row.company}\nEmail: ${row.email}\nPhone: ${row.phone}\n` +
          `Type: ${row.inquiryType}\n\n${row.message}\n`,
      });
      if (result?.sent) {
        await this.prisma.contactMessage.update({ where: { id: row.id }, data: { emailedAt: new Date() } });
      }
    } catch (err) {
      this.logger.error('Contact email failed', err instanceof Error ? err.stack : undefined);
    }
    return { ok: true };
  }
}
