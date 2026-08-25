-- GIN index for JSONB question payloads (analytics / filtering later)
CREATE INDEX IF NOT EXISTS questions_payload_gin_idx ON questions USING GIN (payload jsonb_path_ops);
