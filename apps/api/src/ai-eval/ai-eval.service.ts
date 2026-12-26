import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AiEvaluationStatus, Prisma } from '@prisma/client';
import { OpenAiProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { ClaudeProvider } from './providers/claude.provider';
import { MockAiProvider } from './providers/mock.provider';
import {
  AiEvaluationInput,
  IAiProvider,
} from './interfaces/ai-provider.interface';
import { parseAiEvaluationOutput } from './ai-eval-output';

@Injectable()
export class AiEvalService {
  private readonly logger = new Logger(AiEvalService.name);
  private readonly activeProvider: IAiProvider;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly openAiProvider: OpenAiProvider,
    private readonly geminiProvider: GeminiProvider,
    private readonly claudeProvider: ClaudeProvider,
    private readonly mockAiProvider: MockAiProvider,
  ) {
    const providerName = (
      this.configService.get<string>('AI_PROVIDER') || 'gemini'
    ).toLowerCase();
    const hasGeminiKey = !!this.configService.get<string>('GEMINI_API_KEY');
    const hasOpenAiKey = !!this.configService.get<string>('OPENAI_API_KEY');
    const hasClaudeKey = !!this.configService.get<string>('ANTHROPIC_API_KEY');

    if (providerName === 'claude' && hasClaudeKey) {
      this.logger.log('AI Evaluation Engine: Using Anthropic Claude Provider.');
      this.activeProvider = this.claudeProvider;
    } else if ((providerName === 'gemini' || hasGeminiKey) && hasGeminiKey) {
      this.logger.log('AI Evaluation Engine: Using Google Gemini Provider.');
      this.activeProvider = this.geminiProvider;
    } else if (providerName === 'openai' && hasOpenAiKey) {
      this.logger.log('AI Evaluation Engine: Using OpenAI Provider (GPT-4o-mini).');
      this.activeProvider = this.openAiProvider;
    } else {
      this.logger.log('AI Evaluation Engine: Using Mock Provider (Dev / Fallback).');
      this.activeProvider = this.mockAiProvider;
    }
  }

  private active = 0;
  private readonly waiting: Array<() => void> = [];

  /** At most a few evaluations run at once, so a burst of submissions cannot flood the AI service. */
  private async withSlot<T>(work: () => Promise<T>): Promise<T> {
    const limit = Number(this.configService.get<string>('AI_EVAL_CONCURRENCY')) || 3;
    if (this.active >= limit) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.active += 1;
    try {
      return await work();
    } finally {
      this.active -= 1;
      this.waiting.shift()?.();
    }
  }

  evaluateSubmission(submissionId: string) {
    return this.withSlot(() => this.runEvaluation(submissionId));
  }

  private async runEvaluation(submissionId: string) {
    const submission = await this.prisma.writingSubmission.findUnique({
      where: { id: submissionId },
      select: {
        id: true,
        taskType: true,
        essayText: true,
        wordCount: true,
        attempt: {
          select: {
            paper: {
              select: {
                writingPrompts: {
                  select: {
                    taskType: true,
                    promptText: true,
                    chartImageUrl: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!submission) {
      throw new Error(`Writing submission ${submissionId} not found.`);
    }

    // Find the relevant writing prompt
    const prompt = submission.attempt.paper.writingPrompts.find(
      (p) => p.taskType === submission.taskType,
    );

    const promptText = prompt?.promptText || 'Standard IELTS Writing Prompt';
    const chartImageUrl = prompt?.chartImageUrl || null;

    const input: AiEvaluationInput = {
      taskType: submission.taskType === 'task2' ? 'task2' : 'task1',
      promptText,
      chartImageUrl,
      essayText: submission.essayText,
      wordCount: submission.wordCount,
    };

    // Upsert AiEvaluation record with 'processing' status
    let aiEval = await this.prisma.aiEvaluation.upsert({
      where: { submissionId },
      create: {
        submissionId,
        status: AiEvaluationStatus.processing,
      },
      update: {
        status: AiEvaluationStatus.processing,
        errorMessage: null,
      },
    });

    const startTime = Date.now();

    try {
      const result = await this.activeProvider.evaluateEssay(input);
      const { tokensUsed, modelUsed } = result;
      // Never store a model reply as-is: check it and bring the bands into range.
      const output = parseAiEvaluationOutput(result.output, submission.essayText.length);

      const latencyMs = Date.now() - startTime;

      aiEval = await this.prisma.aiEvaluation.update({
        where: { submissionId },
        data: {
          status: AiEvaluationStatus.completed,
          taskAchievement: new Prisma.Decimal(output.taskAchievement),
          coherenceCohesion: new Prisma.Decimal(output.coherenceCohesion),
          lexicalResource: new Prisma.Decimal(output.lexicalResource),
          grammarAccuracy: new Prisma.Decimal(output.grammarAccuracy),
          overallBand: new Prisma.Decimal(output.overallBand),
          generalFeedback: output.generalFeedback,
          strengths: output.strengths,
          weaknesses: output.weaknesses,
          annotations: JSON.parse(JSON.stringify(output.annotations)),
          rewrittenEssay: output.rewrittenEssay,
          provider: this.activeProvider.providerName,
          modelUsed,
          tokensUsed,
          latencyMs,
        },
      });

      this.logger.log(
        `AI Evaluation completed for submission ${submissionId}. Band: ${output.overallBand} in ${latencyMs}ms.`,
      );

      return aiEval;
    } catch (error: any) {
      this.logger.error(`AI Evaluation failed for submission ${submissionId}: ${error.message}`);

      await this.prisma.aiEvaluation.update({
        where: { submissionId },
        data: {
          status: AiEvaluationStatus.failed,
          errorMessage: error.message || 'AI evaluation processing failed.',
        },
      });

      throw error;
    }
  }

  async getEvaluationForSubmission(submissionId: string) {
    return this.prisma.aiEvaluation.findUnique({
      where: { submissionId },
    });
  }
}
