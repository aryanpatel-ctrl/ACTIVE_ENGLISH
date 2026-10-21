import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiEvaluationInput,
  AiEvaluationOutput,
  IAiProvider,
} from '../interfaces/ai-provider.interface';

@Injectable()
export class OpenAiProvider implements IAiProvider {
  readonly providerName = 'openai' as const;
  private readonly logger = new Logger(OpenAiProvider.name);
  private readonly apiKey: string;
  private readonly modelName: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('OPENAI_API_KEY') || '';
    this.modelName = this.configService.get<string>('OPENAI_MODEL') || 'gpt-4o-mini';
  }

  async evaluateEssay(input: AiEvaluationInput): Promise<{
    output: AiEvaluationOutput;
    tokensUsed: number;
    modelUsed: string;
  }> {
    if (!this.apiKey) {
      throw new Error('OPENAI_API_KEY is not configured in environment variables.');
    }

    const systemPrompt = `You are a certified official IELTS Senior Examiner.
Evaluate the candidate's IELTS ${input.taskType.toUpperCase()} essay strictly according to the official public IELTS Writing Rubric.

Provide scores from 0.0 to 9.0 in increments of 0.5 for:
- taskAchievement (Task Achievement for Task 1 / Task Response for Task 2)
- coherenceCohesion
- lexicalResource
- grammarAccuracy

Calculate overallBand using standard IELTS rounding rules (.25 -> .5, .75 -> next whole band).

Respond ONLY with a valid JSON object strictly matching this schema:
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
  "rewrittenEssay": "string (A Band 8.5/9.0 elevated version keeping original ideas)"
}`;

    const userPrompt = `TASK PROMPT:
${input.promptText}

CANDIDATE ESSAY (Word Count: ${input.wordCount}):
${input.essayText}`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        response_format: { type: 'json_object' },
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`OpenAI API call failed: ${response.status} - ${errorText}`);
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    const tokensUsed = data.usage?.total_tokens || 0;

    if (!content) {
      throw new Error('Empty response received from OpenAI API.');
    }

    const parsed: AiEvaluationOutput = JSON.parse(content);
    return {
      output: parsed,
      tokensUsed,
      modelUsed: this.modelName,
    };
  }
}
