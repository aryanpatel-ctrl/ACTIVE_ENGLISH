import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { flushSentry } from './sentry';

/** Sends queued error events as part of Nest's own shutdown (see `enableShutdownHooks` in main.ts). */
@Injectable()
export class SentryShutdown implements OnApplicationShutdown {
  async onApplicationShutdown() {
    try {
      await flushSentry();
    } catch {
      // Losing a few events must never hold up shutdown.
    }
  }
}
