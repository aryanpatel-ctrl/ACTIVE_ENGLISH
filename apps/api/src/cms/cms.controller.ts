import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CmsService } from './cms.service';
import { CmsListeningPartDto, CmsPassageDto, CmsPublishListeningPaperDto, CmsPublishPaperDto } from './dto/cms.dto';

@Controller('cms')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Get('passages')
  listPassages() {
    return this.cmsService.listPassages();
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

  @Get('listening-parts')
  listListeningParts() {
    return this.cmsService.listListeningParts();
  }

  @Post('listening-parts')
  createListeningPart(@Body() dto: CmsListeningPartDto, @CurrentUser() user: RequestUser) {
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
  publishListeningPaper(@Body() dto: CmsPublishListeningPaperDto, @CurrentUser() user: RequestUser) {
    return this.cmsService.publishListeningPaper(dto, user.id);
  }
}
