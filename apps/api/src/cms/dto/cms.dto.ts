import { Allow, ArrayMaxSize, ArrayMinSize, IsArray, IsString, MinLength } from 'class-validator';

export class CmsPassageDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  htmlContent!: string;

  @IsArray()
  @Allow()
  blocks!: unknown[];
}

export class CmsPublishPaperDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsString({ each: true })
  passageIds!: string[];
}

export class CmsListeningPartDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  audioUrl!: string;

  @IsArray()
  @Allow()
  blocks!: unknown[];
}

export class CmsPublishListeningPaperDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  partIds!: string[];
}
