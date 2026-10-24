import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { runsBackgroundWork } from '../common/process-role';
import { MockReleaseService } from './mock-release.service';

const DEFAULT_INTERVAL_MS = 60_000;
const HOUR_MS = 3_600_000;

type Reminder = { key: 'reminder24hSentAt' | 'reminder15mSentAt'; leadMs: number; label: string; minLeftMs: number };
const REMINDERS: Reminder[] = [
  // The 24-hour mail is skipped for a mock scheduled less than an hour after it was set up.
  { key: 'reminder24hSentAt', leadMs: 24 * HOUR_MS, label: 'tomorrow', minLeftMs: HOUR_MS },
  { key: 'reminder15mSentAt', leadMs: 15 * 60_000, label: 'in 15 minutes', minLeftMs: 0 },
];

/**
 * The clock-driven part of a mock's life, once a minute (docs: mock scheduling).
 *  - a scheduled mock whose start time has come becomes "live";
 *  - a mock whose closing time has passed becomes "completed" (the attempt sweep then closes any
 *    paper still being sat, and the release check below hands out the results);
 *  - reminder mails 24 hours and 15 minutes before the start, each sent once;
 *  - results whose marking has finished are released.
 * Runs on the worker (or the only) process; MOCK_LIFECYCLE=off disables it.
 */
@Injectable()
export class MockLifecycleService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MockLifecycleService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly release: MockReleaseService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.MOCK_LIFECYCLE === 'off' || !runsBackgroundWork()) return;
    const interval = Number(process.env.MOCK_LIFECYCLE_INTERVAL_MS) || DEFAULT_INTERVAL_MS;
    this.timer = setInterval(() => void this.tick(), interval);
    this.timer.unref();
    setTimeout(() => void this.tick(), 5_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One pass; a pass that is still running is never overlapped. */
  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const opened = await this.prisma.mockTest.updateMany({
        where: { status: 'scheduled', scheduledLaunchAt: { lte: now } },
        data: { status: 'live' },
      });
      const closed = await this.prisma.mockTest.updateMany({
        where: { status: { in: ['scheduled', 'live'] }, availableUntil: { lte: now } },
        data: { status: 'completed' },
      });
      if (opened.count || closed.count) {
        this.logger.log(`Mocks opened: ${opened.count}, closed: ${closed.count}.`);
      }
      for (const reminder of REMINDERS) await this.sendReminders(reminder, now);
      await this.release.sweep();
    } catch (err) {
      this.logger.error('Mock lifecycle pass failed', err instanceof Error ? err.stack : undefined);
    } finally {
      this.running = false;
    }
  }

  private async sendReminders(reminder: Reminder, now: Date) {
    const due = await this.prisma.mockTest.findMany({
      where: {
        status: { in: ['scheduled', 'live'] },
        [reminder.key]: null,
        scheduledLaunchAt: { gt: now, lte: new Date(now.getTime() + reminder.leadMs) },
      },
      select: { id: true, title: true, scheduledLaunchAt: true, availableUntil: true },
    });
    for (const mock of due) {
      // Claimed first: a second instance, or a restart, never mails the same reminder again.
      const claimed = await this.prisma.mockTest.updateMany({
        where: { id: mock.id, [reminder.key]: null },
        data: { [reminder.key]: now },
      });
      if (claimed.count === 0) continue;
      const msLeft = mock.scheduledLaunchAt!.getTime() - now.getTime();
      if (msLeft < reminder.minLeftMs) continue;

      const students = await this.prisma.mockTestAssignment.findMany({
        where: { mockTestId: mock.id, status: { not: 'completed' } },
        select: { id: true, student: { select: { id: true, email: true, fullName: true, status: true } } },
      });
      const when = this.formatTime(mock.scheduledLaunchAt!);
      const until = mock.availableUntil ? ` It closes at ${this.formatTime(mock.availableUntil)}.` : '';
      for (const row of students.filter((s) => s.student.status === 'active')) {
        const text = `Hello ${row.student.fullName},\n\nYour mock test "${mock.title}" starts ${reminder.label}, at ${when}.${until}\n\nOpen it from your dashboard when it starts: ${process.env.WEB_APP_URL ?? 'http://localhost:3000'}/student/mocks/${row.id}`;
        await this.prisma.notification
          .create({
            data: {
              userId: row.student.id,
              type: 'mock_reminder',
              title: `Mock starts ${reminder.label}`,
              message: `${mock.title} starts at ${when}.`,
              linkUrl: `/student/mocks/${row.id}`,
              metadata: { mockTestId: mock.id, reminder: reminder.key },
            },
          })
          .catch(() => undefined);
        void this.mail.send({ to: row.student.email, subject: `Reminder: ${mock.title} starts ${reminder.label}`, text });
      }
    }
  }

  private formatTime(date: Date) {
    const zone = process.env.MAIL_TIMEZONE || 'Asia/Kolkata';
    try {
      return `${date.toLocaleString('en-GB', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' })} (${zone})`;
    } catch {
      return date.toISOString();
    }
  }
}
