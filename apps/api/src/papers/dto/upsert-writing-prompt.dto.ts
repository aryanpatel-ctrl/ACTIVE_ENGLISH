import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  MinLength,
} from 'class-validator';

export enum WritingTaskTypeDto {
  task1 = 'task1',
  task2 = 'task2',
}

export class UpsertWritingPromptDto {
  @IsEnum(WritingTaskTypeDto)
  taskType!: WritingTaskTypeDto;

  @IsString()
  @MinLength(10)
  promptText!: string;

  @IsOptional()
  @IsUrl()
  chartImageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(50)
  minWordCount?: number;
}
