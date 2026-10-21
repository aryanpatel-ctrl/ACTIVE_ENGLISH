import { Module, forwardRef } from '@nestjs/common';
import { AttemptJobsService } from './attempt-jobs.service';
import { AttemptSweeperService } from './attempt-sweeper.service';
import { AttemptsController } from './attempts.controller';
import { AttemptsService } from './attempts.service';
import { FacultyModule } from '../faculty/faculty.module';

@Module({
  imports: [forwardRef(() => FacultyModule)],
  controllers: [AttemptsController],
  providers: [AttemptsService, AttemptJobsService, AttemptSweeperService],
  exports: [AttemptsService],
})
export class AttemptsModule {}
