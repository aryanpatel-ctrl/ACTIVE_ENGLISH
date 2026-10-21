import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiEvaluationInput,
  AiEvaluationOutput,
  IAiProvider,
} from '../interfaces/ai-provider.interface';

@Injectable()
export class GeminiProvider implements IAiProvider {
  readonly providerName = 'gemini' as const;
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly apiKey: string;
  private readonly modelName: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('GEMINI_API_KEY') || '';
    this.modelName = this.configService.get<string>('GEMINI_MODEL') || 'gemini-3.6-flash';
  }

  async evaluateEssay(input: AiEvaluationInput): Promise<{
    output: AiEvaluationOutput;
    tokensUsed: number;
    modelUsed: string;
  }> {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured in environment variables.');
    }

    const systemPrompt = `You are a certified official IELTS Senior Examiner.
Evaluate the candidate's IELTS ${input.taskType.toUpperCase()} essay strictly according to the official public IELTS Writing Rubric.

Provide scores from 0.0 to 9.0 in increments of 0.5 for:
- taskAchievement (Task Achievement for Task 1 / Task Response for Task 2)
- coherenceCohesion
- lexicalResource
- grammarAccuracy

Calculate overallBand using standard IELTS rounding rules (.25 -> .5, .75 -> next whole band).

Respond ONLY with a valid JSON object strictly matching this JSON schema (no markdown fences, no formatting outside JSON):
{
  "taskAchievement": number (0.0-9.0),
  "coherenceCohesion": number (0.0-9.0),
  "lexicalResource": number (0.0-9.0),
  "grammarAccuracy": number (0.0-9.0),
  "overallBand": number (0.0-9.0),
  "generalFeedback": "string",
  "strengths": ["string"],
  "weaknesses": ["string"],
  "annotations": [
    {
      "type": "grammar" | "vocabulary" | "cohesion" | "spelling",
      "originalText": "string",
      "suggestion": "string",
      "explanation": "string",
      "startChar": number,
      "endChar": number
    }
  ],
  "rewrittenEssay": "string (A Band 8.5/9.0 elevated version keeping candidate's original ideas)"
}`;

    const userPrompt = `TASK PROMPT:
${input.promptText}

CANDIDATE ESSAY (Word Count: ${input.wordCount}):
${input.essayText}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${systemPrompt}\n\n${userPrompt}`,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`Gemini API call failed: ${response.status} - ${errorText}`);
      throw new Error(`Gemini API error: ${response.statusText} (${response.status})`);
    }

    const data = await response.json();
    const candidateText =
      data.candidates?.[0]?.content?.parts?.[0]?.text;
    const tokensUsed = data.usageMetadata?.totalTokenCount || 0;

    if (!candidateText) {
      throw new Error('Empty response content received from Gemini API.');
    }

    // Clean potential code block markdown fences if present
    const cleanedText = candidateText.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed: AiEvaluationOutput = JSON.parse(cleanedText);

    return {
      output: parsed,
      tokensUsed,
      modelUsed: this.modelName,
    };
  }
}
