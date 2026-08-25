import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class AutosaveEssayDto {
  @IsIn(['task1', 'task2'])
  taskType!: 'task1' | 'task2';

  @IsString()
  @MaxLength(20000)
  essayText!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  wordCount?: number;
}
