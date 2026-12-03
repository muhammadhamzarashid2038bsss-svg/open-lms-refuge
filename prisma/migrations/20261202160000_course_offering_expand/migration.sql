-- Expand-only. Section.courseId stays, so the current screens can still create a
-- class under a course. This file adds the learner-group centre, one offering
-- per existing section, and a copy of every teacher assignment.
--
-- It does not drop or rename tables. It does not split a subject into English,
-- mathematics, or science. It does not choose a primary teacher.
--
-- attendance_records stays append-only. This migration does not insert, update,
-- or delete attendance, grade history, note text, submission keys, audit rows,
-- or handoff snapshot text. A failed check raises, and PostgreSQL rolls the
-- whole migration back.

CREATE FUNCTION expand_historical_fingerprint()
RETURNS TABLE(label text, row_count bigint, fingerprint bigint)
LANGUAGE sql
AS $$
  SELECT 'courses', count(*), coalesce(sum(hashtext("id"::text || '|' || "title" || '|' || "code" || '|' || "academicYear"::text || '|' || "semester"::text)), 0)::bigint FROM "courses"
  UNION ALL
  SELECT 'sections', count(*), coalesce(sum(hashtext("id"::text || '|' || "courseId"::text || '|' || "name")), 0)::bigint FROM "sections"
  UNION ALL
  SELECT 'section_teachers', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "teacherId"::text || '|' || "startsOn"::text || '|' || coalesce("endsOn"::text, '') || '|' || "accessClosed"::text)), 0)::bigint FROM "section_teachers"
  UNION ALL
  SELECT 'enrollments', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "learnerId"::text || '|' || "status"::text)), 0)::bigint FROM "enrollments"
  UNION ALL
  SELECT 'learners', count(*), coalesce(sum(hashtext("id"::text || '|' || "learnerCode")), 0)::bigint FROM "learner_profiles"
  UNION ALL
  SELECT 'attendance', count(*), coalesce(sum(hashtext("id"::text || '|' || coalesce("correctsRecordId"::text, '') || '|' || "clientEventId")), 0)::bigint FROM "attendance_records"
  UNION ALL
  SELECT 'sessions', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "startsAt"::text || '|' || "endsAt"::text || '|' || "status"::text)), 0)::bigint FROM "class_sessions"
  UNION ALL
  SELECT 'assignments', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "title" || '|' || "kind"::text)), 0)::bigint FROM "assignments"
  UNION ALL
  SELECT 'grades', count(*), coalesce(sum(hashtext("id"::text || '|' || "assignmentId"::text || '|' || "learnerId"::text || '|' || "points"::text)), 0)::bigint FROM "grade_entries"
  UNION ALL
  SELECT 'grade_versions', count(*), coalesce(sum(hashtext("id"::text || '|' || "gradeEntryId"::text || '|' || "points"::text)), 0)::bigint FROM "grade_entry_versions"
  UNION ALL
  SELECT 'submissions', count(*), coalesce(sum(hashtext("id"::text || '|' || "clientSubmissionId" || '|' || coalesce("storageKey", ''))), 0)::bigint FROM "submissions"
  UNION ALL
  SELECT 'resources', count(*), coalesce(sum(hashtext("id"::text || '|' || "courseId"::text || '|' || coalesce("sectionId"::text, '') || '|' || coalesce("storageKey", '') || '|' || coalesce("externalUrl", ''))), 0)::bigint FROM "resources"
  UNION ALL
  SELECT 'notes', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "learnerId"::text || '|' || "body")), 0)::bigint FROM "progress_notes"
  UNION ALL
  SELECT 'note_versions', count(*), coalesce(sum(hashtext("id"::text || '|' || "progressNoteId"::text || '|' || "body")), 0)::bigint FROM "progress_note_versions"
  UNION ALL
  SELECT 'handoffs', count(*), coalesce(sum(hashtext("id"::text || '|' || "sectionId"::text || '|' || "sourceKey" || '|' || "sectionNameSnapshot" || '|' || "courseTitleSnapshot")), 0)::bigint FROM "handoff_reports"
  UNION ALL
  SELECT 'audits', count(*), coalesce(sum(hashtext("id"::text || '|' || "action"::text || '|' || "entityType"::text || '|' || "entityId")), 0)::bigint FROM "audit_logs"
