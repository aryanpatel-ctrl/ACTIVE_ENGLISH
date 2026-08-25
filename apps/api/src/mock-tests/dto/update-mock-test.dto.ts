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
import { AudienceMode } from './create-mock-test.dto';
import { MockTestStatusDto } from './list-mock-tests-query.dto';

export class UpdateMockTestDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  instructions?: string | null;

  @IsOptional()
  @IsUUID()
  readingPaperId?: string | null;

  @IsOptional()
  @IsUUID()
  listeningPaperId?: string | null;

  @IsOptional()
  @IsUUID()
  writingPaperId?: string | null;

  @IsOptional()
  @IsUUID()
  writing1PaperId?: string | null;

  @IsOptional()
  @IsUUID()
  writing2PaperId?: string | null;

  @IsOptional()
  @IsDateString()
  scheduledLaunchAt?: string | null;

  @IsOptional()
  @IsDateString()
  availableUntil?: string | null;

  @IsOptional()
  @IsIn(['all', 'selected'])
  audienceMode?: AudienceMode;

  @ValidateIf((value: UpdateMockTestDto) =>
    value.audienceMode === 'selected' || value.studentIds !== undefined,
  )
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  studentIds?: string[];

  @IsOptional()
  @IsIn([MockTestStatusDto.draft, MockTestStatusDto.scheduled])
  status?: MockTestStatusDto.draft | MockTestStatusDto.scheduled;
}
