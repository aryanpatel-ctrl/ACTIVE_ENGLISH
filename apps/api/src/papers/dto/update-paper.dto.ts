import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { PaperSkillDto } from './create-paper.dto';

export enum PaperStatusDto {
  draft = 'draft',
  published = 'published',
  archived = 'archived',
}

export class UpdatePaperDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @IsOptional()
  @IsEnum(PaperSkillDto)
  skill?: PaperSkillDto;

  @IsOptional()
  @IsEnum(PaperStatusDto)
  status?: PaperStatusDto;
}
