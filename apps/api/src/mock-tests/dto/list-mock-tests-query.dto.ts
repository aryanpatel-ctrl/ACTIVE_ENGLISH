import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export enum MockTestStatusDto {
  draft = 'draft',
  scheduled = 'scheduled',
  live = 'live',
  completed = 'completed',
  cancelled = 'cancelled',
}

export class ListMockTestsQueryDto {
  @IsOptional()
  @IsEnum(MockTestStatusDto)
  status?: MockTestStatusDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}
