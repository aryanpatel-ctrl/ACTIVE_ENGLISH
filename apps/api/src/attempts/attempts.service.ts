import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  forwardRef,
} from '@nestjs/common';
import {
  AttemptStatus,
  PaperSkill,
  Prisma,
} from '@prisma/client';
import {
  bandFromSkill,
  gradeQuestion,
  averageIeltsBands,
  safeParseQuestionPayload,
  studentAnswerSchema,
  scrubCmsBlocksForStudent,
  type QuestionPayload,
} from '@ielts/shared';
import { TtlCache } from '../common/ttl-cache';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { MockReleaseService } from '../mock-tests/mock-release.service';
import { FacultyService } from '../faculty/faculty.service';
import { AttemptJobsService } from './attempt-jobs.service';
import { AutosaveAnswersDto } from './dto/autosave-answers.dto';
import { AutosaveEssayDto } from './dto/autosave-essay.dto';
import { LateSyncDto } from './dto/late-sync.dto';
import { LogIntegrityEventDto } from './dto/log-integrity-event.dto';
import { StartAttemptDto } from './dto/start-attempt.dto';

const READING_DURATION_SECONDS = 60 * 60;
const LISTENING_DURATION_SECONDS = 30 * 60;
const WRITING_DURATION_SECONDS = 60 * 60;
const WRITING_TASK1_DURATION_SECONDS = 20 * 60;
const WRITING_TASK2_DURATION_SECONDS = 40 * 60;

// A student's heartbeat is sent every 20s; a single missed WiFi blip of
// 90s (one dropped ping) used to be enough to auto-abandon an in-progress
// attempt the moment connectivity returned. Widened so a normal reconnect
// (laptop sleep, network handoff) doesn't end the sitting mid-exam.
const HEARTBEAT_STALE_MS = 3 * 60_000;
const START_GRACE_MS = 15_000;

type PaperRow = NonNullable<Awaited<ReturnType<PrismaService['paper']['findUnique']>>>;
type PaperPage = {
  paper: PaperRow & {
    writingPrompts: any[];
    sections: any[];
    paperQuestions: any[];
  };
  views: { live?: unknown; reviewed?: unknown };
};

// The attempt must have been silent this long before its deadline for a late sync to be accepted.
const OFFLINE_EVIDENCE_MS = 45_000;
const INTEGRITY_DEDUPE_MS = 1_000;
const INTEGRITY_MAX_EVENTS = 1_000;
const INTEGRITY_METADATA_MAX_CHARS = 500;

/** Small details are kept as sent; anything larger is replaced by a marker. */
function boundedMetadata(metadata: Record<string, unknown> | undefined) {
  const value = metadata ?? {};
  try {
    return JSON.stringify(value).length <= INTEGRITY_METADATA_MAX_CHARS ? value : { truncated: true };
  } catch {
    return { truncated: true };
  }
}

type WritingEssays = { task1: string; task2: string };
type WritingWordCounts = { task1: number; task2: number };

function isWritingSkill(skill: PaperSkill) {
  return (
    skill === PaperSkill.writing ||
    skill === PaperSkill.writing_task1 ||
    skill === PaperSkill.writing_task2
  );
}

function isCombinedWriting(skill: PaperSkill) {
  return skill === PaperSkill.writing;
}

function durationForSkill(skill: PaperSkill) {
  if (skill === PaperSkill.listening) return LISTENING_DURATION_SECONDS;
  if (skill === PaperSkill.writing) return WRITING_DURATION_SECONDS;
  if (skill === PaperSkill.writing_task1) return WRITING_TASK1_DURATION_SECONDS;
  if (skill === PaperSkill.writing_task2) return WRITING_TASK2_DURATION_SECONDS;
  return READING_DURATION_SECONDS;
}

function countWords(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function parseWritingEssays(
  essayText: string | null,
  skill: PaperSkill,
): WritingEssays {
  if (!essayText) return { task1: '', task2: '' };
  if (isCombinedWriting(skill)) {
    try {
      const parsed = JSON.parse(essayText) as Partial<WritingEssays>;
      if (parsed && typeof parsed === 'object') {
        return {
          task1: typeof parsed.task1 === 'string' ? parsed.task1 : '',
          task2: typeof parsed.task2 === 'string' ? parsed.task2 : '',
        };
      }
    } catch {
      return { task1: '', task2: '' };
    }
  }
  if (skill === PaperSkill.writing_task2) {
    return { task1: '', task2: essayText };
  }
  return { task1: essayText, task2: '' };
}

function parseWritingWordCounts(
  wordCount: number | null,
  essays: WritingEssays,
  skill: PaperSkill,
): WritingWordCounts {
  if (isCombinedWriting(skill)) {
    return {
      task1: countWords(essays.task1),
      task2: countWords(essays.task2),
    };
  }
  const total = wordCount ?? countWords(essays.task1 || essays.task2);
  if (skill === PaperSkill.writing_task2) {
    return { task1: 0, task2: total };
  }
  return { task1: total, task2: 0 };
}

function serializeWritingEssays(
  essays: WritingEssays,
  skill: PaperSkill,
): { essayText: string; wordCount: number } {
  if (isCombinedWriting(skill)) {
    return {
      essayText: JSON.stringify(essays),
      wordCount: countWords(essays.task1) + countWords(essays.task2),
    };
  }
  const text =
    skill === PaperSkill.writing_task2 ? essays.task2 : essays.task1;
  return { essayText: text, wordCount: countWords(text) };
}

function mapWritingPrompts(
  prompts: Array<{
    taskType: string;
    promptText: string;
    chartImageUrl: string | null;
    minWordCount: number;
  }>,
) {
  const order = { task1: 1, task2: 2 };
  return [...prompts]
    .sort(
      (a, b) =>
        (order[a.taskType as keyof typeof order] ?? 99) -
        (order[b.taskType as keyof typeof order] ?? 99),
    )
    .map((prompt) => ({
      taskType: prompt.taskType,
      promptText: prompt.promptText,
      chartImageUrl: prompt.chartImageUrl,
      minWordCount: prompt.minWordCount,
    }));
}

function stripAnswerKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stripAnswerKeys(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (
        key === 'correct_answer' ||
        key === 'correct_answers' ||
        key === 'acceptable_variants' ||
        key === 'correct_category_id'
      ) {
        continue;
      }
      out[key] = stripAnswerKeys(nested);
    }
    return out;
  }
  return value;
}

/** A question to grade at close; `payload` is null when the stored payload is unreadable. */
type GradableQuestion = {
  questionId: string;
  payload: QuestionPayload | null;
  marks: number;
};

function toNumber(value: Prisma.Decimal | number | null | undefined) {
  if (value == null) return null;
  return typeof value === 'number' ? value : Number(value);
}

@Injectable()
export class AttemptsService implements OnModuleInit {
  private readonly logger = new Logger(AttemptsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jobs: AttemptJobsService,
    @Inject(forwardRef(() => FacultyService))
    private readonly faculty: FacultyService,
    // Optional so the many unit tests that build this service by hand keep working.
    @Optional() private readonly release?: MockReleaseService,
  ) {}

  onModuleInit() {
    this.jobs.setAutoSubmitHandler(async (attemptId) => {
      await this.autoSubmitExpired(attemptId);
    });
  }

  private readonly ignoredAnswerWarned = new Set<string>();
  private readonly recentIntegrity = new Map<string, number>();

