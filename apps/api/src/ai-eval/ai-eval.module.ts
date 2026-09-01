import { Module } from '@nestjs/common';
import { AiEvalService } from './ai-eval.service';
import { AiEvalController } from './ai-eval.controller';
import { OpenAiProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { MockAiProvider } from './providers/mock.provider';

@Module({
  controllers: [AiEvalController],
  providers: [AiEvalService, OpenAiProvider, GeminiProvider, MockAiProvider],
  exports: [AiEvalService],
})
export class AiEvalModule {}
