import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { TASK_TYPES } from '../common/query-enums';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CmsService } from './cms.service';
import { CloudinaryService } from './cloudinary.service';
import {
  CmsPassageDto,
  CmsPublishPaperDto,
  CmsListeningPartDto,
  CmsPublishListeningPaperDto,
  CmsPublishWritingPaperDto,
  CmsWritingTaskDto,
} from './dto/cms.dto';

@Controller('cms')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class CmsController {
  constructor(
    private readonly cmsService: CmsService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  @Get('passages')
  listPassages() {
    return this.cmsService.listPassages();
  }

  @Get('passages/:id')
  getPassage(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsService.getPassage(id);
  }

  @Post('passages')
  createPassage(@Body() dto: CmsPassageDto, @CurrentUser() user: RequestUser) {
    return this.cmsService.createPassage(dto, user.id);
  }

  @Put('passages/:id')
  updatePassage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CmsPassageDto,
  ) {
    return this.cmsService.updatePassage(id, dto);
  }

  @Delete('passages/:id')
  deletePassage(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsService.deletePassage(id);
  }

  @Post('papers')
  publishPaper(@Body() dto: CmsPublishPaperDto, @CurrentUser() user: RequestUser) {
    return this.cmsService.publishPaper(dto, user.id);
  }

  @Get('writing-tasks')
  listWritingTasks(
    @Query('taskType', new ParseEnumPipe(TASK_TYPES, { optional: true })) taskType?: 'task1' | 'task2',
  ) {
    return this.cmsService.listWritingTasks(taskType);
  }

  @Post('writing-tasks')
  createWritingTask(
    @Body() dto: CmsWritingTaskDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cmsService.createWritingTask(dto, user.id);
  }

  @Put('writing-tasks/:id')
  updateWritingTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CmsWritingTaskDto,
  ) {
    return this.cmsService.updateWritingTask(id, dto);
  }

  @Delete('writing-tasks/:id')
  deleteWritingTask(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsService.deleteWritingTask(id);
  }

  @Post('writing-papers')
  publishWritingPaper(
    @Body() dto: CmsPublishWritingPaperDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cmsService.publishWritingPaper(dto, user.id);
  }

  @Post('uploads/image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    }),
  )
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.cloudinary.uploadImage(file);
  }
  @Post('uploads/audio')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 40 * 1024 * 1024 },
    }),
  )
  uploadAudio(@UploadedFile() file: Express.Multer.File) {
    return this.cloudinary.uploadAudio(file);
  }








  @Get('listening-parts')
  listListeningParts() {
    return this.cmsService.listListeningParts();
  }

  @Get('listening-parts/:id')
  getListeningPart(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsService.getListeningPart(id);
  }

  @Post('listening-parts')
  createListeningPart(
    @Body() dto: CmsListeningPartDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cmsService.createListeningPart(dto, user.id);
  }

  @Put('listening-parts/:id')
  updateListeningPart(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CmsListeningPartDto,
  ) {
    return this.cmsService.updateListeningPart(id, dto);
  }

  @Delete('listening-parts/:id')
  deleteListeningPart(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsService.deleteListeningPart(id);
  }

  @Post('listening-papers')
  publishListeningPaper(
    @Body() dto: CmsPublishListeningPaperDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cmsService.publishListeningPaper(dto, user.id);
  }

}
