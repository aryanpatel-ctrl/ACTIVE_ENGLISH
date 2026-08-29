import { Module } from '@nestjs/common';
import { CmsController } from './cms.controller';
import { CmsService } from './cms.service';
import { CloudinaryService } from './cloudinary.service';

@Module({
  controllers: [CmsController],
  providers: [CmsService, CloudinaryService],
})
export class CmsModule {}
