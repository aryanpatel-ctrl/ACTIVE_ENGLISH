import { Module } from '@nestjs/common';
import { FacultyController } from './faculty.controller';
import { FacultyService } from './faculty.service';
import { AiEvalModule } from '../ai-eval/ai-eval.module';
import { MockReleaseModule } from '../mock-tests/mock-release.module';

@Module({
  imports: [AiEvalModule, MockReleaseModule],
  controllers: [FacultyController],
  providers: [FacultyService],
  exports: [FacultyService],
})
export class FacultyModule {}
