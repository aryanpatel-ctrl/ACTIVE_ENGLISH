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

    const { system, user } = buildEssayPrompt(input);

    const response = await fetchWithRetry(
      'https://api.openai.com/v1/chat/completions',
      {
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
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      },
      {
        timeoutMs: Number(this.configService.get<string>('AI_TIMEOUT_MS')) || undefined,
        delayMs: Number(this.configService.get<string>('AI_RETRY_DELAY_MS')) || undefined,
      },
    );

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
