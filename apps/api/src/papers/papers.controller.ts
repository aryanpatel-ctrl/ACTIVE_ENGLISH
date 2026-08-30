import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { ListPapersQueryDto } from './dto/list-papers-query.dto';
import { UpdatePaperDto } from './dto/update-paper.dto';
import { PapersService } from './papers.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class PapersController {
  constructor(private readonly papersService: PapersService) {}

  @Get('papers')
  @Roles(UserRole.ADMIN)
  listPapers(@Query() query: ListPapersQueryDto) {
    return this.papersService.list(query);
  }

  @Get('papers/:id')
  @Roles(UserRole.ADMIN)
  getPaper(@Param('id', ParseUUIDPipe) id: string) {
    return this.papersService.getById(id);
  }

  @Patch('papers/:id')
  @Roles(UserRole.ADMIN)
  updatePaper(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaperDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.papersService.update(id, dto, user.id);
  }
}