$$;

CREATE TEMP TABLE expand_before AS
SELECT * FROM expand_historical_fingerprint();

DO $$
DECLARE
  mismatched_resources integer;
BEGIN
  -- A section-limited resource whose section belongs to a different course
  -- cannot be attached without guessing. Stop instead.
  SELECT count(*) INTO mismatched_resources
  FROM "resources" AS resource
  JOIN "sections" AS section ON section."id" = resource."sectionId"
  WHERE resource."sectionId" IS NOT NULL
    AND section."courseId" IS DISTINCT FROM resource."courseId";
  IF mismatched_resources > 0 THEN
    RAISE EXCEPTION 'course offering expand aborted: % resources are restricted to a section outside their course', mismatched_resources;
  END IF;
END $$;

ALTER TABLE "sections" ADD COLUMN "centerId" UUID;

CREATE FUNCTION section_center_from_course() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  course_center uuid;
BEGIN
  SELECT "centerId" INTO course_center FROM "courses" WHERE "id" = NEW."courseId";
  IF course_center IS NULL THEN
    RAISE EXCEPTION 'section course is missing';
  END IF;
  IF NEW."centerId" IS NULL THEN
    NEW."centerId" := course_center;
  ELSIF NEW."centerId" IS DISTINCT FROM course_center THEN
    RAISE EXCEPTION 'section centre must match the course centre';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "sections_center_from_course"
BEFORE INSERT OR UPDATE ON "sections"
FOR EACH ROW EXECUTE FUNCTION section_center_from_course();

UPDATE "sections" AS section
SET "centerId" = course."centerId"
FROM "courses" AS course
WHERE course."id" = section."courseId"
  AND section."centerId" IS NULL;

DO $$
DECLARE
  missing_centres integer;
BEGIN
  SELECT count(*) INTO missing_centres FROM "sections" WHERE "centerId" IS NULL;
  IF missing_centres > 0 THEN
    RAISE EXCEPTION 'course offering expand aborted: % sections have no centre after copying the parent course', missing_centres;
  END IF;
END $$;

ALTER TABLE "sections" ALTER COLUMN "centerId" SET NOT NULL;

ALTER TABLE "sections"
  ADD CONSTRAINT "sections_centerId_fkey"
  FOREIGN KEY ("centerId") REFERENCES "centers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "sections_centerId_idx" ON "sections"("centerId");

CREATE TABLE "course_offerings" (
  "id" UUID NOT NULL,
  "sectionId" UUID NOT NULL,
  "courseId" UUID NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "legacySectionId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "course_offerings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_offerings_legacy_section_check" CHECK (
    "legacySectionId" IS NULL OR "legacySectionId" = "sectionId"
  )
);

CREATE UNIQUE INDEX "course_offerings_sectionId_courseId_key"
  ON "course_offerings"("sectionId", "courseId");

CREATE UNIQUE INDEX "course_offerings_legacySectionId_key"
  ON "course_offerings"("legacySectionId");

CREATE INDEX "course_offerings_courseId_idx" ON "course_offerings"("courseId");

CREATE INDEX "course_offerings_sectionId_active_idx"
  ON "course_offerings"("sectionId", "active");

ALTER TABLE "course_offerings"
  ADD CONSTRAINT "course_offerings_sectionId_fkey"
  FOREIGN KEY ("sectionId") REFERENCES "sections"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "course_offerings"
  ADD CONSTRAINT "course_offerings_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "courses"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION offering_same_centre() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "sections" AS section
    JOIN "courses" AS course ON course."id" = NEW."courseId"
    WHERE section."id" = NEW."sectionId"
      AND section."centerId" = course."centerId"
  ) THEN
    RAISE EXCEPTION 'offering section and course must belong to the same centre';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "course_offerings_same_centre"
BEFORE INSERT OR UPDATE ON "course_offerings"
FOR EACH ROW EXECUTE FUNCTION offering_same_centre();

