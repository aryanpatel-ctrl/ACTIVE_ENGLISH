import * as Sentry from '@sentry/node';
import { Logger } from '@nestjs/common';

const logger = new Logger('Sentry');
let active = false;

/** Headers safe to keep. Everything else (cookie, authorization, csrf) is dropped. */
const SAFE_HEADERS = new Set(['x-request-id', 'user-agent', 'content-type']);

/**
 * This platform handles student essays, answers and email addresses. None of
 * that may leave our infrastructure because an error happened near it, so we
 * strip every carrier of it before the event is sent: request bodies and query
 * strings (essay autosave posts the whole essay), cookies and auth headers
 * (session + CSRF tokens), and any user identity beyond the opaque id.
 */
export function scrubEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;

    if (event.request.headers) {
      event.request.headers = Object.fromEntries(
        Object.entries(event.request.headers).filter(([k]) =>
          SAFE_HEADERS.has(k.toLowerCase()),
        ),
      );
    }
    // The URL can carry a reset token or a csrf query param.
    if (event.request.url) {
      event.request.url = event.request.url.split('?')[0];
    }
  }

  if (event.user) {
    event.user = { id: event.user.id };
  }

  return event;
}

/**
 * No DSN means Sentry stays off, the same way SMTP and Cloudinary do. Local
 * development and CI need no extra configuration.
 */
export function initSentry(): boolean {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    logger.warn('SENTRY_DSN not set — error reporting is disabled.');
    return false;
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    release: process.env.SENTRY_RELEASE,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
    sendDefaultPii: false,
    beforeSend: scrubEvent,
  });

  active = true;
  logger.log(`Error reporting enabled (${process.env.NODE_ENV ?? 'development'}).`);
  return true;
}

export function sentryEnabled(): boolean {
  return active;
}

/**
 * Report a server-side failure. Called from AllExceptionsFilter for 5xx only —
 * 4xx is the API correctly saying no, and would drown the signal.
 */
export function captureServerError(
  error: unknown,
  context: { requestId?: string; method: string; route: string; userId?: string },
): void {
  if (!active) return;

  Sentry.withScope((scope) => {
    scope.setTag('route', context.route);
    scope.setTag('method', context.method);
    if (context.requestId) scope.setTag('request_id', context.requestId);
    if (context.userId) scope.setUser({ id: context.userId });

    Sentry.captureException(
      error instanceof Error ? error : new Error(String(error)),
    );
  });
}

export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!active) return;
  await Sentry.flush(timeoutMs);
}
