import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ListPapersQueryDto } from './dto/list-papers-query.dto';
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
}
