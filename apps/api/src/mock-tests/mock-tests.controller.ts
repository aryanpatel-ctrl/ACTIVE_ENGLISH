import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateMockTestDto } from './dto/create-mock-test.dto';
import { ListMockTestsQueryDto } from './dto/list-mock-tests-query.dto';
import { UpdateMockTestDto } from './dto/update-mock-test.dto';
import { MockTestsService } from './mock-tests.service';

@Controller('mock-tests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class MockTestsController {
  constructor(private readonly mockTestsService: MockTestsService) {}

  @Get()
  list(@Query() query: ListMockTestsQueryDto) {
    return this.mockTestsService.list(query);
  }

  @Get(':id/readiness')
  readiness(@Param('id', ParseUUIDPipe) id: string) {
    return this.mockTestsService.readiness(id);
  }

  @Get(':id/results')
  results(@Param('id', ParseUUIDPipe) id: string) {
    return this.mockTestsService.getResults(id);
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.mockTestsService.getById(id);
  }

  @Post()
  create(
    @Body() dto: CreateMockTestDto,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.mockTestsService.create(dto, actor.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMockTestDto,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.mockTestsService.update(id, dto, actor.id);
  }

  @Post(':id/launch')
  launch(@Param('id', ParseUUIDPipe) id: string) {
    return this.mockTestsService.launch(id);
  }

  @Post(':id/release')
  releaseNow(@Param('id', ParseUUIDPipe) id: string) {
    return this.mockTestsService.releaseNow(id);
  }

  @Post(':id/assignments/:assignmentId/resend-result')
  resendResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.mockTestsService.resendResult(id, assignmentId);
  }

  @Post(':id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ) {
    return this.mockTestsService.cancel(id, actor.id);
  }
}