INSERT INTO "course_offerings" (
  "id", "sectionId", "courseId", "active", "legacySectionId", "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(),
  section."id",
  section."courseId",
  true,
  section."id",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "sections" AS section;

DO $$
DECLARE
  section_count integer;
  offering_count integer;
  paired_count integer;
BEGIN
  SELECT count(*) INTO section_count FROM "sections";
  SELECT count(*) INTO offering_count FROM "course_offerings";
  SELECT count(*) INTO paired_count
  FROM "sections" AS section
  JOIN "course_offerings" AS offering
    ON offering."sectionId" = section."id"
   AND offering."courseId" = section."courseId"
   AND offering."legacySectionId" = section."id"
   AND offering."active" = true;
  IF section_count <> offering_count OR section_count <> paired_count THEN
    RAISE EXCEPTION 'course offering expand aborted: % sections, % offerings, % exact pairs', section_count, offering_count, paired_count;
  END IF;
END $$;

CREATE TABLE "offering_teachers" (
  "id" UUID NOT NULL,
  "offeringId" UUID NOT NULL,
  "teacherId" UUID NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE,
  "accessClosed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "offering_teachers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "offering_teachers_dates_check" CHECK (
    "endsOn" IS NULL OR "endsOn" >= "startsOn"
  )
);

CREATE UNIQUE INDEX "offering_teachers_offeringId_teacherId_startsOn_key"
  ON "offering_teachers"("offeringId", "teacherId", "startsOn");

CREATE UNIQUE INDEX "offering_teachers_one_open_assignment"
  ON "offering_teachers"("offeringId", "teacherId")
  WHERE "endsOn" IS NULL;

CREATE INDEX "offering_teachers_teacherId_endsOn_idx"
  ON "offering_teachers"("teacherId", "endsOn");

CREATE INDEX "offering_teachers_offeringId_endsOn_idx"
  ON "offering_teachers"("offeringId", "endsOn");

ALTER TABLE "offering_teachers"
  ADD CONSTRAINT "offering_teachers_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "offering_teachers"
  ADD CONSTRAINT "offering_teachers_teacherId_fkey"
  FOREIGN KEY ("teacherId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION offering_teacher_same_center() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "users" AS teacher
    JOIN "course_offerings" AS offering ON offering."id" = NEW."offeringId"
    JOIN "sections" AS section ON section."id" = offering."sectionId"
    WHERE teacher."id" = NEW."teacherId"
      AND teacher."role" = 'TEACHER'
      AND teacher."centerId" = section."centerId"
  ) THEN
    RAISE EXCEPTION 'offering teacher must be a teacher at the same centre';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "offering_teachers_same_center"
BEFORE INSERT OR UPDATE ON "offering_teachers"
FOR EACH ROW EXECUTE FUNCTION offering_teacher_same_center();

INSERT INTO "offering_teachers" (
  "id", "offeringId", "teacherId", "startsOn", "endsOn", "accessClosed", "createdAt", "updatedAt"
)
SELECT
  assignment."id",
  offering."id",
  assignment."teacherId",
  assignment."startsOn",
  assignment."endsOn",
  assignment."accessClosed",
  assignment."createdAt",
  assignment."updatedAt"
FROM "section_teachers" AS assignment
JOIN "course_offerings" AS offering ON offering."legacySectionId" = assignment."sectionId";

DO $$
DECLARE
  source_count integer;
  copy_count integer;
  mismatched integer;
BEGIN
  SELECT count(*) INTO source_count FROM "section_teachers";
  SELECT count(*) INTO copy_count FROM "offering_teachers";
  IF source_count <> copy_count THEN
    RAISE EXCEPTION 'course offering expand aborted: % section teachers and % offering teachers', source_count, copy_count;
  END IF;
  SELECT count(*) INTO mismatched
  FROM "section_teachers" AS source
  JOIN "offering_teachers" AS copy ON copy."id" = source."id"
  JOIN "course_offerings" AS offering ON offering."id" = copy."offeringId"
  WHERE copy."teacherId" IS DISTINCT FROM source."teacherId"
     OR copy."startsOn" IS DISTINCT FROM source."startsOn"
     OR copy."endsOn" IS DISTINCT FROM source."endsOn"
     OR copy."accessClosed" IS DISTINCT FROM source."accessClosed"
     OR offering."sectionId" IS DISTINCT FROM source."sectionId";
  IF mismatched > 0 THEN
    RAISE EXCEPTION 'course offering expand aborted: % teacher copies do not match the source assignment', mismatched;
  END IF;
END $$;

ALTER TABLE "class_sessions" ADD COLUMN "offeringId" UUID;
ALTER TABLE "assignments" ADD COLUMN "offeringId" UUID;
ALTER TABLE "progress_notes" ADD COLUMN "offeringId" UUID;
ALTER TABLE "handoff_reports" ADD COLUMN "offeringId" UUID;
ALTER TABLE "resources" ADD COLUMN "offeringId" UUID;

CREATE FUNCTION teaching_row_offering_matches_section() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  offering_count bigint;
  only_offering uuid;
BEGIN
  IF NEW."offeringId" IS NULL THEN
    SELECT count(*) INTO offering_count
    FROM "course_offerings"
    WHERE "sectionId" = NEW."sectionId";
    IF offering_count = 1 THEN
      SELECT "id" INTO only_offering
      FROM "course_offerings"
      WHERE "sectionId" = NEW."sectionId";
      NEW."offeringId" := only_offering;
    ELSIF offering_count > 1 THEN
      RAISE EXCEPTION '% offering is ambiguous for this section', TG_TABLE_NAME;
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "course_offerings" AS offering
    WHERE offering."id" = NEW."offeringId"
      AND offering."sectionId" = NEW."sectionId"
  ) THEN
    RAISE EXCEPTION '% offering must belong to its section', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "class_sessions_offering_section"
