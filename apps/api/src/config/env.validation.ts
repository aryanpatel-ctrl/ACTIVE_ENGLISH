import { Logger } from '@nestjs/common';

const logger = new Logger('Config');

/** Missing these, nothing works — fail at boot instead of on first request. */
const REQUIRED = ['DATABASE_URL', 'JWT_ACCESS_SECRET'] as const;

/**
 * Placeholders shipped in .env.example. Real deployments must not keep them.
 * Note JWT_REFRESH_SECRET is deliberately absent: refresh tokens are opaque
 * random values hashed into the refresh_tokens table, not JWTs, so that
 * variable in .env.example is dead config.
 */
const PLACEHOLDER = /change-me|your-[a-z-]*key|USER:PASSWORD|dev-access-secret/i;
const MIN_SECRET_LENGTH = 32;

export function validateEnv(env: Record<string, unknown>) {
  const isProduction = (env.NODE_ENV ?? 'development') === 'production';

  const missing = REQUIRED.filter((key) => {
    const value = env[key];
    return typeof value !== 'string' || value.trim() === '';
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to apps/api/.env and fill them in.',
    );
  }

  // Everything below is a warning, never a throw. A running deployment with a
  // weak value should be told loudly, not taken offline by a config check.
  const secret = String(env.JWT_ACCESS_SECRET);
  if (secret.length < MIN_SECRET_LENGTH) {
    logger.warn(
      `JWT_ACCESS_SECRET is ${secret.length} chars; use at least ${MIN_SECRET_LENGTH} random chars.`,
    );
  }
  if (PLACEHOLDER.test(secret)) {
    logger.error(
      'JWT_ACCESS_SECRET still looks like the .env.example placeholder. ' +
        'Anyone with that file can mint valid sessions — rotate it now.',
    );
  }

  if (isProduction) {
    if (!env.CORS_ORIGIN) {
      logger.warn(
        'CORS_ORIGIN is unset in production; falling back to http://localhost:3000.',
      );
    }
    if (env.COOKIE_SECURE !== 'true') {
      logger.warn(
        'COOKIE_SECURE is not "true" in production; session cookies may be sent over plain HTTP.',
      );
    }
    if (!env.REDIS_URL) {
      logger.warn(
        'REDIS_URL is unset; attempt deadlines and auto-submit fall back to in-process handling.',
      );
    }
  }

  // Optional integrations: say which ones are off so a missing feature in
  // production is obvious from the boot log rather than a silent no-op.
  const optional: Array<[string, string[]]> = [
    ['Email (password reset, result notifications)', ['SMTP_HOST', 'SMTP_USER']],
    ['Cloudinary (image + audio upload)', ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY']],
    ['Sentry (error reporting)', ['SENTRY_DSN']],
  ];
  for (const [feature, keys] of optional) {
    if (keys.some((k) => !env[k])) {
      logger.warn(`${feature} disabled — ${keys.join(' / ')} not fully set.`);
    }
  }

  return env;
}
