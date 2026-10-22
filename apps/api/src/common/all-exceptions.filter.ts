import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { captureServerError } from '../observability/sentry';

type ErrorBody = Record<string, unknown> & {
  statusCode: number;
  message: string | string[];
};

/**
 * Catches everything that reaches the edge so nothing is lost to an unlogged
 * 500. The response body keeps the exact shape Nest already produced —
 * `message` stays a string or an array of strings, because the web client reads
 * it directly (see jsonError() in apps/web/src/lib/auth-client.js). We only add
 * fields; we never rename or remove one.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const body = this.toBody(exception);
    const status = body.statusCode;

    // 5xx is our bug and needs the stack. 4xx is the client being told "no",
    // which is normal traffic — record it without the noise.
    // Path only in logs and reports: a query string can carry a token.
    const logPath = (req.originalUrl ?? req.url ?? '').split('?')[0];
    const detail = `${req.method} ${logPath} -> ${status} [${req.requestId ?? '-'}]`;
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        detail,
        exception instanceof Error ? exception.stack : String(exception),
      );
      captureServerError(exception, {
        requestId: req.requestId,
        method: req.method,
        route: req.route?.path ?? logPath,
        userId: (req.user as { id?: string } | undefined)?.id,
      });
    } else {
      this.logger.warn(`${detail} ${JSON.stringify(body.message)}`);
    }

    res.status(status).json({
      ...body,
      requestId: req.requestId,
      path: req.originalUrl ?? req.url,
      timestamp: new Date().toISOString(),
    });
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();

      // Nest gives either a string or the { statusCode, message, error } object
      // that ValidationPipe and the built-in exceptions produce. Pass both
      // through untouched so existing clients keep working.
      if (typeof payload === 'string') {
        return { statusCode: status, message: payload };
      }
      return {
        ...(payload as Record<string, unknown>),
        statusCode: status,
        message:
          (payload as { message?: string | string[] }).message ??
          exception.message,
      };
    }

    // Anything else is unexpected: log the detail, tell the caller nothing.
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    };
  }
}