BEFORE INSERT OR UPDATE ON "class_sessions"
FOR EACH ROW EXECUTE FUNCTION teaching_row_offering_matches_section();

CREATE TRIGGER "assignments_offering_section"
BEFORE INSERT OR UPDATE ON "assignments"
FOR EACH ROW EXECUTE FUNCTION teaching_row_offering_matches_section();

CREATE TRIGGER "progress_notes_offering_section"
BEFORE INSERT OR UPDATE ON "progress_notes"
FOR EACH ROW EXECUTE FUNCTION teaching_row_offering_matches_section();

CREATE TRIGGER "handoff_reports_offering_section"
BEFORE INSERT OR UPDATE ON "handoff_reports"
FOR EACH ROW EXECUTE FUNCTION teaching_row_offering_matches_section();

CREATE FUNCTION resource_offering_matches() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  offering_count bigint;
  only_offering uuid;
BEGIN
  IF NEW."sectionId" IS NULL THEN
    IF NEW."offeringId" IS NOT NULL THEN
      RAISE EXCEPTION 'a course-wide resource cannot be tied to one offering';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."offeringId" IS NULL THEN
    SELECT count(*) INTO offering_count
    FROM "course_offerings"
    WHERE "sectionId" = NEW."sectionId"
      AND "courseId" = NEW."courseId";
    IF offering_count = 1 THEN
      SELECT "id" INTO only_offering
      FROM "course_offerings"
      WHERE "sectionId" = NEW."sectionId"
        AND "courseId" = NEW."courseId";
      NEW."offeringId" := only_offering;
    ELSIF offering_count > 1 THEN
      RAISE EXCEPTION 'resource offering is ambiguous for this section and course';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "course_offerings" AS offering
    WHERE offering."id" = NEW."offeringId"
      AND offering."sectionId" = NEW."sectionId"
      AND offering."courseId" = NEW."courseId"
  ) THEN
    RAISE EXCEPTION 'restricted resource offering must match its course and section';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "resources_offering_course"
BEFORE INSERT OR UPDATE ON "resources"
FOR EACH ROW EXECUTE FUNCTION resource_offering_matches();

UPDATE "class_sessions" AS meeting
SET "offeringId" = offering."id"
FROM "course_offerings" AS offering
WHERE offering."sectionId" = meeting."sectionId"
  AND meeting."offeringId" IS NULL;

UPDATE "assignments" AS task
SET "offeringId" = offering."id"
FROM "course_offerings" AS offering
WHERE offering."sectionId" = task."sectionId"
  AND task."offeringId" IS NULL;

UPDATE "progress_notes" AS note
SET "offeringId" = offering."id"
FROM "course_offerings" AS offering
WHERE offering."sectionId" = note."sectionId"
  AND note."offeringId" IS NULL;

UPDATE "handoff_reports" AS report
SET "offeringId" = offering."id"
FROM "course_offerings" AS offering
WHERE offering."sectionId" = report."sectionId"
  AND report."offeringId" IS NULL;