  // A published paper is read by every student sitting it and almost never changes while they do.
  // Both caches are short-lived (PAPER_CACHE_SECONDS, default 30; 0 turns them off) so an edited
  // paper shows up within that time, and concurrent first requests share a single load.
  private readonly paperTtlMs = (() => {
    const raw = process.env.PAPER_CACHE_SECONDS;
    const seconds = raw === undefined || raw === '' ? 30 : Number(raw);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 30_000;
  })();
  /** What autosave needs to know about a paper: its kind and which questions belong to it. */
  private readonly paperIdentity = new TtlCache<{ skill: PaperSkill; questionIds: Set<string> }>(this.paperTtlMs, 200);
  /** The paper as the attempt page shows it, plus its two ready-made views (with and without keys). */
  private readonly paperPage = new TtlCache<PaperPage>(this.paperTtlMs, 30);

  /** One warning per attempt, so a student answering several such questions does not flood the log. */
  private noteIgnoredAnswers(attemptId: string, paperId: string, questionIds: string[]) {
    if (this.ignoredAnswerWarned.has(attemptId)) return;
    if (this.ignoredAnswerWarned.size > 5_000) this.ignoredAnswerWarned.clear();
    this.ignoredAnswerWarned.add(attemptId);
    this.logger.warn(
      `Attempt ${attemptId} on paper ${paperId} saved answers for ${questionIds.length} question(s) ` +
        `that are not part of the stored paper (e.g. ${questionIds.slice(0, 3).join(', ')}); ` +
        `they cannot be kept or graded. The paper's CMS content no longer matches its published questions: re-publish it.`,
    );
  }

  /**
   * Grace after the deadline during which saves and the submit are still
   * accepted. The browser submits when its clock reaches the deadline, and its
   * last debounced save is sent in the same moment, so both routinely arrive a
   * few hundred milliseconds late; without a grace window they were refused and
   * the final answers lost. The student's timer still ends at the deadline; this
   * only moves the moment the server closes the attempt. Set
   * ATTEMPT_GRACE_SECONDS=0 for the strict behaviour.
   */
  private graceMs(): number {
    const raw = process.env.ATTEMPT_GRACE_SECONDS;
    const seconds = raw === undefined || raw === '' ? 5 : Number(raw);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 5_000;
  }

  /** When the server stops accepting work for an attempt and closes it. */
  private closeAt(deadline: Date): Date {
    return new Date(deadline.getTime() + this.graceMs());
  }

  /**
   * Redis and the job queue only speed up and back up the timer: the deadline in
   * Postgres is the authority. So calls to them are best-effort with a time
   * limit. With Redis down the client queues commands forever, which used to
   * freeze start, submit and leave; now they log a warning and carry on, and
   * the attempt is still closed by the deadline checks.
   */
  private async bestEffort(
    what: string,
    attemptId: string,
    call: () => Promise<unknown>,
  ): Promise<void> {
    const limitMs = Number(process.env.ATTEMPT_REDIS_TIMEOUT_MS) || 1_500;
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        call(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${limitMs}ms`)),
            limitMs,
          );
        }),
      ]);
    } catch (err) {
      this.logger.warn(
        `${what} failed for attempt ${attemptId}: ${err instanceof Error ? err.message : err}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async start(studentId: string, dto: StartAttemptDto) {
    const paper = await this.prisma.paper.findUnique({
      where: { id: dto.paperId },
    });
    if (!paper || paper.status !== 'published') {
      throw new NotFoundException('Published paper not found');
    }
    if (
      paper.skill !== PaperSkill.reading &&
      paper.skill !== PaperSkill.listening &&
      !isWritingSkill(paper.skill)
    ) {
      throw new BadRequestException('Unsupported paper skill for attempts');
    }

    if (dto.mockTestId) {
      await this.assertMockAccess(studentId, dto.mockTestId, paper.id);
    }

    // `test_attempts_one_active_per_paper` (partial unique index, added in
    // 20260825143000_add_test_attempts) permits exactly one live attempt per
    // student+paper, whether or not it belongs to a mock. Scope this lookup the
    // same way. Filtering on mockTestId used to miss a live practice attempt on
    // the same paper, so starting a mock that reused that paper hit the index
    // and surfaced as a 500 — locking the student out of a scheduled mock until
    // the practice attempt went stale.
    const existing = await this.prisma.testAttempt.findFirst({
      where: {
        studentId,
        paperId: paper.id,
        status: AttemptStatus.in_progress,
      },
    });
    if (existing) {
      await this.expireIfPastDeadline(existing.id);
      const stillActive = await this.prisma.testAttempt.findUnique({
        where: { id: existing.id },
      });
      if (stillActive?.status === AttemptStatus.in_progress) {
        await this.abandonUnsubmittedAttempt(existing.id, studentId);
      }
    }

    const durationSeconds = durationForSkill(paper.skill);
    const startedAt = new Date();
    const serverDeadline = new Date(startedAt.getTime() + durationSeconds * 1000);

    const attempt = await this.prisma.testAttempt
      .create({
        data: {
          studentId,
          paperId: paper.id,
          mockTestId: dto.mockTestId ?? null,
          startedAt,
          durationSeconds,
          serverDeadline,
          status: AttemptStatus.in_progress,
          lastHeartbeatAt: startedAt,
        },
      })
      .catch((error: unknown) => {
        // Two starts raced (double-click, second tab, retried request). The
        // unique index already kept the data correct; turn the raw Prisma
        // error into something the CBT shell can show instead of a 500.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new BadRequestException(
            'Another attempt for this paper is already starting. Please try again.',
          );
        }
        throw error;
      });

    if (dto.mockTestId) {
      await this.prisma.mockTestAssignment.updateMany({
        where: {
          mockTestId: dto.mockTestId,
          studentId,
          status: 'not_started',
        },
        data: { status: 'in_progress' },
      });
    }

    await this.bestEffort('Storing the deadline', attempt.id, () =>
      this.redis.setAttemptDeadline(attempt.id, serverDeadline),
    );
    await this.bestEffort('Scheduling the auto-submit', attempt.id, () =>
      this.jobs.scheduleAutoSubmit(attempt.id, this.closeAt(serverDeadline)),
    );

    await this.prisma.auditLog.create({
      data: {
        actorId: studentId,
        action: 'attempt.start',
        target: attempt.id,
        metadata: {
          paperId: paper.id,
          mockTestId: dto.mockTestId ?? null,
          serverDeadline: serverDeadline.toISOString(),
        },
      },
    });

    return this.getForStudent(studentId, attempt.id);
  }

  async getForStudent(studentId: string, attemptId: string) {
    await this.expireIfPastDeadline(attemptId);
    await this.expireStaleInProgress(attemptId, studentId);
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: { answers: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('This attempt does not belong to you');
    }
    const page = await this.paperPage.get(attempt.paperId, () => this.loadPaperPage(attempt.paperId));

    const answersMap: Record<string, unknown> = {};
    for (const row of attempt.answers) {
      answersMap[row.questionId] = row.studentAnswer;
    }

    // Review data (answer keys, transcript, integrity log) is for a sitting the
    // student actually finished. An abandoned (expired) attempt must not unlock
    // it, or leaving the exam would be a way to read the answers.
    // A mock sitting never shows the student its answer keys, scores or bands here: their results
    // arrive together, once marking is complete (MockReleaseService), on the mock's own page.
    const inMock = attempt.mockTestId != null;
    // Where the student goes once a paper of a mock ends: that mock's page, which lists the papers.
    const mockAssignmentId = attempt.mockTestId
      ? ((
          await this.prisma.mockTestAssignment.findUnique({
            where: { mockTestId_studentId: { mockTestId: attempt.mockTestId, studentId } },
            select: { id: true },
          })
        )?.id ?? null)
      : null;
    const includeKeys =
      !inMock &&
      (attempt.status === AttemptStatus.submitted ||
        attempt.status === AttemptStatus.auto_submitted);

    const leaveCount = await this.prisma.attemptIntegrityEvent.count({
      where: {
        attemptId,
        eventType: { in: ['visibility_hidden', 'window_blur'] },
      },
    });

    const integrityEvents = includeKeys
      ? await this.prisma.attemptIntegrityEvent.findMany({
          where: { attemptId },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            eventType: true,
            metadata: true,
            createdAt: true,
          },
        })
      : [];
    const copyCount = integrityEvents.filter((row) => row.eventType === 'copy_attempt').length;
    const pasteCount = integrityEvents.filter((row) => row.eventType === 'paste_attempt').length;

