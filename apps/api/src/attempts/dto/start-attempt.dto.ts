import { IsOptional, IsUUID } from 'class-validator';

export class StartAttemptDto {
  @IsUUID()
  paperId!: string;

  @IsOptional()
  @IsUUID()
  mockTestId?: string;
}
