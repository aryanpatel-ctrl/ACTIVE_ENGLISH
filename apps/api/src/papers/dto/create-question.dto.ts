import {
  IsArray,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export enum QuestionSkillDto {
  reading = 'reading',
  listening = 'listening',
}

export class CreateQuestionDto {
  @IsEnum(QuestionSkillDto)
  skill!: QuestionSkillDto;

  @IsString()
  @MinLength(2)
  questionType!: string;

  @IsObject()
  payload!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topicTags?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  marks?: number;
}
