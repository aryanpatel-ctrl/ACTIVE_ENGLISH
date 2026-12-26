import { Injectable } from '@nestjs/common';
import {
  AiEvaluationInput,
  AiEvaluationOutput,
  IAiProvider,
} from '../interfaces/ai-provider.interface';

@Injectable()
export class MockAiProvider implements IAiProvider {
  readonly providerName = 'mock' as const;
  async evaluateEssay(input: AiEvaluationInput): Promise<{
    output: AiEvaluationOutput;
    tokensUsed: number;
    modelUsed: string;
  }> {
    const isTask1 = input.taskType === 'task1';
    const essayText = (input.essayText || '').trim();
    const wordCount = input.wordCount || essayText.split(/\s+/).filter(Boolean).length;
    const minWords = isTask1 ? 150 : 250;

    // Empty or near-empty essays get Band 0
    if (wordCount < 10) {
      const output: AiEvaluationOutput = {
        taskAchievement: 0,
        coherenceCohesion: 0,
        lexicalResource: 0,
        grammarAccuracy: 0,
        overallBand: 0,
        generalFeedback: wordCount === 0
          ? 'No essay was submitted. A response is required to receive a band score.'
          : `Only ${wordCount} words submitted. A minimum of ${minWords} words is required for ${input.taskType.toUpperCase()}.`,
        strengths: [],
        weaknesses: [
          wordCount === 0
            ? 'No content submitted.'
            : `Essay is far below the minimum word count (${wordCount}/${minWords} words).`,
        ],
        annotations: [],
        rewrittenEssay: '',
      };
      return { output, tokensUsed: 0, modelUsed: 'mock-ielts-evaluator-v1' };
    }

    const wordCountPenalty = wordCount < minWords ? -0.5 : 0;

    const baseScore = Math.min(
      8.5,
      Math.max(5.0, 6.5 + (wordCount >= minWords ? 0.5 : -0.5)),
    );

    const taskAchievement = Math.max(5.0, baseScore + wordCountPenalty);
    const coherenceCohesion = baseScore;
    const lexicalResource = Math.min(9.0, baseScore + 0.5);
    const grammarAccuracy = Math.max(5.0, baseScore - 0.5);

    const rawAvg = (taskAchievement + coherenceCohesion + lexicalResource + grammarAccuracy) / 4;
    const floored = Math.floor(rawAvg);
    const frac = rawAvg - floored;
    let overallBand = floored;
    if (frac >= 0.75) overallBand = floored + 1;
    else if (frac >= 0.25) overallBand = floored + 0.5;

    const output: AiEvaluationOutput = {
      taskAchievement,
      coherenceCohesion,
      lexicalResource,
      grammarAccuracy,
      overallBand,
      generalFeedback: `Solid effort on ${input.taskType.toUpperCase()}. The candidate demonstrates a clear understanding of the essay requirement. Paragraphing is logical, though complex grammatical structures could be expanded to reach Band 7.5+.`,
      strengths: [
        'Clear overall structure and logical progression of ideas.',
        'Good use of linking words and cohesive devices.',
        'Relevant vocabulary appropriate to the context.',
      ],
      weaknesses: [
        wordCount < minWords
          ? `Word count is ${wordCount}, below the recommended minimum of ${minWords} words.`
          : 'Some minor punctuation and subject-verb agreement errors.',
        'Limited range of complex sentence structures.',
      ],
      annotations: [
        {
          type: 'grammar',
          originalText: 'is show',
          suggestion: 'shows',
          explanation: 'Subject-verb agreement: use singular third-person verb.',
          startChar: 10,
          endChar: 17,
        },
        {
          type: 'vocabulary',
          originalText: 'good idea',
          suggestion: 'beneficial strategy',
          explanation: 'Use higher-level academic vocabulary (C1 level).',
          startChar: 35,
          endChar: 44,
        },
      ],
      rewrittenEssay: `[Band 8.5 Polished Version]\n\n${input.essayText}\n\n(Polished with advanced academic vocabulary and complex clause structures).`,
    };

    return {
      output,
      tokensUsed: 450,
      modelUsed: 'mock-ielts-evaluator-v1',
    };
  }
}
