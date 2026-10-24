import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

class LateAnswerDto {
  @IsUUID()
  questionId!: string;

  @IsObject()
  studentAnswer!: Record<string, unknown>;

  /** When the browser captured the answer, in server time (device time plus the known clock offset). */
  @IsDateString()
  capturedAt!: string;
}

class LateEssayDto {
  @IsString()
  @MaxLength(20000)
  essayText!: string;

  @IsDateString()
  capturedAt!: string;
}

class LateEssaysDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => LateEssayDto)
  task1?: LateEssayDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LateEssayDto)
  task2?: LateEssayDto;
}

export class LateSyncDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => LateAnswerDto)
  answers?: LateAnswerDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => LateEssaysDto)
  essays?: LateEssaysDto;
}
