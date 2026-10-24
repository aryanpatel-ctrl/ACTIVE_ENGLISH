import { Module } from '@nestjs/common';
import { MockReleaseService } from './mock-release.service';

@Module({
  providers: [MockReleaseService],
  exports: [MockReleaseService],
})
export class MockReleaseModule {}
