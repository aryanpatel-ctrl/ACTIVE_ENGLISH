import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ListWritingSubmissionsQueryDto, ScoreWritingDto } from './dto/score-writing.dto';
import { FacultyService } from './faculty.service';

@Controller('faculty')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.FACULTY)
export class FacultyController {
  constructor(private readonly facultyService: FacultyService) {}

  @Get('overview')
  overview(@CurrentUser() user: RequestUser) {
    return this.facultyService.overview(user.id);
  }

  @Get('results')
  skillResults() {
    return this.facultyService.listSkillResults();
  }

  @Get('submissions')
  list(
    @CurrentUser() user: RequestUser,
    @Query() query: ListWritingSubmissionsQueryDto,
  ) {
    return this.facultyService.listSubmissions(user.id, query);
  }

  @Get('submissions/:id')
  getOne(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.facultyService.getSubmission(user.id, id);
  }

  @Post('submissions/:id/claim')
  claim(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.facultyService.claim(user.id, id);
  }

  @Put('submissions/:id/score')
  score(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScoreWritingDto,
  ) {
    return this.facultyService.score(user.id, id, dto);
  }
}
