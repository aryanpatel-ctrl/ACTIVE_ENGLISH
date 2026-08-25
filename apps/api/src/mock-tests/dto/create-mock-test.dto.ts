import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export type AudienceMode = 'all' | 'selected';

export class CreateMockTestDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  instructions?: string;

  @IsOptional()
  @IsUUID()
  readingPaperId?: string;

  @IsOptional()
  @IsUUID()
  listeningPaperId?: string;

  @IsOptional()
  @IsUUID()
  writingPaperId?: string;

  @IsOptional()
  @IsUUID()
  writing1PaperId?: string;

  @IsOptional()
  @IsUUID()
  writing2PaperId?: string;

  @IsOptional()
  @IsDateString()
  scheduledLaunchAt?: string;

  @IsOptional()
  @IsDateString()
  availableUntil?: string;

  @IsIn(['all', 'selected'])
  audienceMode!: AudienceMode;

  @ValidateIf((value: CreateMockTestDto) => value.audienceMode === 'selected')
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  studentIds?: string[];
}
