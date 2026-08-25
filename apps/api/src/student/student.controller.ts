import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { StudentService } from './student.service';

@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('overview')
  overview(@CurrentUser() user: RequestUser) {
    return this.studentService.overview(user.id);
  }

  @Get('progress')
  progress(@CurrentUser() user: RequestUser) {
    return this.studentService.getProgress(user.id);
  }

  @Get('assignments')
  listAssignments(@CurrentUser() user: RequestUser) {
    return this.studentService.listAssignments(user.id);
  }

  @Get('assignments/:id')
  getAssignment(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.studentService.getAssignment(user.id, id);
  }

  @Get('practice/papers')
  listPracticePapers(
    @CurrentUser() user: RequestUser,
    @Query('skill')
    skill?: 'reading' | 'listening' | 'writing' | 'writing_task1' | 'writing_task2',
  ) {
    return this.studentService.listPracticePapers(user.id, skill);
  }

  @Get('practice/papers/:id')
  getPracticePaper(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentService.getPracticePaper(id);
  }

  @Get('notifications')
  listNotifications(@CurrentUser() user: RequestUser) {
    return this.studentService.listNotifications(user.id);
  }

  @Post('notifications/read-all')
  markAllNotificationsRead(@CurrentUser() user: RequestUser) {
    return this.studentService.markAllNotificationsRead(user.id);
  }

  @Post('notifications/:id/read')
  markNotificationRead(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.studentService.markNotificationRead(user.id, id);
  }
}
