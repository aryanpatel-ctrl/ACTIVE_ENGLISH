import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ContactDto } from './contact.dto';
import { ContactService } from './contact.service';

/** Public: the marketing site's contact form. No login, no CSRF cookie (see CsrfGuard). */
@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  // The service also limits per sender over an hour; this is the short-burst limit.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @HttpCode(200)
  submit(@Body() dto: ContactDto, @Req() req: Request) {
    return this.contact.submit(dto, req.ip ?? 'unknown');
  }
}
