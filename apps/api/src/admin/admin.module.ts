import { Module } from '@nestjs/common';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AuditLogRetentionService } from './audit-log-retention.service';
import { AttemptsModule } from '../attempts/attempts.module';

@Module({
  imports: [AttemptsModule],
  controllers: [AdminOverviewController],
  providers: [AdminOverviewService, AuditLogRetentionService],
})
export class AdminModule {}
