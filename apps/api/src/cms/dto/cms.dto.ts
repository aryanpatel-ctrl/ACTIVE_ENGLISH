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