UPDATE "resources" AS resource
SET "offeringId" = offering."id"
FROM "course_offerings" AS offering
WHERE resource."sectionId" IS NOT NULL
  AND offering."sectionId" = resource."sectionId"
  AND offering."courseId" = resource."courseId"
  AND resource."offeringId" IS NULL;

DO $$
DECLARE
  missing_sessions integer;
  missing_tasks integer;
  missing_notes integer;
  missing_reports integer;
  missing_restricted integer;
  leaked_shared integer;
  wrong_session integer;
  wrong_task integer;
  wrong_note integer;
  wrong_report integer;
  wrong_resource integer;
BEGIN
  SELECT count(*) INTO missing_sessions FROM "class_sessions" WHERE "offeringId" IS NULL;
  SELECT count(*) INTO missing_tasks FROM "assignments" WHERE "offeringId" IS NULL;
  SELECT count(*) INTO missing_notes FROM "progress_notes" WHERE "offeringId" IS NULL;
  SELECT count(*) INTO missing_reports FROM "handoff_reports" WHERE "offeringId" IS NULL;
  SELECT count(*) INTO missing_restricted FROM "resources" WHERE "sectionId" IS NOT NULL AND "offeringId" IS NULL;
  SELECT count(*) INTO leaked_shared FROM "resources" WHERE "sectionId" IS NULL AND "offeringId" IS NOT NULL;
  IF missing_sessions > 0 OR missing_tasks > 0 OR missing_notes > 0 OR missing_reports > 0
     OR missing_restricted > 0 OR leaked_shared > 0 THEN
    RAISE EXCEPTION 'course offering expand aborted: missing session %, task %, note %, handoff %, restricted resource %, course-wide resource tied to an offering %',
      missing_sessions, missing_tasks, missing_notes, missing_reports, missing_restricted, leaked_shared;
  END IF;

  SELECT count(*) INTO wrong_session
  FROM "class_sessions" AS meeting
  JOIN "course_offerings" AS offering ON offering."id" = meeting."offeringId"
  WHERE offering."sectionId" IS DISTINCT FROM meeting."sectionId";
  SELECT count(*) INTO wrong_task
  FROM "assignments" AS task
  JOIN "course_offerings" AS offering ON offering."id" = task."offeringId"
  WHERE offering."sectionId" IS DISTINCT FROM task."sectionId";
  SELECT count(*) INTO wrong_note
  FROM "progress_notes" AS note
  JOIN "course_offerings" AS offering ON offering."id" = note."offeringId"
  WHERE offering."sectionId" IS DISTINCT FROM note."sectionId";
  SELECT count(*) INTO wrong_report
  FROM "handoff_reports" AS report
  JOIN "course_offerings" AS offering ON offering."id" = report."offeringId"
  WHERE offering."sectionId" IS DISTINCT FROM report."sectionId";
  SELECT count(*) INTO wrong_resource
  FROM "resources" AS resource
  JOIN "course_offerings" AS offering ON offering."id" = resource."offeringId"
  WHERE offering."sectionId" IS DISTINCT FROM resource."sectionId"
     OR offering."courseId" IS DISTINCT FROM resource."courseId";
  IF wrong_session > 0 OR wrong_task > 0 OR wrong_note > 0 OR wrong_report > 0 OR wrong_resource > 0 THEN
    RAISE EXCEPTION 'course offering expand aborted: mismatched session %, task %, note %, handoff %, resource %',
      wrong_session, wrong_task, wrong_note, wrong_report, wrong_resource;
  END IF;
END $$;

ALTER TABLE "class_sessions"
  ADD CONSTRAINT "class_sessions_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "assignments"
  ADD CONSTRAINT "assignments_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "progress_notes"
  ADD CONSTRAINT "progress_notes_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "handoff_reports"
  ADD CONSTRAINT "handoff_reports_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "resources"
  ADD CONSTRAINT "resources_offeringId_fkey"
  FOREIGN KEY ("offeringId") REFERENCES "course_offerings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "class_sessions_offeringId_idx" ON "class_sessions"("offeringId");
CREATE INDEX "assignments_offeringId_idx" ON "assignments"("offeringId");
CREATE INDEX "progress_notes_offeringId_idx" ON "progress_notes"("offeringId");
CREATE INDEX "handoff_reports_offeringId_idx" ON "handoff_reports"("offeringId");
CREATE INDEX "resources_offeringId_idx" ON "resources"("offeringId");

