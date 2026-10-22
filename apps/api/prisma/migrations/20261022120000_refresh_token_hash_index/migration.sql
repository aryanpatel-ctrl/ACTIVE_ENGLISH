-- Every refresh and logout looks the token up by its hash; without an index that is a full scan.
-- Written idempotently so `migrate deploy` is safe against a database that already has it.
CREATE INDEX IF NOT EXISTS "refresh_tokens_token_hash_idx" ON "refresh_tokens" ("token_hash");
