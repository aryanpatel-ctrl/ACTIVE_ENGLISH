import { IsEnum, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';

export enum PaperSkillDto {
  reading = 'reading',
  listening = 'listening',
  writing = 'writing',
  writing_task1 = 'writing_task1',
  writing_task2 = 'writing_task2',
}

export class CreatePaperDto {
  @IsEnum(PaperSkillDto)
  skill!: PaperSkillDto;

  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}
