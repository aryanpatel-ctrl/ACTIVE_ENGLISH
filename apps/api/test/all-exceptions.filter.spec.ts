import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const captured: Array<{ error: unknown; context: Record<string, unknown> }> = [];

// Stub the Sentry module so the filter can be exercised without a DSN.
vi.mock('../src/observability/sentry', () => ({
  captureServerError: (error: unknown, context: Record<string, unknown>) => {
    captured.push({ error, context });
  },
}));

const { AllExceptionsFilter } = await import('../src/common/all-exceptions.filter');

function makeHost(req: Record<string, unknown> = {}) {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  const request = {
    method: 'POST',
    originalUrl: '/api/attempts/start',
    requestId: 'req-abc',
    ...req,
  };
  return {
    res,
    host: {
      switchToHttp: () => ({
        getResponse: () => res,
        getRequest: () => request,
      }),
    } as never,
  };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeEach(() => {
    captured.length = 0;
  });

  it('reports a 5xx to error tracking', () => {
    const { host, res } = makeHost();
    filter.catch(new Error('database exploded'), host);

    expect(res.statusCode).toBe(500);
    expect(captured).toHaveLength(1);
    expect(captured[0].context).toMatchObject({
      requestId: 'req-abc',
      method: 'POST',
    });
  });

  it('never leaks internals of an unexpected error to the caller', () => {
    const { host, res } = makeHost();
    filter.catch(new Error('password hash mismatch for admin@x.com'), host);

    expect(res.body).toMatchObject({ message: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toContain('admin@x.com');
  });

  it('does not report 4xx — that is the API correctly saying no', () => {
    const { host, res } = makeHost();
    filter.catch(new BadRequestException('Attempt deadline has passed'), host);

    expect(res.statusCode).toBe(400);
    expect(captured).toHaveLength(0);
  });

  it('preserves the array message shape the web client parses', () => {
    const { host, res } = makeHost();
    filter.catch(
      new HttpException(
        { statusCode: 400, message: ['email must be an email'], error: 'Bad Request' },
        HttpStatus.BAD_REQUEST,
      ),
      host,
    );

    expect(res.body).toMatchObject({
      message: ['email must be an email'],
      error: 'Bad Request',
      statusCode: 400,
    });
  });

  it('adds the request id and path without removing existing fields', () => {
    const { host, res } = makeHost();
    filter.catch(new BadRequestException('nope'), host);

    expect(res.body).toMatchObject({
      message: 'nope',
      error: 'Bad Request',
      statusCode: 400,
      requestId: 'req-abc',
      path: '/api/attempts/start',
    });
    expect((res.body as { timestamp?: string }).timestamp).toBeTruthy();
  });
});
