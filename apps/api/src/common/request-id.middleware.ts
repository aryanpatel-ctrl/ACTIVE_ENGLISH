import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

declare module 'express' {
  interface Request {
    requestId?: string;
  }
}

/**
 * Stamp every request with an id so a student's report ("my exam errored at
 * 11:04") can be traced to the exact log line and error response. Honours an
 * inbound id so a proxy or the web app can correlate across hops.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const inbound = req.headers[REQUEST_ID_HEADER];
    const requestId =
      (typeof inbound === 'string' && inbound.trim().slice(0, 100)) ||
      randomUUID();

    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}
