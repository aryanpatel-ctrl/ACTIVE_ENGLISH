-- CreateTable
CREATE TABLE "attempt_integrity_events" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attempt_integrity_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attempt_integrity_events_attempt_id_created_at_idx" ON "attempt_integrity_events"("attempt_id", "created_at");

-- CreateIndex
CREATE INDEX "attempt_integrity_events_event_type_created_at_idx" ON "attempt_integrity_events"("event_type", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

-- AddForeignKey
ALTER TABLE "attempt_integrity_events" ADD CONSTRAINT "attempt_integrity_events_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "test_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
