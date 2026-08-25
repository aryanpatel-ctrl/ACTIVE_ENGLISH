-- The original schema used a unique INDEX (not a named constraint) on paper_id alone.
DROP INDEX IF EXISTS "writing_prompts_paper_id_key";
