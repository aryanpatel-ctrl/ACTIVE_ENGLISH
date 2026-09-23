import { migrateTestDatabase, resolveTestDatabaseUrl } from './test-db';

export default function setup() {
  const url = resolveTestDatabaseUrl();
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
  migrateTestDatabase(url);
}
