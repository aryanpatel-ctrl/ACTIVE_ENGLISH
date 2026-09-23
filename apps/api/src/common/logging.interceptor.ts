import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

const SLOW_REQUEST_MS = 1_000;

/**
 * One line per request: method, path, status, duration, request id. Errors are
 * already logged by AllExceptionsFilter, so this only reports successes —
 * otherwise every failure would appear twice.
 *
 * /health is skipped: container probes hit it constantly and would bury the
 * exam traffic we actually want to read.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Request');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const path = req.originalUrl ?? req.url;

    if (path.startsWith('/api/health')) return next.handle();

    const startedAt = Date.now();

    return next.handle().pipe(
      tap(() => {
        const ms = Date.now() - startedAt;
        const status = http.getResponse<Response>().statusCode;
        const line = `${req.method} ${path} ${status} ${ms}ms [${req.requestId ?? '-'}]`;

        // A slow request during a live exam is worth seeing on its own.
        if (ms >= SLOW_REQUEST_MS) this.logger.warn(`SLOW ${line}`);
        else this.logger.log(line);
      }),
    );
  }
}
