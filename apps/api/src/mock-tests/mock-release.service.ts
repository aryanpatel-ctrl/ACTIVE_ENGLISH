import { Injectable, Logger } from '@nestjs/common';
import { AttemptStatus, Prisma } from '@prisma/client';
import { averageIeltsBands, writingBandFromTasks } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { mockAiBandsAllowed } from '../ai-eval/ai-provider-config';

export type ReleaseOutcome = 'released' | 'updated' | 'waiting' | 'unchanged';

const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? null : Number(value);

const band = (value: number | null) => (value == null ? 'not given' : value.toFixed(1));

/**
 * Decides when a student may see the result of a mock, and tells them.
 *
 * Until `results_released_at` is set a student sees no band, no score and no answers for the mock
 * (the student endpoints remove them). The result is released once every paper the student sat has
 * its band: Reading and Listening are marked as soon as they are submitted, Writing when faculty
 * have scored every task (or, on a mock set to AI marking, when the AI has evaluated every task).
 * A paper the student never sat does not hold the result back once the mock has ended; the overall
 * band is then left out, because it would not be an overall.
 *
 * `evaluate` is idempotent and safe to call after anything that might complete the marking.
 */
@Injectable()
export class MockReleaseService {
  private readonly logger = new Logger(MockReleaseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async evaluateForStudent(mockTestId: string, studentId: string): Promise<ReleaseOutcome> {
    const assignment = await this.prisma.mockTestAssignment.findUnique({
      where: { mockTestId_studentId: { mockTestId, studentId } },
      select: { id: true },
    });
    return assignment ? this.evaluate(assignment.id) : 'unchanged';
  }

  /** `force` releases whatever bands exist now, without waiting for marking (admin "release now"). */
  async evaluate(assignmentId: string, options: { force?: boolean } = {}): Promise<ReleaseOutcome> {
    const assignment = await this.prisma.mockTestAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        mockTest: {
          select: {
            id: true,
            title: true,
            status: true,
            availableUntil: true,
            writingMarking: true,
            readingPaperId: true,
            listeningPaperId: true,
            writingPaperId: true,
          },
        },
        student: { select: { id: true, email: true, fullName: true } },
      },
    });
    if (!assignment || assignment.mockTest.status === 'cancelled') return 'unchanged';
    const mock = assignment.mockTest;

    const attempts = await this.prisma.testAttempt.findMany({
      where: { mockTestId: mock.id, studentId: assignment.studentId },
      select: {
        id: true,
        paperId: true,
        status: true,
        bandScore: true,
        writingSubmissions: {
          select: {
            taskType: true,
            status: true,
            score: { select: { bandScore: true } },
            aiEvaluation: { select: { status: true, overallBand: true, provider: true } },
          },
        },
      },
    });

    const mockEnded =
      mock.status === 'completed' ||
      (mock.availableUntil != null && mock.availableUntil.getTime() <= Date.now());
    const sat = (paperId: string | null) =>
      paperId != null &&
      attempts.some(
        (a) =>
          a.paperId === paperId &&
          (a.status === AttemptStatus.submitted || a.status === AttemptStatus.auto_submitted),
      );
    const stillSitting = attempts.some((a) => a.status === AttemptStatus.in_progress);

    // Writing: the faculty band if every task is scored, else (AI marking only) the AI band if
    // every task has been evaluated.
    let writingBand = toNumber(assignment.writingBandScore);
    let writingSource = assignment.writingBandSource;
    const writingAttempt = attempts.find((a) => a.paperId === mock.writingPaperId);
    const tasks = writingAttempt?.writingSubmissions ?? [];
    if (tasks.length) {
      const facultyDone = tasks.every((t) => t.status === 'reviewed' && t.score?.bandScore != null);
      if (facultyDone) {
        writingBand = writingBandFromTasks(
          tasks.map((t) => ({ taskType: t.taskType, band: Number(t.score!.bandScore) })),
        );
        writingSource = 'faculty';
      } else if (mock.writingMarking === 'ai') {
        // A band from the mock provider (no AI key configured) says nothing about the essay.
        const aiDone = tasks.every(
          (t) =>
            t.aiEvaluation?.status === 'completed' &&
            Number(t.aiEvaluation.overallBand) > 0 &&
            (t.aiEvaluation.provider !== 'mock' || mockAiBandsAllowed()),
        );
        if (aiDone) {
          writingBand = writingBandFromTasks(
            tasks.map((t) => ({ taskType: t.taskType, band: Number(t.aiEvaluation!.overallBand) })),
          );
          writingSource = 'ai';
        }
      }
    }

    // Reading and Listening come from the sittings themselves when they exist, so a regrade after
    // release (a late sync of answers written offline) is seen here too. The assignment's own
    // copy is the fallback, and is what the release stores.
    const sittingBand = (paperId: string | null, stored: number | null) => {
      const attempt = attempts.find(
        (a) =>
          a.paperId === paperId &&
          (a.status === AttemptStatus.submitted || a.status === AttemptStatus.auto_submitted),
      );
      return toNumber(attempt?.bandScore) ?? stored;
    };
    const reading = sittingBand(mock.readingPaperId, toNumber(assignment.readingBandScore));
    const listening = sittingBand(mock.listeningPaperId, toNumber(assignment.listeningBandScore));
    const parts = [
      { configured: mock.readingPaperId, sat: sat(mock.readingPaperId), band: reading },
      { configured: mock.listeningPaperId, sat: sat(mock.listeningPaperId), band: listening },
      { configured: mock.writingPaperId, sat: sat(mock.writingPaperId), band: writingBand },
    ].filter((p) => p.configured);

    const anyBand = parts.some((p) => p.band != null);
    const resolved = parts.every((p) => (p.sat ? p.band != null : mockEnded));
    const canRelease = options.force
      ? anyBand
      : anyBand && resolved && !stillSitting;
    const overall = parts.every((p) => p.band != null)
      ? averageIeltsBands(parts.map((p) => p.band))
      : null;

    if (assignment.resultsReleasedAt) {
      // Already released. Later changes: faculty scoring Writing that the AI had scored, or a late
      // sync regrading Reading or Listening. Any band that differs is stored and announced once.
      const stored = {
        reading: toNumber(assignment.readingBandScore),
        listening: toNumber(assignment.listeningBandScore),
        writing: toNumber(assignment.writingBandScore),
        overall: toNumber(assignment.overallBandScore),
      };
      const next = {
        reading: reading ?? stored.reading,
        listening: listening ?? stored.listening,
        writing: writingBand ?? stored.writing,
        overall: overall ?? stored.overall,
      };
      const sourceNow = writingBand != null ? writingSource : assignment.writingBandSource;
      const same =
        next.reading === stored.reading &&
        next.listening === stored.listening &&
        next.writing === stored.writing &&
        next.overall === stored.overall &&
        sourceNow === assignment.writingBandSource;
      if (same) return 'unchanged';
      // Compare-and-set on what was read: two checks racing here change the row, and mail, once.
      const changed = await this.prisma.mockTestAssignment.updateMany({
        where: {
          id: assignment.id,
          resultsReleasedAt: { not: null },
          readingBandScore: assignment.readingBandScore,
          listeningBandScore: assignment.listeningBandScore,
          writingBandScore: assignment.writingBandScore,
          overallBandScore: assignment.overallBandScore,
          writingBandSource: assignment.writingBandSource,
        },
        data: {
          readingBandScore: next.reading,
          listeningBandScore: next.listening,
          writingBandScore: next.writing,
          overallBandScore: next.overall,
          writingBandSource: sourceNow,
        },
      });
      if (changed.count === 0) return 'unchanged';
      await this.announce(assignment, { ...next, source: sourceNow }, true);
      return 'updated';
    }

    if (!canRelease) return 'waiting';

    // Claimed with a conditional update, so two callers racing here release (and mail) once.
    const claimed = await this.prisma.mockTestAssignment.updateMany({
      where: { id: assignment.id, resultsReleasedAt: null },
      data: {
        resultsReleasedAt: new Date(),
        writingBandScore: writingBand,
        writingBandSource: writingSource,
        overallBandScore: overall,
        status: 'completed',
        submittedAt: assignment.submittedAt ?? new Date(),
      },
    });
    if (claimed.count === 0) return 'unchanged';

    await this.prisma.auditLog
      .create({
        data: {
          actorId: assignment.studentId,
          action: options.force ? 'mock_test.release_forced' : 'mock_test.release',
          target: assignment.id,
          metadata: { mockTestId: mock.id, writingSource, partial: overall == null },
        },
      })
      .catch(() => undefined);
    await this.announce(assignment, { reading, listening, writing: writingBand, overall, source: writingSource }, false);
    return 'released';
  }

  /** Sends the one notice (and the mail) a student gets when their mock result is out. */
  async announce(
    assignment: {
      id: string;
      studentId: string;
      mockTest: { title: string; readingPaperId: string | null; listeningPaperId: string | null; writingPaperId: string | null };
      student: { email: string; fullName: string };
    },
    bands: { reading: number | null; listening: number | null; writing: number | null; overall: number | null; source: string | null },
    updated: boolean,
  ) {
    const mock = assignment.mockTest;
    const link = `${process.env.WEB_APP_URL ?? 'http://localhost:3000'}/student/mocks/${assignment.id}`;
    const lines: string[] = [];
    if (mock.readingPaperId) lines.push(`Reading: ${band(bands.reading)}`);
    if (mock.listeningPaperId) lines.push(`Listening: ${band(bands.listening)}`);
    if (mock.writingPaperId) {
      const note = bands.writing != null && bands.source === 'ai' ? ' (AI-assessed)' : '';
      lines.push(`Writing: ${band(bands.writing)}${note}`);
    }
    lines.push(bands.overall != null ? `Overall: ${bands.overall.toFixed(1)}` : 'Overall: not given (a paper was not sat)');
    const heading = updated ? `Your result for "${mock.title}" has been updated` : `Your result for "${mock.title}" is ready`;
    const footer =
      bands.source === 'ai'
        ? '\n\nThe Writing band was assessed by AI and may be reviewed by your faculty; if it changes you will be told.'
        : '';
    const text = `Hello ${assignment.student.fullName},\n\n${heading}.\n\n${lines.join('\n')}${footer}\n\nSee it here: ${link}`;

    await this.prisma.notification
      .create({
        data: {
          userId: assignment.studentId,
          type: 'mock_result_released',
          title: updated ? 'Mock result updated' : 'Mock result ready',
          message: `${mock.title}: ${lines.join(' · ')}`,
          linkUrl: `/student/mocks/${assignment.id}`,
          metadata: { assignmentId: assignment.id, updated },
        },
      })
      .catch((err) => this.logger.warn(`Could not store the result notice: ${err instanceof Error ? err.message : err}`));
    void this.mail.send({ to: assignment.student.email, subject: `${heading}`, text });
  }

  /** Mails the released result again (a student lost it). Nothing changes in the database. */
  async resend(assignmentId: string): Promise<boolean> {
    const assignment = await this.prisma.mockTestAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        mockTest: { select: { title: true, readingPaperId: true, listeningPaperId: true, writingPaperId: true } },
        student: { select: { email: true, fullName: true } },
      },
    });
    if (!assignment?.resultsReleasedAt) return false;
    await this.announce(
      assignment,
      {
        reading: toNumber(assignment.readingBandScore),
        listening: toNumber(assignment.listeningBandScore),
        writing: toNumber(assignment.writingBandScore),
        overall: toNumber(assignment.overallBandScore),
        source: assignment.writingBandSource,
      },
      false,
    );
    return true;
  }

  /** The assignments that might be ready: the mock has ended, or Writing is marked by AI. */
  async sweep(limit = 200): Promise<number> {
    const rows = await this.prisma.mockTestAssignment.findMany({
      where: {
        resultsReleasedAt: null,
        status: { not: 'not_started' },
        mockTest: {
          status: { in: ['live', 'scheduled', 'completed'] },
          OR: [
            { status: 'completed' },
            { writingMarking: 'ai' },
            { availableUntil: { lte: new Date() } },
          ],
        },
      },
      select: { id: true },
      take: limit,
      orderBy: { updatedAt: 'asc' },
    });
    // Results released in the last week whose Writing band came from the AI (or is still missing):
    // faculty may have scored since, and a failed check at that moment must not lose their band.
    const recent = await this.prisma.mockTestAssignment.findMany({
      where: {
        resultsReleasedAt: { gt: new Date(Date.now() - 7 * 24 * 3_600_000) },
        OR: [{ writingBandSource: 'ai' }, { writingBandScore: null }],
      },
      select: { id: true },
      take: limit,
    });
    for (const row of recent) {
      try {
        await this.evaluate(row.id);
      } catch (err) {
        this.logger.error(`Update check failed for ${row.id}`, err instanceof Error ? err.stack : undefined);
      }
    }

    let released = 0;
    for (const row of rows) {
      try {
        if ((await this.evaluate(row.id)) === 'released') released += 1;
      } catch (err) {
        this.logger.error(`Release check failed for ${row.id}`, err instanceof Error ? err.stack : undefined);
      }
    }
    return released;
  }
}
