import { Controller, Get, UseGuards } from '@nestjs/common';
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
}
