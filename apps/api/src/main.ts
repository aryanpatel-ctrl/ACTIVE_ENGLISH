import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';

// Load apps/api/.env. Only override inherited shell vars in development so
// production/CI DATABASE_URL / JWT secrets from the platform still win.
const isDev = (process.env.NODE_ENV ?? 'development') !== 'production';
loadEnv({ path: resolve(process.cwd(), '.env'), override: isDev });
loadEnv({ path: resolve(__dirname, '../.env'), override: isDev });

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { flushSentry, initSentry } from './observability/sentry';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  // Before Nest, so a crash during module construction is still reported.
  initSentry();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Give queued events a chance to leave before the container is torn down.
  app.enableShutdownHooks();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      void flushSentry().finally(() => process.exit(0));
    });
  }

  // One hop: the Container Apps / Caddy ingress in front of us. Without this
  // every request appears to come from the proxy, so any IP-based rate limit
  // becomes a single global bucket. Trusting exactly one hop means we read the
  // client address the ingress reports without accepting a spoofed chain.
  app.set('trust proxy', 1);

  app.use(cookieParser());

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  const dbHost = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? '').host;
    } catch {
      return 'unknown';
    }
  })();
  // eslint-disable-next-line no-console
  console.log(`Prisma DATABASE host: ${dbHost}`);

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}/api`);
}

bootstrap();