    return {
      id: attempt.id,
      status: attempt.status,
      paperId: attempt.paperId,
      mockTestId: attempt.mockTestId,
      mockAssignmentId,
      startedAt: attempt.startedAt,
      durationSeconds: attempt.durationSeconds,
      serverDeadline: attempt.serverDeadline,
      remainingSeconds: this.remainingSeconds(attempt.serverDeadline, attempt.status),
      submittedAt: attempt.submittedAt,
      resultsHidden: inMock,
      rawScore: inMock ? null : toNumber(attempt.rawScore),
      maxScore: inMock ? null : toNumber(attempt.maxScore),
      bandScore: inMock ? null : toNumber(attempt.bandScore),
      essayText: attempt.essayText ?? '',
      wordCount: attempt.wordCount ?? 0,
      essays: parseWritingEssays(attempt.essayText, page.paper.skill),
      essayWordCounts: parseWritingWordCounts(
        attempt.wordCount,
        parseWritingEssays(attempt.essayText, page.paper.skill),
        page.paper.skill,
      ),
      integrity: {
        leaveCount,
        copyCount,
        pasteCount,
        events: integrityEvents,
      },
      answers: answersMap,
      paper: this.paperView(page, includeKeys),
    };
  }

  /** The paper graph the attempt page needs, read once and shared by everyone sitting it. */
  private async loadPaperPage(paperId: string): Promise<PaperPage> {
    const paper = await this.prisma.paper.findUnique({
      where: { id: paperId },
      include: {
        writingPrompts: {
          orderBy: { taskType: 'asc' },
          include: { cmsWritingTask: true },
        },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: { cmsPassage: true, cmsListeningPart: true },
        },
        paperQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: { question: true },
        },
      },
    });
    if (!paper) throw new NotFoundException('Attempt not found');
    return { paper, views: {} };
  }

  /**
   * The paper as sent to the student: with answer keys and transcripts only for a finished sitting,
   * otherwise scrubbed. Built once per paper and kept with the cached graph.
   */
  private paperView(page: PaperPage, includeKeys: boolean) {
    const cached = page.views[includeKeys ? 'reviewed' : 'live'];
    if (cached) return cached;

    const { paper } = page;
    const view = {
      id: paper.id,
      title: paper.title,
      skill: paper.skill,
      status: paper.status,
      writingPrompts: mapWritingPrompts(paper.writingPrompts ?? []),
      writingPrompt: paper.writingPrompts?.[0]
        ? {
            taskType: paper.writingPrompts[0].taskType,
            promptText: paper.writingPrompts[0].promptText,
            chartImageUrl: paper.writingPrompts[0].chartImageUrl,
            minWordCount: paper.writingPrompts[0].minWordCount,
          }
        : null,
      sections: paper.sections.map((section) => ({
        ...section,
        // The exam rebuilds its questions from the CMS blocks, and those hold
        // the answer keys, so mid-sitting the student gets a scrubbed copy
        // with the same structure.
        cmsPassage:
          includeKeys || !section.cmsPassage
            ? section.cmsPassage
            : {
                ...section.cmsPassage,
                blocks: scrubCmsBlocksForStudent(section.cmsPassage.blocks),
              },
        cmsListeningPart:
          includeKeys || !section.cmsListeningPart
            ? section.cmsListeningPart
            : {
                ...section.cmsListeningPart,
                blocks: scrubCmsBlocksForStudent(section.cmsListeningPart.blocks),
              },
        transcriptText:
          includeKeys || paper.skill !== 'listening' ? section.transcriptText : null,
      })),
      paperQuestions: paper.paperQuestions.map((row) => ({
        questionId: row.questionId,
        orderIndex: row.orderIndex,
        sectionId: row.sectionId,
        question: {
          id: row.question.id,
          skill: row.question.skill,
          payload: includeKeys ? row.question.payload : stripAnswerKeys(row.question.payload),
        },
      })),
    };
    page.views[includeKeys ? 'reviewed' : 'live'] = view;
    return view;
  }

  async heartbeat(studentId: string, attemptId: string) {
    // Normal case, one statement: record the beat only if this is the student's own attempt, still
    // open, inside its deadline (plus grace) and its mock's window. Anything else falls through to
    // the full path below, which closes an overdue attempt or says why it is refused.
    const rows = await this.prisma.$queryRaw<Array<{ server_deadline: Date }>>`
      UPDATE test_attempts t
      SET last_heartbeat_at = now()
      WHERE t.id = ${attemptId}::uuid
        AND t.student_id = ${studentId}::uuid
        AND t.status = 'in_progress'
        AND t.server_deadline + (${this.graceMs()}::double precision * interval '1 millisecond') > now()
        AND NOT EXISTS (
          SELECT 1 FROM mock_tests m
          WHERE m.id = t.mock_test_id
            AND (m.status IN ('cancelled', 'completed')
                 OR (m.available_until IS NOT NULL AND m.available_until <= now()))
        )
      RETURNING t.server_deadline`;
    if (rows.length === 1) {
      const serverDeadline = rows[0].server_deadline;
      return {
        ok: true,
        attemptId,
        status: AttemptStatus.in_progress,
        serverDeadline,
        remainingSeconds: this.remainingSeconds(serverDeadline, AttemptStatus.in_progress),
        serverNow: new Date().toISOString(),
      };
    }

    const attempt = await this.requireActiveAttempt(studentId, attemptId);
    await this.prisma.testAttempt.update({
      where: { id: attemptId },
      data: { lastHeartbeatAt: new Date() },
    });
    return {
      ok: true,
      attemptId,
      status: attempt.status,
      serverDeadline: attempt.serverDeadline,
      remainingSeconds: this.remainingSeconds(
        attempt.serverDeadline,
        AttemptStatus.in_progress,
      ),
      serverNow: new Date().toISOString(),
    };
  }

  async leave(studentId: string, attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, studentId: true, status: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('This attempt does not belong to you');
    }
    if (attempt.status === AttemptStatus.in_progress) {
      await this.abandonUnsubmittedAttempt(attemptId, studentId);
    }
    return { ok: true, status: 'expired' };
  }

  async remaining(studentId: string, attemptId: string) {
    // Only the deadline is checked here. A student whose connection dropped keeps sitting the exam
    // offline (phase 2.3), so a long silence must not end the sitting when the poll comes back; the
    // "stale" rule applies when the page is opened afresh (getForStudent) or a new sitting starts.
    await this.expireIfPastDeadline(attemptId);
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        studentId: true,
        status: true,
        serverDeadline: true,
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('This attempt does not belong to you');
    }
    return {
      attemptId: attempt.id,
      status: attempt.status,
      serverDeadline: attempt.serverDeadline,
      remainingSeconds: this.remainingSeconds(attempt.serverDeadline, attempt.status),
      serverNow: new Date().toISOString(),
    };
  }

  async autosave(studentId: string, attemptId: string, dto: AutosaveAnswersDto) {
    const attempt = await this.requireActiveAttempt(studentId, attemptId);
    const identity = await this.paperIdentity.get(attempt.paperId, async () => {
      const [paper, rows] = await Promise.all([
        this.prisma.paper.findUnique({ where: { id: attempt.paperId }, select: { skill: true } }),
        this.prisma.paperQuestion.findMany({ where: { paperId: attempt.paperId }, select: { questionId: true } }),
      ]);
      return { skill: (paper?.skill ?? PaperSkill.reading) as PaperSkill, questionIds: new Set(rows.map((row) => row.questionId)) };
    });
    if (isWritingSkill(identity.skill)) {
      throw new BadRequestException('Use essay autosave for writing attempts');
    }
    const paperQuestionIds = identity.questionIds;

    const prepared: Array<{
      questionId: string;
      studentAnswer: Prisma.InputJsonValue;
    }> = [];

    const ignoredQuestionIds: string[] = [];
    for (const item of dto.answers) {
      if (!paperQuestionIds.has(item.questionId)) {
        // The exam builds some questions live from the passage's CMS content; when
        // the stored paper has no matching question there is nowhere to keep or
        // grade the answer. Do not fail the whole save over it, but do not hide it
        // either: report the ids back so the page can warn, and log it for staff.
        ignoredQuestionIds.push(item.questionId);
        continue;
      }
      const parsed = studentAnswerSchema.safeParse(item.studentAnswer);
      if (!parsed.success) {
        throw new BadRequestException(`Invalid answer for question ${item.questionId}`);
      }
      prepared.push({
        questionId: item.questionId,
        studentAnswer: parsed.data as Prisma.InputJsonValue,
      });
    }

    // The guard takes the attempt's row lock for the whole transaction, so a
    // save either lands before the attempt is closed (and is graded) or is
    // refused — it can never slip in after grading.
    await this.prisma.$transaction(async (tx) => {
      const open = await tx.testAttempt.updateMany({
        where: { id: attemptId, status: AttemptStatus.in_progress },
        data: { lastHeartbeatAt: new Date() },
      });
      if (open.count === 0) {
        throw new BadRequestException('Attempt is no longer open for answers');
      }
      if (prepared.length) {
        // One statement for the whole batch. If a question appears twice the later answer wins
        // (a single INSERT cannot touch the same row twice).
        const latest = new Map(prepared.map((item) => [item.questionId, item.studentAnswer]));
        const ids = [...latest.keys()];
        const values = ids.map((id) => JSON.stringify(latest.get(id)));
        await tx.$executeRaw`
          INSERT INTO answers (id, attempt_id, question_id, student_answer, created_at, updated_at)
          SELECT gen_random_uuid(), ${attemptId}::uuid, t.question_id, t.answer::jsonb, now(), now()
          FROM unnest(${ids}::uuid[], ${values}::text[]) AS t(question_id, answer)
          ON CONFLICT (attempt_id, question_id)
          DO UPDATE SET student_answer = EXCLUDED.student_answer, updated_at = now()`;
      }
    });

    if (ignoredQuestionIds.length) {
      this.noteIgnoredAnswers(attemptId, attempt.paperId, ignoredQuestionIds);
    }

    return {
      ok: true,
      savedAt: new Date().toISOString(),
      ...(ignoredQuestionIds.length ? { ignoredQuestionIds } : {}),
      remainingSeconds: this.remainingSeconds(
        attempt.serverDeadline,
        AttemptStatus.in_progress,
      ),
      serverDeadline: attempt.serverDeadline,
    };
  }

  async autosaveEssay(
    studentId: string,
    attemptId: string,
    dto: AutosaveEssayDto,
  ) {
    const attempt = await this.requireActiveAttempt(studentId, attemptId);
    const paper = await this.prisma.paper.findUnique({
      where: { id: attempt.paperId },
      select: { skill: true },
    });
    if (!paper || !isWritingSkill(paper.skill)) {
      throw new BadRequestException('Essay autosave is only for writing attempts');
    }

    // Lock the row, then merge into the essay as it is *now*. Reading it before
    // the lock lost a Task 1 save made at the same moment as a Task 2 save, and
    // the lock also refuses a save that arrives after the attempt was closed.
    const essays = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ essay_text: string | null }>>`
        SELECT essay_text FROM test_attempts
        WHERE id = ${attemptId}::uuid AND status = 'in_progress'
        FOR UPDATE`;
      if (!rows.length) {
        throw new BadRequestException('Attempt is no longer open for answers');
      }
      const merged = parseWritingEssays(rows[0].essay_text, paper.skill);
      merged[dto.taskType] = dto.essayText;
      const serialized = serializeWritingEssays(merged, paper.skill);
      await tx.testAttempt.update({
        where: { id: attemptId },
        data: {
          essayText: serialized.essayText,
          wordCount: serialized.wordCount,
          lastHeartbeatAt: new Date(),
        },
      });
      return merged;
    });

    return {
      attemptId,
      savedAt: new Date().toISOString(),
      taskType: dto.taskType,
      wordCount: dto.wordCount ?? countWords(dto.essayText),
      essays,
      serverDeadline: attempt.serverDeadline,
      remainingSeconds: this.remainingSeconds(
        attempt.serverDeadline,
        AttemptStatus.in_progress,
      ),
    };
  }

  async submit(studentId: string, attemptId: string) {
    await this.requireActiveAttempt(studentId, attemptId);
    return this.finalizeAttempt(attemptId, AttemptStatus.submitted);
  }

  async logIntegrityEvent(
    studentId: string,
    attemptId: string,
    dto: LogIntegrityEventDto,
  ) {
    const attempt = await this.requireActiveAttempt(studentId, attemptId);
    const isLeave = dto.eventType === 'visibility_hidden' || dto.eventType === 'window_blur';

    // One query for both counts.
    const [counts] = await this.prisma.$queryRaw<Array<{ total: bigint; leaves: bigint }>>`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE event_type IN ('visibility_hidden', 'window_blur')) AS leaves
      FROM attempt_integrity_events WHERE attempt_id = ${attempt.id}::uuid`;
    const total = Number(counts?.total ?? 0);
    const leaves = Number(counts?.leaves ?? 0);

    // A browser can fire the same event over and over (focus flicker), and a script could post
    // thousands: the same event inside a second counts once, an attempt keeps at most 1000 events,
    // and the details are bounded. The exam itself is never affected.
    const key = `${attempt.id}:${dto.eventType}`;
    const now = Date.now();
    const last = this.recentIntegrity.get(key);
    // Events replayed after an offline stretch are real, separate events that happened at different times.
    const replayed = dto.metadata?.offline === true;
    if ((!replayed && last && now - last < INTEGRITY_DEDUPE_MS) || total >= INTEGRITY_MAX_EVENTS) {
      return { ok: true, eventId: null, leaveCount: leaves, createdAt: new Date() };
    }
    if (this.recentIntegrity.size > 10_000) this.recentIntegrity.clear();
    if (!replayed) this.recentIntegrity.set(key, now);

    const event = await this.prisma.attemptIntegrityEvent.create({
      data: {
        attemptId: attempt.id,
        eventType: dto.eventType,
        metadata: boundedMetadata(dto.metadata) as Prisma.InputJsonValue,
      },
    });

    return {
      ok: true,
      eventId: event.id,
      leaveCount: leaves + (isLeave ? 1 : 0),
      createdAt: event.createdAt,
    };
  }

  async autoSubmitExpired(attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.status !== AttemptStatus.in_progress) {
      return;
    }
    const closeAt = this.closeAt(attempt.serverDeadline);
    if (closeAt.getTime() > Date.now() + 500) {
      // Job fired early — reschedule
      await this.bestEffort('Rescheduling the auto-submit', attemptId, () =>
        this.jobs.scheduleAutoSubmit(attemptId, closeAt),
      );
      return;
    }
    await this.finalizeAttempt(attemptId, AttemptStatus.auto_submitted);
  }

  /**
   * Close every attempt that is past its deadline (or whose mock window has
   * closed), whether or not anyone is touching it. The delayed queue job does
   * this too, but it lives only in Redis: if Redis is off, restarts, or the job
   * was lost, an attempt nobody touches would otherwise stay open forever and a
   * writing essay would never reach faculty. Closing is idempotent and atomic,
   * so several servers sweeping at once is safe. Returns how many it handled.
   */
  async sweepExpiredAttempts(options: { batchSize?: number; budgetMs?: number } = {}) {
    const { batchSize = 50, budgetMs = 20_000 } = options;
    const startedAt = Date.now();
    let handled = 0;

    for (;;) {
      const now = new Date();
      const due = await this.prisma.testAttempt.findMany({
        where: {
          status: AttemptStatus.in_progress,
          OR: [
            { serverDeadline: { lte: new Date(now.getTime() - this.graceMs()) } },
            {
              mockTest: {
                is: {
                  OR: [
                    { status: { in: ['cancelled', 'completed'] } },
                    { availableUntil: { lte: now } },
                  ],
                },
              },
            },
          ],
        },
        select: { id: true },
        orderBy: { serverDeadline: 'asc' },
        take: batchSize,
      });
      if (!due.length) break;

      // A few at a time: each close holds a database connection for its transaction.
      const queue = [...due];
      let closedInBatch = 0;
      await Promise.all(
        Array.from({ length: Math.min(4, queue.length) }, async () => {
          for (let next = queue.shift(); next; next = queue.shift()) {
            try {
              await this.expireIfPastDeadline(next.id);
              closedInBatch += 1;
            } catch (err) {
              this.logger.error(
                `Sweep could not close attempt ${next.id}`,
                err instanceof Error ? err.stack : undefined,
              );
            }
          }
        }),
      );
      handled += closedInBatch;

      // Stop when this batch did nothing (so a stuck attempt cannot spin the loop),
      // when it was the last one, or when the time budget is used up.
      if (closedInBatch === 0 || due.length < batchSize) break;
      if (Date.now() - startedAt > budgetMs) break;
    }
    return handled;
  }

  /**
   * Close an attempt exactly once.
   *
   * The attempt is claimed with a conditional update (`status = in_progress`),
   * so when a submit, the auto-submit job and the lazy deadline check collide,
   * exactly one of them wins; the others see the attempt already closed and
   * just return it. Grading, writing-submission creation, the mock score and
   * the audit row all happen in the winner's transaction, after the claim, so
   * an answer saved just before the close is graded and nothing is half done.
   * Redis cleanup and reviewer notifications run after the commit and can never
   * undo a submission.
   */
  private async finalizeAttempt(attemptId: string, status: AttemptStatus) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: { paper: { select: { skill: true } } },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.status !== AttemptStatus.in_progress) {
      return this.getForStudent(attempt.studentId, attemptId);
    }

    const writing = isWritingSkill(attempt.paper.skill);
    const skill =
      attempt.paper.skill === PaperSkill.listening ? 'listening' : 'reading';

    // Parse the question payloads once, outside the transaction.
    const gradable: GradableQuestion[] = writing
      ? []
      : await this.gradableForPaper(attempt.paperId);

    const outcome = await this.prisma.$transaction(
      async (tx) => {
        const claimed = await tx.testAttempt.updateMany({
          where: { id: attemptId, status: AttemptStatus.in_progress },
          data: { status, submittedAt: new Date() },
        });
        if (claimed.count === 0) return null; // someone else closed it first

        return writing
          ? this.finalizeWriting(tx, attempt, status)
          : this.finalizeObjective(tx, attempt, gradable, skill, status);
      },
      { timeout: 20_000, maxWait: 20_000 },
    );

    if (!outcome) {
      return this.getForStudent(attempt.studentId, attemptId);
    }

    // After the commit: housekeeping that must never undo the submission.
    await this.bestEffort('Clearing the stored deadline', attemptId, () =>
      this.redis.clearAttemptDeadline(attemptId),
    );
    await this.bestEffort('Cancelling the auto-submit', attemptId, () =>
      this.jobs.cancelAutoSubmit(attemptId),
    );
    if (outcome.submissions.length) {
      try {
        await this.faculty.notifyReviewers(outcome.submissions);
      } catch (err) {
        this.logger.error(
          `Failed to notify reviewers for attempt ${attemptId}`,
          err instanceof Error ? err.stack : undefined,
        );
      }
    }

    // A mock result may now be complete (Reading/Listening are marked at once, and an AI-marked
    // Writing may already have its band). Never allowed to undo or delay the submission.
    if (attempt.mockTestId && this.release) {
      await this.release.evaluateForStudent(attempt.mockTestId, attempt.studentId).catch((err) =>
        this.logger.error(
          `Release check failed for attempt ${attemptId}`,
          err instanceof Error ? err.stack : undefined,
        ),
      );
    }

    return this.getForStudent(attempt.studentId, attemptId);
  }

  private async finalizeWriting(
    tx: Prisma.TransactionClient,
    attempt: { id: string; studentId: string; mockTestId: string | null; paper: { skill: PaperSkill } },
    status: AttemptStatus,
  ) {
    // Read the essay after the claim: a save that committed just before it is
    // included, and none can commit after it.
    const fresh = await tx.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
      select: { essayText: true },
    });
    const essays = parseWritingEssays(fresh.essayText, attempt.paper.skill);
    const serialized = serializeWritingEssays(essays, attempt.paper.skill);

    await tx.testAttempt.update({
      where: { id: attempt.id },
      data: {
        wordCount: serialized.wordCount,
        essayText: serialized.essayText,
        rawScore: null,
        maxScore: null,
        bandScore: null,
      },
    });

    if (attempt.mockTestId) {
      await tx.mockTestAssignment.updateMany({
        where: { mockTestId: attempt.mockTestId, studentId: attempt.studentId },
        data: { status: 'in_progress', writingReviewStatus: 'pending' },
      });
    }

    // Same transaction: if this fails the attempt stays open and the student
    // can submit again, instead of "submitted" with nothing for faculty.
    const submissions =
      (await this.faculty.createSubmissionsForAttempt(attempt.id, tx)) ?? [];

    await tx.auditLog.create({
      data: {
        actorId: attempt.studentId,
        action:
          status === AttemptStatus.auto_submitted
            ? 'attempt.auto_submit'
            : 'attempt.submit',
        target: attempt.id,
        metadata: {
          skill: attempt.paper.skill,
          wordCount: serialized.wordCount,
          status,
          pendingFacultyReview: true,
        },
      },
    });

    return { submissions };
  }

  /** The questions of a paper, parsed once, ready for grading. An unreadable one keeps its marks (none awarded). */
  private async gradableForPaper(paperId: string): Promise<GradableQuestion[]> {
    const paperQuestions = await this.prisma.paperQuestion.findMany({
      where: { paperId },
      select: { questionId: true, question: { select: { payload: true, marks: true } } },
    });
    return paperQuestions.flatMap((pq): GradableQuestion[] => {
      const parsed = safeParseQuestionPayload(pq.question.payload);
      if (!parsed.success) {
        // Do not drop it: a skipped question shrinks the maximum score, and
        // the band is scaled from raw/max, so every other answer would be
        // worth more. Keep its marks in the maximum and award none.
        this.logger.error(
          `Question ${pq.questionId} in paper ${paperId} has an unreadable payload; ` +
            `counting its marks as unattainable. Fix or remove the question.`,
        );
        return [
          {
            questionId: pq.questionId,
            payload: null,
            marks: Number(pq.question.marks) || 1,
          },
        ];
      }
      return [{ questionId: pq.questionId, payload: parsed.data, marks: 0 }];
    });
  }

  /**
   * Answers a student wrote while their connection was down, sent after the deadline (phase 2.3).
   * Accepted once, for a short time (OFFLINE_SYNC_WINDOW_MINUTES, default 10; 0 turns it off), and only
   * for an attempt the timer closed that had gone quiet before the deadline. Only answers the browser
   * says it captured before the deadline are kept. The attempt is regraded and marked so staff can see it.
   */
  async lateSync(studentId: string, attemptId: string, dto: LateSyncDto) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: { paper: { select: { skill: true } } },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('This attempt does not belong to you');
    }
    // A retry after a lost reply: nothing more to do.
    if (attempt.lateSyncedAt) return { ok: true, alreadySynced: true };

    const raw = process.env.OFFLINE_SYNC_WINDOW_MINUTES;
    const minutes = raw === undefined || raw === '' ? 10 : Number(raw);
    const windowMs = Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0;
    if (windowMs === 0) {
      throw new BadRequestException('Answers sent after the deadline are not accepted');
    }
    if (attempt.status !== AttemptStatus.auto_submitted) {
      throw new BadRequestException('Only an attempt closed by the timer can accept answers sent late');
    }
    // Measured from the deadline, not from when the timer happened to close the attempt.
    if (Date.now() - attempt.serverDeadline.getTime() > windowMs) {
      throw new BadRequestException('The time for sending answers after the deadline has passed');
    }
    // Proof of a real drop: the server heard nothing from this attempt for a while before the deadline.
    const lastContact = attempt.lastHeartbeatAt ?? attempt.startedAt;
    if (lastContact.getTime() > attempt.serverDeadline.getTime() - OFFLINE_EVIDENCE_MS) {
      throw new BadRequestException('This attempt stayed connected until the deadline');
    }

    const cutoff = attempt.serverDeadline.getTime() + this.graceMs();
    const onTime = (capturedAt: string) => {
      const t = Date.parse(capturedAt);
      return Number.isFinite(t) && t <= cutoff;
    };
    const writing = isWritingSkill(attempt.paper.skill);

    if (writing) {
      return this.lateSyncEssays(attempt, dto, onTime);
    }

    const identity = await this.paperIdentity.get(attempt.paperId, async () => {
      const rows = await this.prisma.paperQuestion.findMany({ where: { paperId: attempt.paperId }, select: { questionId: true } });
      return { skill: attempt.paper.skill, questionIds: new Set(rows.map((row) => row.questionId)) };
    });
    const kept = new Map<string, { value: string; at: Date }>();
    let ignored = 0;
    for (const item of dto.answers ?? []) {
      const parsed = studentAnswerSchema.safeParse(item.studentAnswer);
      if (!identity.questionIds.has(item.questionId) || !parsed.success || !onTime(item.capturedAt)) {
        ignored += 1;
        continue;
      }
      const at = new Date(item.capturedAt);
      const previous = kept.get(item.questionId);
      if (!previous || previous.at < at) kept.set(item.questionId, { value: JSON.stringify(parsed.data), at });
    }
    const gradable = await this.gradableForPaper(attempt.paperId);
    const skill = attempt.paper.skill === PaperSkill.listening ? 'listening' : 'reading';

    const outcome = await this.prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM test_attempts WHERE id = ${attemptId}::uuid AND late_synced_at IS NULL FOR UPDATE`;
        if (!locked.length) return { ok: true, alreadySynced: true };

        if (kept.size) {
          const ids = [...kept.keys()];
          // A newer answer already on the server (saved after the one captured offline) is not overwritten.
          await tx.$executeRaw`
            INSERT INTO answers (id, attempt_id, question_id, student_answer, created_at, updated_at)
            SELECT gen_random_uuid(), ${attemptId}::uuid, t.question_id, t.answer::jsonb, t.captured, t.captured
            FROM unnest(${ids}::uuid[], ${ids.map((id) => kept.get(id)!.value)}::text[], ${ids.map((id) => kept.get(id)!.at)}::timestamp[]) AS t(question_id, answer, captured)
            ON CONFLICT (attempt_id, question_id)
            DO UPDATE SET student_answer = EXCLUDED.student_answer, updated_at = EXCLUDED.updated_at
            WHERE answers.updated_at < EXCLUDED.updated_at`;
        }
        await this.finalizeObjective(tx, attempt, gradable, skill, AttemptStatus.auto_submitted, {
          action: 'attempt.late_sync',
          extra: { accepted: kept.size, ignored },
        });
        await tx.testAttempt.update({ where: { id: attemptId }, data: { lateSyncedAt: new Date() } });
        return { ok: true, accepted: kept.size, ignored };
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
    await this.recheckMockResult(attempt);
    return outcome;
  }

  /** After answers are regraded, a released mock result may have changed; the release service says so. */
  private async recheckMockResult(attempt: { id: string; studentId: string; mockTestId: string | null }) {
    if (!attempt.mockTestId || !this.release) return;
    await this.release.evaluateForStudent(attempt.mockTestId, attempt.studentId).catch((err) =>
      this.logger.error(`Release check failed for attempt ${attempt.id}`, err instanceof Error ? err.stack : undefined),
    );
  }

  private async lateSyncEssays(
    attempt: { id: string; studentId: string; paperId: string; mockTestId: string | null; paper: { skill: PaperSkill } },
    dto: LateSyncDto,
    onTime: (capturedAt: string) => boolean,
  ) {
    const skill = attempt.paper.skill;
    const taken = (['task1', 'task2'] as const).filter((task) => {
      const item = dto.essays?.[task];
      return Boolean(item) && onTime(item!.capturedAt);
    });
    const ignored = (['task1', 'task2'] as const).filter((task) => dto.essays?.[task]).length - taken.length;

    let changedRows: Awaited<ReturnType<FacultyService['createSubmissionsForAttempt']>> = [];
    const outcome = await this.prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<Array<{ essay_text: string | null }>>`
          SELECT essay_text FROM test_attempts WHERE id = ${attempt.id}::uuid AND late_synced_at IS NULL FOR UPDATE`;
        if (!locked.length) return { ok: true, alreadySynced: true };

        // Once a faculty member has picked the essay up, its text must not change under them.
        const started = await tx.writingSubmission.count({
          where: { attemptId: attempt.id, status: { not: 'pending' } },
        });
        if (started > 0) {
          throw new BadRequestException('Review of this essay has already started, so it can no longer be replaced');
        }

        const merged = parseWritingEssays(locked[0].essay_text, skill);
        for (const task of taken) merged[task] = dto.essays![task]!.essayText;
        const serialized = serializeWritingEssays(merged, skill);
        await tx.testAttempt.update({
          where: { id: attempt.id },
          data: { essayText: serialized.essayText, wordCount: serialized.wordCount, lateSyncedAt: new Date() },
        });
        changedRows = (await this.faculty.createSubmissionsForAttempt(attempt.id, tx)) ?? [];
        await tx.auditLog.create({
          data: {
            actorId: attempt.studentId,
            action: 'attempt.late_sync',
            target: attempt.id,
            metadata: { skill, accepted: taken.length, ignored, wordCount: serialized.wordCount },
          },
        });
        return { ok: true, accepted: taken.length, ignored };
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
    // The essay changed after the AI and the reviewer were first told about the old one: tell them
    // again, so the AI evaluates the essay the student actually wrote.
    if ('accepted' in outcome && (outcome.accepted ?? 0) > 0 && changedRows.length) {
      try {
        await this.faculty.notifyReviewers(changedRows);
      } catch (err) {
        this.logger.error(`Failed to notify reviewers after late sync of ${attempt.id}`, err instanceof Error ? err.stack : undefined);
      }
      await this.recheckMockResult(attempt);
    }
    return outcome;
  }

  private async finalizeObjective(
    tx: Prisma.TransactionClient,
    attempt: { id: string; studentId: string; mockTestId: string | null },
    gradable: GradableQuestion[],
    skill: 'reading' | 'listening',
    status: AttemptStatus,
    options: { action?: string; extra?: Record<string, unknown> } = {},
  ) {
    // Read the answers after the claim so an autosave that committed just
    // before the close is graded.
    const answers = await tx.answer.findMany({ where: { attemptId: attempt.id } });
    const answerByQuestion = new Map(answers.map((row) => [row.questionId, row]));

    let rawScore = 0;
    let maxScore = 0;
    const graded: Array<{ id: string; correct: boolean; marks: number }> = [];
    for (const { questionId, payload, marks } of gradable) {
      if (!payload) {
        maxScore += marks; // unreadable question: available, but nobody can earn it
        continue;
      }
      const saved = answerByQuestion.get(questionId);
      const parsedAnswer = saved
        ? studentAnswerSchema.safeParse(saved.studentAnswer)
        : null;
      const grade = gradeQuestion(
        payload,
        parsedAnswer?.success ? parsedAnswer.data : null,
      );

      rawScore += grade.marksAwarded;
      maxScore += grade.marksPossible;

      if (saved) graded.push({ id: saved.id, correct: grade.isCorrect, marks: grade.marksAwarded });
    }

    // All the answers in one statement instead of one update each. `updated_at` is deliberately left
    // alone: it is when the student last saved the answer, which late sync compares against.
    if (graded.length) {
      await tx.$executeRaw`
        UPDATE answers a
        SET is_correct = v.correct, marks_awarded = v.marks
        FROM unnest(${graded.map((g) => g.id)}::uuid[], ${graded.map((g) => g.correct)}::boolean[], ${graded.map((g) => g.marks)}::numeric[]) AS v(id, correct, marks)
        WHERE a.id = v.id`;
    }

    const bandScore = bandFromSkill(skill, rawScore, maxScore || 40);

    await tx.testAttempt.update({
      where: { id: attempt.id },
      data: { rawScore, maxScore, bandScore },
    });

    if (attempt.mockTestId) {
      await this.syncMockAssignmentScore(
        tx,
        attempt.studentId,
        attempt.mockTestId,
        skill,
        bandScore,
      );
    }

    await tx.auditLog.create({
      data: {
        actorId: attempt.studentId,
        action:
          options.action ??
          (status === AttemptStatus.auto_submitted
            ? 'attempt.auto_submit'
            : 'attempt.submit'),
        target: attempt.id,
        metadata: { rawScore, maxScore, bandScore, status, ...(options.extra ?? {}) },
      },
    });

    return { submissions: [] as Array<never> };
  }

  private async syncMockAssignmentScore(
    tx: Prisma.TransactionClient,
    studentId: string,
    mockTestId: string,
    skill: 'reading' | 'listening',
    bandScore: number,
  ) {
    // Two skills of one mock can finish at the same moment. Without a lock both
    // read the same assignment and the second write drops the first's band, so
    // take the row lock first and read after it.
    await tx.$queryRaw`
      SELECT id FROM mock_test_assignments
      WHERE mock_test_id = ${mockTestId}::uuid AND student_id = ${studentId}::uuid
      FOR UPDATE`;

    const assignment = await tx.mockTestAssignment.findUnique({
      where: {
        mockTestId_studentId: { mockTestId, studentId },
      },
      include: {
        mockTest: {
          select: {
            readingPaperId: true,
            listeningPaperId: true,
            writingPaperId: true,
          },
        },
      },
    });
    if (!assignment) return;

    // Once the result is released the stored bands change only through the release service, which
    // compares them with the sittings, stores the difference and tells the student. The sitting
    // itself already holds the new band.
    if (assignment.resultsReleasedAt != null) return;

    const data: Prisma.MockTestAssignmentUpdateInput = {
      status: 'in_progress',
    };
    if (skill === 'reading') data.readingBandScore = bandScore;
    if (skill === 'listening') data.listeningBandScore = bandScore;

    const nextReading =
      skill === 'reading' ? bandScore : toNumber(assignment.readingBandScore);
    const nextListening =
      skill === 'listening' ? bandScore : toNumber(assignment.listeningBandScore);
    const nextWriting = toNumber(assignment.writingBandScore);

    const mock = assignment.mockTest;
    const readingDone = !mock.readingPaperId || nextReading != null;
    const listeningDone = !mock.listeningPaperId || nextListening != null;
    const writingConfigured = Boolean(mock.writingPaperId);
    const writingDone = !writingConfigured || nextWriting != null;
    const attemptableConfigured = Boolean(
      mock.readingPaperId || mock.listeningPaperId || mock.writingPaperId,
    );

    if (attemptableConfigured && readingDone && listeningDone && writingDone) {
      const overall = averageIeltsBands([nextReading, nextListening, nextWriting]);
      if (overall != null) data.overallBandScore = overall;
      data.status = 'completed';
      data.submittedAt = new Date();
    }

    await tx.mockTestAssignment.update({
      where: { id: assignment.id },
      data,
    });
  }

  private async requireActiveAttempt(studentId: string, attemptId: string) {
    const read = () =>
      this.prisma.testAttempt.findUnique({
        where: { id: attemptId },
        include: {
          mockTest: { select: { status: true, availableUntil: true } },
        },
      });

    // One read on the normal path. Only when the attempt is past its deadline, or its mock's
    // window has closed, is it closed here and read again.
    let attempt = await read();
    if (attempt && attempt.status === AttemptStatus.in_progress) {
      const now = Date.now();
      const mock = attempt.mockTest;
      const windowClosed =
        mock != null &&
        ((mock.availableUntil != null && mock.availableUntil.getTime() <= now) ||
          mock.status === 'cancelled' ||
          mock.status === 'completed');
      if (this.closeAt(attempt.serverDeadline).getTime() <= now || windowClosed) {
        await this.finalizeAttempt(attemptId, AttemptStatus.auto_submitted);
        attempt = await read();
      }
    }
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException('This attempt does not belong to you');
    }
    if (attempt.status !== AttemptStatus.in_progress) {
      const mock = attempt.mockTest;
      const closedByWindow =
        mock != null &&
        ((mock.availableUntil != null &&
          mock.availableUntil.getTime() <= Date.now()) ||
          mock.status === 'cancelled' ||
          mock.status === 'completed');
      throw new BadRequestException(
        closedByWindow
          ? 'This mock has ended. Your answers were submitted automatically.'
          : 'Attempt is no longer open for answers',
      );
    }
    if (this.closeAt(attempt.serverDeadline).getTime() <= Date.now()) {
      await this.finalizeAttempt(attemptId, AttemptStatus.auto_submitted);
      throw new BadRequestException('Attempt deadline has passed');
    }
    return attempt;
  }

  private async expireIfPastDeadline(attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        status: true,
        serverDeadline: true,
        mockTest: {
          select: { status: true, availableUntil: true },
        },
      },
    });
    if (!attempt || attempt.status !== AttemptStatus.in_progress) return;

    const now = Date.now();
    if (this.closeAt(attempt.serverDeadline).getTime() <= now) {
      await this.finalizeAttempt(attemptId, AttemptStatus.auto_submitted);
      return;
    }

    // A mock whose availability window closed (or was cancelled/completed)
    // must not stay open, even if the per-attempt timer still has time left.
    const mock = attempt.mockTest;
    if (!mock) return;
    const windowClosed =
      (mock.availableUntil != null &&
        mock.availableUntil.getTime() <= now) ||
      mock.status === 'cancelled' ||
      mock.status === 'completed';
    if (windowClosed) {
      await this.finalizeAttempt(attemptId, AttemptStatus.auto_submitted);
    }
  }

  private async abandonUnsubmittedAttempt(attemptId: string, studentId: string) {
    await this.prisma.testAttempt.updateMany({
      where: {
        id: attemptId,
        studentId,
        status: AttemptStatus.in_progress,
      },
      data: { status: AttemptStatus.expired },
    });
    await this.bestEffort('Clearing the stored deadline', attemptId, () =>
      this.redis.clearAttemptDeadline(attemptId),
    );
    await this.bestEffort('Cancelling the auto-submit', attemptId, () =>
      this.jobs.cancelAutoSubmit(attemptId),
    );
    await this.prisma.auditLog.create({
      data: {
        actorId: studentId,
        action: 'attempt.abandoned',
        target: attemptId,
        metadata: { reason: 'left_without_submit' },
      },
    });
  }

  private async expireStaleInProgress(attemptId: string, studentId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        studentId: true,
        status: true,
        startedAt: true,
        lastHeartbeatAt: true,
      },
    });
    if (!attempt || attempt.status !== AttemptStatus.in_progress) return;
    if (attempt.studentId !== studentId) return;

    const lastActive = attempt.lastHeartbeatAt ?? attempt.startedAt;
    const ageMs = Date.now() - lastActive.getTime();
    const startedMs = Date.now() - attempt.startedAt.getTime();
    if (startedMs < START_GRACE_MS) return;
    if (ageMs < HEARTBEAT_STALE_MS) return;

    await this.abandonUnsubmittedAttempt(attemptId, studentId);
  }

  private remainingSeconds(deadline: Date, status: AttemptStatus) {
    if (status !== AttemptStatus.in_progress) return 0;
    return Math.max(0, Math.ceil((deadline.getTime() - Date.now()) / 1000));
  }

  private async assertMockAccess(
    studentId: string,
    mockTestId: string,
    paperId: string,
  ) {
    const mock = await this.prisma.mockTest.findUnique({
      where: { id: mockTestId },
      include: {
        assignments: {
          where: { studentId },
          take: 1,
        },
      },
    });
    if (!mock) throw new NotFoundException('Mock test not found');
    if (!mock.assignments.length) {
      throw new ForbiddenException('You are not assigned to this mock test');
    }
    if (mock.assignments[0].status === 'completed') {
      throw new BadRequestException(
        'This mock sitting is complete. There is no retake.',
      );
    }
    const alreadySat = await this.prisma.testAttempt.findFirst({
      where: {
        studentId,
        mockTestId,
        paperId,
        status: { in: [AttemptStatus.submitted, AttemptStatus.auto_submitted] },
      },
      select: { id: true },
    });
    if (alreadySat) {
      throw new BadRequestException(
        'You already submitted this paper on this mock. There is no retake.',
      );
    }
    if (
      mock.readingPaperId !== paperId &&
      mock.listeningPaperId !== paperId &&
      mock.writingPaperId !== paperId
    ) {
      throw new BadRequestException('Paper is not part of this mock test');
    }
    // A mock is always sat in the order of the real test: Listening, Reading, then Writing. A paper
    // can be started only once every earlier paper the mock has has been submitted.
    const inOrder = [
      ['Listening', mock.listeningPaperId],
      ['Reading', mock.readingPaperId],
      ['Writing', mock.writingPaperId],
    ].filter((entry): entry is [string, string] => entry[1] != null);
    const position = inOrder.findIndex(([, id]) => id === paperId);
    const earlier = inOrder.slice(0, position);
    if (earlier.length) {
      const sat = await this.prisma.testAttempt.findMany({
        where: {
          studentId,
          mockTestId,
          paperId: { in: earlier.map(([, id]) => id) },
          status: { in: [AttemptStatus.submitted, AttemptStatus.auto_submitted] },
        },
        select: { paperId: true },
      });
      const satIds = new Set(sat.map((row) => row.paperId));
      const next = earlier.find(([, id]) => !satIds.has(id));
      if (next) {
        throw new BadRequestException(
          `Sit the ${next[0]} paper first. A mock is taken in order: Listening, Reading, Writing.`,
        );
      }
    }
    if (
      mock.status === 'cancelled' ||
      mock.status === 'draft' ||
      mock.status === 'completed'
    ) {
      throw new BadRequestException('Mock test is not available');
    }

    const now = Date.now();
    // Always respect the schedule window, even if status was flipped to live early.
    if (mock.scheduledLaunchAt && mock.scheduledLaunchAt.getTime() > now) {
      throw new BadRequestException(
        `Mock test opens at ${mock.scheduledLaunchAt.toISOString()}`,
      );
    }
    if (mock.status !== 'live' && mock.status !== 'scheduled') {
      throw new BadRequestException('Mock test is not available');
    }
    if (mock.availableUntil && mock.availableUntil.getTime() <= now) {
      throw new BadRequestException(
        `Mock test launch window closed at ${mock.availableUntil.toLocaleString()}. You can no longer start new attempts for this test.`,
      );
    }
  }

  private async loadAttempt(attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        paper: {
          include: {
            writingPrompts: { 
              orderBy: { taskType: 'asc' },
              include: { cmsWritingTask: true }
            },
            sections: { 
              orderBy: { orderIndex: 'asc' },
              include: { cmsPassage: true, cmsListeningPart: true }
            },
            paperQuestions: {
              orderBy: { orderIndex: 'asc' },
              include: { question: true },
            },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    return attempt;
  }

  async getForStaff(attemptId: string) {
    await this.expireIfPastDeadline(attemptId);
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        student: {
          select: { id: true, fullName: true, email: true, role: true, status: true },
        },
        answers: true,
        integrityEvents: { orderBy: { createdAt: 'asc' } },
        paper: {
          include: {
            writingPrompts: { orderBy: { taskType: 'asc' } },
            sections: { orderBy: { orderIndex: 'asc' } },
            paperQuestions: {
              orderBy: { orderIndex: 'asc' },
              include: { question: true },
            },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    const answersMap: Record<string, unknown> = {};
    for (const row of attempt.answers) {
      answersMap[row.questionId] = row.studentAnswer;
    }

    const leaveCount = attempt.integrityEvents.filter((row) =>
      row.eventType === 'visibility_hidden' || row.eventType === 'window_blur',
    ).length;

    return {
      id: attempt.id,
      status: attempt.status,
      paperId: attempt.paperId,
      mockTestId: attempt.mockTestId,
      startedAt: attempt.startedAt,
      durationSeconds: attempt.durationSeconds,
      serverDeadline: attempt.serverDeadline,
      remainingSeconds: this.remainingSeconds(attempt.serverDeadline, attempt.status),
      submittedAt: attempt.submittedAt,
      // Set when answers written offline reached the server after the deadline (see lateSync).
      lateSyncedAt: attempt.lateSyncedAt ?? null,
      rawScore: toNumber(attempt.rawScore),
      maxScore: toNumber(attempt.maxScore),
      bandScore: toNumber(attempt.bandScore),
      essayText: attempt.essayText ?? '',
      wordCount: attempt.wordCount ?? 0,
      essays: parseWritingEssays(attempt.essayText, attempt.paper.skill),
      student: attempt.student,
      integrity: {
        leaveCount,
        copyCount: attempt.integrityEvents.filter((row) => row.eventType === 'copy_attempt').length,
        pasteCount: attempt.integrityEvents.filter((row) => row.eventType === 'paste_attempt').length,
        events: attempt.integrityEvents.map((row) => ({
          id: row.id,
          eventType: row.eventType,
          metadata: row.metadata,
          createdAt: row.createdAt,
        })),
      },
      answers: answersMap,
      paper: {
        id: attempt.paper.id,
        title: attempt.paper.title,
        skill: attempt.paper.skill,
        status: attempt.paper.status,
        writingPrompts: mapWritingPrompts(attempt.paper.writingPrompts ?? []),
        sections: attempt.paper.sections,
        paperQuestions: attempt.paper.paperQuestions.map((row) => ({
          questionId: row.questionId,
          orderIndex: row.orderIndex,
          sectionId: row.sectionId,
          question: {
            id: row.question.id,
            skill: row.question.skill,
            payload: row.question.payload,
          },
        })),
      },
    };
  }
}
