import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminOverviewService } from './admin-overview.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminOverviewController {
  constructor(private readonly overviewService: AdminOverviewService) {}

  @Get('overview')
  getOverview() {
    return this.overviewService.getOverview();
  }

  @Get('audit-logs')
  listAuditLogs(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('action') action?: string,
  ) {
    return this.overviewService.listAuditLogs({
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 30,
      action,
    });
  }

  @Get('students/:id')
  getStudent(@Param('id', ParseUUIDPipe) id: string) {
    return this.overviewService.getStudent(id);
  }

  @Get('attempts/:id')
  getAttempt(@Param('id', ParseUUIDPipe) id: string) {
    return this.overviewService.getAttempt(id);
  }
}
