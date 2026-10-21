import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { AiEvalService } from './ai-eval.service';

@Controller('ai-eval')
@UseGuards(JwtAuthGuard, RolesGuard)
// Evaluations hold other students' essays and feedback and each evaluate call
// spends a paid AI request, so this is staff-only.
@Roles(UserRole.FACULTY, UserRole.ADMIN)
export class AiEvalController {
  constructor(private readonly aiEvalService: AiEvalService) {}

  @Post('submissions/:submissionId/evaluate')
  async evaluateSubmission(
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ) {
    return this.aiEvalService.evaluateSubmission(submissionId);
  }

  @Get('submissions/:submissionId')
  async getEvaluation(
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ) {
    return this.aiEvalService.getEvaluationForSubmission(submissionId);
  }
}
