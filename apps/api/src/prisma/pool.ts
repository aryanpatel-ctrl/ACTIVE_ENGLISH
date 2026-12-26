/**
 * Adds the connection-pool settings from the environment to the database URL, unless the URL
 * already sets them. Every API replica holds its own pool, so (replicas x DB_POOL_SIZE) plus the
 * auto-submit worker and migrations must stay under the server's max_connections (see
 * docs/DEPLOY.md). Unset, Prisma's own default applies (2 x CPUs + 1).
 */
export function withPoolSettings(
  databaseUrl: string | undefined,
  env: Record<string, string | undefined>,
): string | undefined {
  if (!databaseUrl) return databaseUrl;
  const size = Number(env.DB_POOL_SIZE);
  const timeout = Number(env.DB_POOL_TIMEOUT_SECONDS);
  const sizeOk = Number.isInteger(size) && size >= 1 && size <= 200;
  const timeoutOk = Number.isInteger(timeout) && timeout >= 1 && timeout <= 300;
  if (!sizeOk && !timeoutOk) return databaseUrl;

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return databaseUrl;
  }
  if (sizeOk && !url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', String(size));
  if (timeoutOk && !url.searchParams.has('pool_timeout')) url.searchParams.set('pool_timeout', String(timeout));
  return url.toString();
}
