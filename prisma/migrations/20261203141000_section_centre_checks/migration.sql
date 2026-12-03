-- Learner groups can exist before a subject is linked, so section.courseId may
-- be empty. These checks used to reach the centre through that course. The
-- section already stores its own centre, and that value is kept equal to the
-- course centre whenever a course is still attached. The rule is unchanged:
-- the learner, the teacher, the phone, and the person recording attendance
-- must belong to the group's centre.

CREATE OR REPLACE FUNCTION enrollment_same_center() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "learner_profiles" AS learner
    JOIN "sections" AS section ON section."id" = NEW."sectionId"
    WHERE learner."id" = NEW."learnerId"
      AND learner."centerId" = section."centerId"
  ) THEN
    RAISE EXCEPTION 'learner and section must belong to the same center';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION section_teacher_same_center() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "users" AS teacher
    JOIN "sections" AS section ON section."id" = NEW."sectionId"
    WHERE teacher."id" = NEW."teacherId"
      AND teacher."role" = 'TEACHER'
      AND teacher."centerId" = section."centerId"
  ) THEN
    RAISE EXCEPTION 'section teacher must be a teacher at the same center';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION attendance_matches_enrollment() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "class_sessions" AS sess
    JOIN "enrollments" AS enrollment
      ON enrollment."sectionId" = sess."sectionId"
     AND enrollment."learnerId" = NEW."learnerId"
    JOIN "learner_profiles" AS learner ON learner."id" = NEW."learnerId"
    JOIN "sections" AS section ON section."id" = sess."sectionId"
    JOIN "devices" AS device ON device."id" = NEW."deviceId"
    JOIN "users" AS recorder ON recorder."id" = NEW."recordedById"
    WHERE sess."id" = NEW."sessionId"
      AND learner."centerId" = section."centerId"
      AND device."centerId" = section."centerId"
      AND recorder."centerId" = section."centerId"
      AND recorder."role" IN ('TEACHER', 'CENTER_DIRECTOR')
  ) THEN
    RAISE EXCEPTION 'attendance must be for an enrolled learner, recorded by staff at the same center';
  END IF;
  RETURN NEW;
END;
$$;
