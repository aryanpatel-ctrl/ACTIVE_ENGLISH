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
export class ClaudeProvider implements IAiProvider {
  readonly providerName = 'claude' as const;
  private readonly logger = new Logger(ClaudeProvider.name);
  private readonly apiKey: string;
  private readonly modelName: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('ANTHROPIC_API_KEY') || '';
    this.modelName = this.configService.get<string>('CLAUDE_MODEL') || 'claude-sonnet-4-20250514';
  }

  async evaluateEssay(input: AiEvaluationInput): Promise<{
    output: AiEvaluationOutput;
    tokensUsed: number;
    modelUsed: string;
  }> {
    if (!this.apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not configured in environment variables.');
    }

    const { system, user } = buildEssayPrompt(input);

    const response = await fetchWithRetry(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.modelName,
          max_tokens: 4096,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      },
      {
        timeoutMs: Number(this.configService.get<string>('AI_TIMEOUT_MS')) || undefined,
        delayMs: Number(this.configService.get<string>('AI_RETRY_DELAY_MS')) || undefined,
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`Claude API call failed: ${response.status} - ${errorText}`);
      throw new Error(`Claude API error: ${response.statusText} (${response.status})`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.text;
    const tokensUsed = (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0);

    if (!content) {
      throw new Error('Empty response content received from Claude API.');
    }

    // Clean potential code block markdown fences if present
    const cleanedText = content.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed: AiEvaluationOutput = JSON.parse(cleanedText);

    return {
      output: parsed,
      tokensUsed,
      modelUsed: this.modelName,
    };
  }
}
