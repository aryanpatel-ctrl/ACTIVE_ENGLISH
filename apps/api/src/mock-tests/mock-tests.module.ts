import { Module } from '@nestjs/common';
import { MockTestsController } from './mock-tests.controller';
import { MockReleaseModule } from './mock-release.module';
import { MockLifecycleService } from './mock-lifecycle.service';
import { MockTestsService } from './mock-tests.service';

@Module({
  imports: [MockReleaseModule],
  controllers: [MockTestsController],
  providers: [MockTestsService, MockLifecycleService],
})
export class MockTestsModule {}
