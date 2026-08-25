import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsObject,
  IsUUID,
  ValidateNested,
} from 'class-validator';

class AnswerItemDto {
  @IsUUID()
  questionId!: string;

  @IsObject()
  studentAnswer!: Record<string, unknown>;
}

export class AutosaveAnswersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AnswerItemDto)
  answers!: AnswerItemDto[];
}
