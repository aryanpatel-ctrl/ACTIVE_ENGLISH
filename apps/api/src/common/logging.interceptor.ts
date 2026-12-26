import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, finalize, tap } from 'rxjs';

const SLOW_REQUEST_MS = 1_000;

/**
 * One line per request: method, path, status, duration, request id. Errors are
 * already logged by AllExceptionsFilter, so this only reports successes —
 * otherwise every failure would appear twice.
 *
 * /health is skipped: container probes hit it constantly and would bury the
 * exam traffic we actually want to read.
 *
 * Server-sent event streams (`@Sse`, e.g. /auth/session-events) need separate
 * handling. Their observable emits once per pushed event — every 25s for the
 * session-events keepalive — so a plain `tap` logged the same connection over
 * and over, each time reporting the age of the stream rather than any latency.
 * A tab left open for seven hours produced "SLOW ... 25631045ms" every 25
 * seconds. Streams are therefore logged once, when they close, and the slow
 * threshold does not apply to them: their duration is how long the student had
 * the page open, which is not a performance signal.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Request');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    // Path only: a query string can carry a token.
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];

    if (path.startsWith('/api/health')) return next.handle();

    const startedAt = Date.now();
    let logged = false;

    const isStream = () => {
      const type = http.getResponse<Response>().getHeader('content-type');
      return String(type ?? '').includes('text/event-stream');
    };

    const write = () => {
      if (logged) return;
      logged = true;
      const ms = Date.now() - startedAt;
      const status = http.getResponse<Response>().statusCode;
      const line = `${req.method} ${path} ${status} ${ms}ms [${req.requestId ?? '-'}]`;

      if (isStream()) {
        this.logger.log(`STREAM closed ${line}`);
        return;
      }
      // A slow request during a live exam is worth seeing on its own.
      if (ms >= SLOW_REQUEST_MS) this.logger.warn(`SLOW ${line}`);
      else this.logger.log(line);
    };

    return next.handle().pipe(
      // A normal handler emits exactly once; a stream emits per event, so it is
      // left to finalize() below rather than logged on every push.
      tap({ next: () => { if (!isStream()) write(); } }),
      finalize(write),
    );
  }
}
