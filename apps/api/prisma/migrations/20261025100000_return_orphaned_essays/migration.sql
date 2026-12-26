-- Essays still waiting on a faculty member who has since been deactivated could be scored by nobody
-- (only their assignee could claim or score them). Put them back in the shared queue. Deactivating a
-- faculty member now does this itself; this repairs rows that were stranded before. Idempotent.
UPDATE "writing_submissions"
SET "assigned_faculty_id" = NULL, "status" = 'pending'
WHERE "status" IN ('pending', 'in_review')
  AND "assigned_faculty_id" IN (SELECT "id" FROM "users" WHERE "status" = 'inactive');
