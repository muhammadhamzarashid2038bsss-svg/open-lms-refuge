-- Adds parent accounts and guardian-to-child links.
-- Existing users, learners, attendance, grades, and enrolments are not changed.
-- No rows are deleted or updated.

ALTER TYPE "UserRole" ADD VALUE 'PARENT';
ALTER TYPE "AuditEntityType" ADD VALUE 'GUARDIAN_LINK';

-- Composite foreign keys need a unique pair. The id is already the primary key,
-- so this does not reject any existing row.
CREATE UNIQUE INDEX "users_id_centerId_key" ON "users"("id", "centerId");
CREATE UNIQUE INDEX "learner_profiles_id_centerId_key" ON "learner_profiles"("id", "centerId");

CREATE TABLE "guardian_links" (
    "id" UUID NOT NULL,
    "guardianUserId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "centerId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "guardian_links_guardianUserId_learnerId_key" ON "guardian_links"("guardianUserId", "learnerId");
CREATE INDEX "guardian_links_guardianUserId_revokedAt_idx" ON "guardian_links"("guardianUserId", "revokedAt");
CREATE INDEX "guardian_links_learnerId_revokedAt_idx" ON "guardian_links"("learnerId", "revokedAt");
CREATE INDEX "guardian_links_centerId_idx" ON "guardian_links"("centerId");

ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "centers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The parent account and the learner must share this row's centre.
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_guardianUserId_centerId_fkey" FOREIGN KEY ("guardianUserId", "centerId") REFERENCES "users"("id", "centerId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_learnerId_centerId_fkey" FOREIGN KEY ("learnerId", "centerId") REFERENCES "learner_profiles"("id", "centerId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_createdById_centerId_fkey" FOREIGN KEY ("createdById", "centerId") REFERENCES "users"("id", "centerId") ON DELETE RESTRICT ON UPDATE CASCADE;
