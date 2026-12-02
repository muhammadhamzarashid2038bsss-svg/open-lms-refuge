-- A material for one group used to require Section.courseId to equal the
-- material's course. A learner group can now exist before any subject is
-- linked, and the subject relationship lives on the course offering.
-- This replaces the check only. It does not update or delete stored materials.
CREATE OR REPLACE FUNCTION resource_section_same_course() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."sectionId" IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM sections
    WHERE id = NEW."sectionId" AND "courseId" IS NOT NULL AND "courseId" = NEW."courseId"
  ) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM course_offerings
    WHERE "sectionId" = NEW."sectionId" AND "courseId" = NEW."courseId"
  ) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'resource section must belong to the resource course';
END;
$$;
