import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { CSRF_COOKIE } from '../auth-cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Exact paths (after the /api prefix), compared with the query string and a trailing slash removed.
// Logout is deliberately NOT here: the cookies are SameSite=None in production, so any site could
// otherwise post to it and end a student's session in the middle of an exam.
const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/csrf',
  '/api/health',
  '/api/contact', // public form, no session and so no CSRF cookie
]);

// navigator.sendBeacon cannot set headers, so this route may carry the token in the JSON body.
const BODY_TOKEN_PATH = /^\/api\/attempts\/[^/]+\/leave$/;

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const method = (request.method || 'GET').toUpperCase();
    if (SAFE_METHODS.has(method)) return true;

    const path = (request.originalUrl || request.url || request.path || '')
      .split('?')[0]
      .replace(/\/+$/, '');
    if (CSRF_EXEMPT_PATHS.has(path)) return true;

    const cookie = request.cookies?.[CSRF_COOKIE];
    // Never from the URL: query strings end up in access logs.
    let header = request.headers['x-csrf-token'] as string | undefined;
    if (!header && BODY_TOKEN_PATH.test(path)) {
      const fromBody = (request.body as { csrf?: unknown } | undefined)?.csrf;
      if (typeof fromBody === 'string') header = fromBody;
    }

    if (!cookie || !header || cookie !== header) {
      throw new ForbiddenException('CSRF token missing or invalid');
    }
    return true;
  }
}
