-- A learner group is not a subject. Section.courseId stays for groups that
-- were created under one course, but a director can now create a group before
-- any subject is linked. The old trigger would invent an offering for whatever
-- course the row named. A group with no course must not gain an offering, and
-- it must name its centre itself because there is no parent course to copy.

ALTER TABLE "sections" ALTER COLUMN "courseId" DROP NOT NULL;

CREATE OR REPLACE FUNCTION section_center_from_course() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  course_center uuid;
BEGIN
  IF NEW."courseId" IS NULL THEN
    IF NEW."centerId" IS NULL THEN
      RAISE EXCEPTION 'section centre is required when the group has no course';
    END IF;
    RETURN NEW;
  END IF;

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

CREATE OR REPLACE FUNCTION section_create_offering() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."courseId" IS NULL THEN
    RETURN NEW;
  END IF;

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

-- Two course-backed groups may share a name when they belong to different
-- subjects. Two groups with no subject in the same centre may not.
CREATE UNIQUE INDEX "sections_center_name_without_course"
  ON "sections" ("centerId", "name")
  WHERE "courseId" IS NULL;
