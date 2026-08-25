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
import { PaperSkillDto } from './create-paper.dto';
import { PaperStatusDto } from './update-paper.dto';

export class ListPapersQueryDto {
  @IsOptional()
  @IsEnum(PaperSkillDto)
  skill?: PaperSkillDto;

  @IsOptional()
  @IsEnum(PaperStatusDto)
  status?: PaperStatusDto;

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
