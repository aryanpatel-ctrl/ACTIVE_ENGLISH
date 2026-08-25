import { IsIn, IsObject, IsOptional } from 'class-validator';

export class LogIntegrityEventDto {
  @IsIn([
    'visibility_hidden',
    'visibility_visible',
    'window_blur',
    'window_focus',
    'copy_attempt',
    'paste_attempt',
  ])
  eventType!:
    | 'visibility_hidden'
    | 'visibility_visible'
    | 'window_blur'
    | 'window_focus'
    | 'copy_attempt'
    | 'paste_attempt';

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
