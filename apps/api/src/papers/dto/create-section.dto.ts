import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export enum SectionTypeDto {
  reading_passage = 'reading_passage',
  listening_audio = 'listening_audio',
}

export class CreateSectionDto {
  @IsEnum(SectionTypeDto)
  sectionType!: SectionTypeDto;

  @IsInt()
  @Min(0)
  orderIndex!: number;

  @IsOptional()
  @IsString()
  title?: string;

  @ValidateIf((o: CreateSectionDto) => o.sectionType === 'reading_passage')
  @IsString()
  @MinLength(1)
  passageText?: string;

  @ValidateIf((o: CreateSectionDto) => o.sectionType === 'listening_audio')
  @IsUrl()
  audioUrl?: string;

  @IsOptional()
  @IsString()
  transcriptText?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationSeconds?: number;
}
