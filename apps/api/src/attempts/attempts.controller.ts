import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AttemptsService } from './attempts.service';
import { AutosaveAnswersDto } from './dto/autosave-answers.dto';
import { AutosaveEssayDto } from './dto/autosave-essay.dto';
import { LateSyncDto } from './dto/late-sync.dto';
import { LogIntegrityEventDto } from './dto/log-integrity-event.dto';
import { StartAttemptDto } from './dto/start-attempt.dto';

@Controller('attempts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class AttemptsController {
  constructor(private readonly attemptsService: AttemptsService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('start')
  start(@CurrentUser() user: RequestUser, @Body() dto: StartAttemptDto) {
    return this.attemptsService.start(user.id, dto);
  }

  @Get(':id/remaining')
  remaining(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attemptsService.remaining(user.id, id);
  }

  @Post(':id/heartbeat')
  heartbeat(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attemptsService.heartbeat(user.id, id);
  }

  @Post(':id/leave')
  leave(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attemptsService.leave(user.id, id);
  }

  @Get(':id')
  getById(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attemptsService.getForStudent(user.id, id);
  }

  @Put(':id/answers')
  autosave(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AutosaveAnswersDto,
  ) {
    return this.attemptsService.autosave(user.id, id, dto);
  }

  @Put(':id/essay')
  autosaveEssay(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AutosaveEssayDto,
  ) {
    return this.attemptsService.autosaveEssay(user.id, id, dto);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post(':id/integrity')
  logIntegrity(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LogIntegrityEventDto,
  ) {
    return this.attemptsService.logIntegrityEvent(user.id, id, dto);
  }

  // Sent by the browser when the connection returns after the deadline (phase 2.3).
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/late-sync')
  lateSync(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LateSyncDto,
  ) {
    return this.attemptsService.lateSync(user.id, id, dto);
  }

  @Post(':id/submit')
  submit(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attemptsService.submit(user.id, id);
  }
}
