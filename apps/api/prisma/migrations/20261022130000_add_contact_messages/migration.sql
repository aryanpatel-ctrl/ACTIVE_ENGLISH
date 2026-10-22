-- Messages from the public contact form. Written idempotently so `migrate deploy` is safe against a
-- database that already received this table through `prisma db push`.
CREATE TABLE IF NOT EXISTS "contact_messages" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "inquiry_type" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "sender_hash" TEXT,
  "emailed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contact_messages_sender_hash_created_at_idx" ON "contact_messages" ("sender_hash", "created_at");
CREATE INDEX IF NOT EXISTS "contact_messages_created_at_idx" ON "contact_messages" ("created_at");
