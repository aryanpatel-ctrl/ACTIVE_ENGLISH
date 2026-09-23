import { execSync } from 'child_process';

/**
 * These tests run real SQL against a real schema — that is the point, since the
 * bugs worth catching here live in the interaction between the service and its
 * constraints. So the first job is making absolutely sure we are not pointed at
 * a database anyone cares about: the repo's own DATABASE_URL points at Neon.
 */
export function resolveTestDatabaseUrl(): string {
  const url =
    process.env.TEST_DATABASE_URL ??
    'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';

  let name: string;
  try {
    name = new URL(url).pathname.replace(/^\//, '').split('?')[0];
  } catch {
    throw new Error(`TEST_DATABASE_URL is not a valid URL: ${url}`);
  }

  if (!/test/i.test(name)) {
    throw new Error(
      `Refusing to run tests against database "${name}" — its name must contain ` +
        '"test". Set TEST_DATABASE_URL to a throwaway database.',
    );
  }
  return url;
}

/** Apply migrations to the throwaway database before the suite runs. */
export function migrateTestDatabase(url: string) {
  execSync('npx prisma migrate deploy', {
    cwd: __dirname + '/..',
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: 'pipe',
  });
}
