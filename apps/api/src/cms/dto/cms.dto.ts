import { Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CmsPassageDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  htmlContent!: string;

  @IsArray()
  @Allow()
  blocks!: unknown[];
}

export class CmsPublishPaperDto {
  @IsString()
  @MinLength(2)
  title!: string;

  /** Where the paper comes from — students filter on this first. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  source?: string;

  /** Volume within that source: Cambridge 4, Cambridge 15. */
  @IsOptional()
  @IsInt()
  @Min(1)
  sourceVolume?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsString({ each: true })
  passageIds!: string[];
}

export class CmsListeningPartDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  audioUrl!: string;

  @IsArray()
  @Allow()
  blocks!: unknown[];
}

export class CmsPublishListeningPaperDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  partIds!: string[];
}

const WRITING_TASK_TYPES = ['task1', 'task2'] as const;
const WRITING_VISUAL_TYPES = [
  'bar',
  'line',
  'pie',
  'table',
  'process',
  'map',
  'mixed',
] as const;
const WRITING_ESSAY_TYPES = [
  'opinion',
  'discussion',
  'problem_solution',
  'advantages_disadvantages',
  'two_part',
] as const;

export class CmsWritingTaskDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsIn(WRITING_TASK_TYPES)
  taskType!: (typeof WRITING_TASK_TYPES)[number];

  @IsOptional()
  @IsIn(WRITING_VISUAL_TYPES)
  visualType?: string;

  @IsOptional()
  @IsIn(WRITING_ESSAY_TYPES)
  essayType?: string;

  @IsString()
  promptHtml!: string;

  @IsOptional()
  @IsString()
  chartImageUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minWordCount?: number;
}

export class CmsPublishWritingPaperDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  task1Id!: string;

  @IsString()
  task2Id!: string;
}
