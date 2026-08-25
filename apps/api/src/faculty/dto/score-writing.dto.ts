import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const BAND_STEPS = [
  0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9,
];

function isHalfBand(value: number) {
  return BAND_STEPS.includes(value);
}

export class ScoreWritingDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(9)
  taskAchievement!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(9)
  coherenceCohesion!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(9)
  lexicalResource!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(9)
  grammarAccuracy!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  feedbackText?: string;

  validateBands() {
    return (
      isHalfBand(this.taskAchievement) &&
      isHalfBand(this.coherenceCohesion) &&
      isHalfBand(this.lexicalResource) &&
      isHalfBand(this.grammarAccuracy)
    );
  }
}

export class ListWritingSubmissionsQueryDto {
  @IsOptional()
  @IsIn(['pending', 'in_review', 'reviewed', 'all'])
  status?: 'pending' | 'in_review' | 'reviewed' | 'all';
}