-- Later section inserts from the current app still name a course. Create the
-- one offering for that course so the group does not silently lose its subject.
CREATE FUNCTION section_create_offering() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "course_offerings" (
    "id", "sectionId", "courseId", "active", "legacySectionId", "createdAt", "updatedAt"
  )
  SELECT gen_random_uuid(), NEW."id", NEW."courseId", true, NEW."id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  WHERE NOT EXISTS (
    SELECT 1 FROM "course_offerings" AS existing
    WHERE existing."sectionId" = NEW."id"
      AND existing."courseId" = NEW."courseId"
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER "sections_create_offering"
AFTER INSERT ON "sections"
FOR EACH ROW EXECUTE FUNCTION section_create_offering();

-- Removing a section in a reseed or a test happens only after its meetings and
-- notes are gone. These child rows exist only because of that section.
CREATE FUNCTION section_remove_offerings() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "offering_teachers"
  WHERE "offeringId" IN (
    SELECT "id" FROM "course_offerings" WHERE "sectionId" = OLD."id"
  );
  DELETE FROM "course_offerings" WHERE "sectionId" = OLD."id";
  RETURN OLD;
END;
$$;

CREATE TRIGGER "sections_remove_offerings"
BEFORE DELETE ON "sections"
FOR EACH ROW EXECUTE FUNCTION section_remove_offerings();

-- Keep offering teachers aligned while the current app still writes SectionTeacher.
-- A section with more than one offering cannot be mirrored without guessing.
CREATE FUNCTION offering_teacher_mirror() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  offering_count bigint;
  only_offering uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "offering_teachers" WHERE "id" = OLD."id";
    RETURN OLD;
  END IF;

  UPDATE "offering_teachers"
  SET "teacherId" = NEW."teacherId",
      "startsOn" = NEW."startsOn",
      "endsOn" = NEW."endsOn",
      "accessClosed" = NEW."accessClosed",
      "updatedAt" = CURRENT_TIMESTAMP
  WHERE "id" = NEW."id";
  IF FOUND THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO offering_count
  FROM "course_offerings"
  WHERE "sectionId" = NEW."sectionId";
  IF offering_count = 1 THEN
    SELECT "id" INTO only_offering
    FROM "course_offerings"
    WHERE "sectionId" = NEW."sectionId";
    INSERT INTO "offering_teachers" (
      "id", "offeringId", "teacherId", "startsOn", "endsOn", "accessClosed", "createdAt", "updatedAt"
    ) VALUES (
      NEW."id",
      only_offering,
      NEW."teacherId",
      NEW."startsOn",
      NEW."endsOn",
      NEW."accessClosed",
      COALESCE(NEW."createdAt", CURRENT_TIMESTAMP),
      COALESCE(NEW."updatedAt", CURRENT_TIMESTAMP)
    );
    RETURN NEW;
  END IF;
  IF offering_count = 0 THEN
    RAISE EXCEPTION 'section has no offering for this teacher assignment';
  END IF;
  RAISE EXCEPTION 'teacher assignment is ambiguous for this section';
END;
$$;

CREATE TRIGGER "section_teachers_mirror_offering"
AFTER INSERT OR UPDATE OR DELETE ON "section_teachers"
FOR EACH ROW EXECUTE FUNCTION offering_teacher_mirror();

CREATE TEMP TABLE expand_after AS
SELECT * FROM expand_historical_fingerprint();

DO $$
DECLARE
  drifted text;
BEGIN
  SELECT string_agg(before_row.label, ', ' ORDER BY before_row.label) INTO drifted
  FROM expand_before AS before_row
  JOIN expand_after AS after_row USING (label)
  WHERE before_row.row_count <> after_row.row_count
     OR before_row.fingerprint <> after_row.fingerprint;
  IF drifted IS NOT NULL THEN
    RAISE EXCEPTION 'course offering expand changed historical rows: %', drifted;
  END IF;
  IF (SELECT count(*) FROM expand_before) <> (SELECT count(*) FROM expand_after) THEN
    RAISE EXCEPTION 'course offering expand fingerprint labels do not match';
  END IF;
END $$;

DROP FUNCTION expand_historical_fingerprint();
