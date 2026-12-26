import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { IsCmsBlocks } from './is-cms-blocks';

const WEB_URL = { protocols: ['http', 'https'] as string[], require_protocol: true, require_tld: false };

export class CmsPassageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(300_000)
  htmlContent!: string;

  @IsArray()
  @IsCmsBlocks()
  blocks!: unknown[];
}

export class CmsPublishPaperDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  title!: string;

  /** Where the paper comes from — students filter on this first. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  source?: string;

  /** Volume within that source: Cambridge 4, Cambridge 15. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  sourceVolume?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsUUID(undefined, { each: true })
  passageIds!: string[];
}

export class CmsListeningPartDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  // Empty while the author has not uploaded the audio yet (a draft); otherwise a web URL.
  @ValidateIf((part: CmsListeningPartDto) => part.audioUrl !== '')
  @IsUrl(WEB_URL)
  @MaxLength(2000)
  audioUrl!: string;

  @IsArray()
  @IsCmsBlocks()
  blocks!: unknown[];
}

export class CmsPublishListeningPaperDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  title!: string;

  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsUUID(undefined, { each: true })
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
  @MaxLength(300)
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
  @MaxLength(100_000)
  promptHtml!: string;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(2000)
  chartImageUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  minWordCount?: number;
}

export class CmsPublishWritingPaperDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  title!: string;

  @IsUUID()
  task1Id!: string;

  @IsUUID()
  task2Id!: string;
}
