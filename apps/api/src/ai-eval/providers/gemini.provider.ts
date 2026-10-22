import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiEvaluationInput,
  AiEvaluationOutput,
  IAiProvider,
} from '../interfaces/ai-provider.interface';
import { fetchWithRetry } from './http';
import { buildEssayPrompt } from './prompt';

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

    const { system, user } = buildEssayPrompt(input);

    // The key goes in a header, not the URL, so it never appears in logs or error messages.
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent`;

    const response = await fetchWithRetry(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
          contents: [{ role: 'user', parts: [{ text: user }] }],
        }),
      },
      {
        timeoutMs: Number(this.configService.get<string>('AI_TIMEOUT_MS')) || undefined,
        delayMs: Number(this.configService.get<string>('AI_RETRY_DELAY_MS')) || undefined,
      },
    );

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
