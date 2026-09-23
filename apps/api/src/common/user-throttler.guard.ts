import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { createHmac, timingSafeEqual } from 'crypto';
import { ACCESS_COOKIE } from '../auth/auth-cookies';

/**
 * Rate-limit per student, not per source address.
 *
 * The stock guard keys on `req.ip`, which breaks this product in two ways:
 *
 *  1. An institute sits behind one NAT address, so a lab of 1,500 students
 *     shares a single bucket. With `POST /attempts/start` capped at 10/min that
 *     is 150 minutes just to begin a 60-minute exam.
 *  2. Behind the Container Apps ingress every request arrives from the proxy,
 *     so the whole platform shares ONE bucket no matter where students are.
 *
 * We cannot read `req.user`: this is an APP_GUARD, and JwtAuthGuard is applied
 * at controller level, so authentication has not run yet. So we verify the
 * access cookie here ourselves. The signature check matters — keying on an
 * unverified `sub` would let a caller mint arbitrary ids and get an unlimited
 * supply of fresh buckets, defeating the limit entirely.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  private readonly secret: string;

  constructor(
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
    reflector: Reflector,
    config: ConfigService,
  ) {
    super(options, storageService, reflector);
    this.secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  private verifiedSubject(token: string | undefined): string | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [head, body, sig] = parts;

    const expected = createHmac('sha256', this.secret)
      .update(`${head}.${body}`)
      .digest();
    let given: Buffer;
    try {
      given = Buffer.from(sig, 'base64url');
    } catch {
      return null;
    }
    if (given.length !== expected.length) return null;
    if (!timingSafeEqual(given, expected)) return null;

    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
      if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) {
        return null;
      }
      return typeof payload?.sub === 'string' && payload.sub ? payload.sub : null;
    } catch {
      return null;
    }
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const sub = this.verifiedSubject(req?.cookies?.[ACCESS_COOKIE]);
    if (sub) return `user:${sub}`;

    // Login and password reset are unauthenticated. Key them by the account
    // being targeted: the abuse worth stopping there is many attempts against
    // one account, which an address key cannot isolate when a whole campus
    // shares an address.
    const email = req?.body?.email;
    if (typeof email === 'string' && email) {
      return `email:${email.toLowerCase().trim()}`;
    }

    // `req.ip` reflects X-Forwarded-For only because main.ts trusts one hop.
    return `ip:${req?.ip ?? 'unknown'}`;
  }
}
