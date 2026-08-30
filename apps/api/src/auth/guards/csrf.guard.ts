import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { CSRF_COOKIE } from '../auth-cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_SUFFIXES = [
  '/auth/login',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/logout',
  '/auth/csrf',
  '/health',
];

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const method = (request.method || 'GET').toUpperCase();
    if (SAFE_METHODS.has(method)) return true;

    const path = (request.originalUrl || request.url || request.path || '').split(
      '?',
    )[0];
    if (CSRF_EXEMPT_SUFFIXES.some((suffix) => path.endsWith(suffix))) return true;
    if (/\/attempts\/[^/]+\/leave$/.test(path)) return true;

    const cookie = request.cookies?.[CSRF_COOKIE];
    const header =
      (request.headers['x-csrf-token'] as string | undefined) ||
      (typeof request.query?.csrf === 'string' ? request.query.csrf : undefined);

    if (!cookie || !header || cookie !== header) {
      throw new ForbiddenException('CSRF token missing or invalid');
    }
    return true;
  }
}
