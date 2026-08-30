-- Link reading sections to CMS passages.
ALTER TABLE "sections"
ADD COLUMN "cms_passage_id" UUID;

ALTER TABLE "sections"
ADD CONSTRAINT "sections_cms_passage_id_fkey"
FOREIGN KEY ("cms_passage_id") REFERENCES "cms_passages"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
