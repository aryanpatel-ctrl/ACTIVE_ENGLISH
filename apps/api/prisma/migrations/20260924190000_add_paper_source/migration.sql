-- Papers gain a source and a volume so students can filter practice material by
-- where it came from — "Cambridge", and then Cambridge 4 or Cambridge 15.
--
-- It lives on the paper rather than the passage: students browse papers
-- (GET /student/practice/papers), a paper is the unit that has a single source,
-- and every passage today belongs to exactly one paper, so a passage-level
-- column would just repeat the same value three times with three chances to
-- drift apart.
--
-- Written idempotently so `migrate deploy` is safe against a database that
-- already received these columns through `prisma db push`.

ALTER TABLE "papers" ADD COLUMN IF NOT EXISTS "source" TEXT;
ALTER TABLE "papers" ADD COLUMN IF NOT EXISTS "source_volume" INTEGER;

-- Students filter on source, and within a source on volume.
CREATE INDEX IF NOT EXISTS "papers_source_source_volume_idx"
  ON "papers" ("source", "source_volume");
