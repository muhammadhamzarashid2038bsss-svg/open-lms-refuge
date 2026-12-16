// Least privilege for a learning center (SYS-1).
// Learners see their own records and the materials for offerings they attend.
// Teachers see the course offerings assigned to them now, not every subject
// taught to the same learner group. Directors see their own center, including
// the optional phone number. Admins manage accounts and the catalogue. They
// do not get a back door into grades or notes. A switched-off account cannot
// do any of this, even if an old cookie remains.

export const ROLES = ["STUDENT", "TEACHER", "CENTER_DIRECTOR", "ADMIN", "PARENT"] as const;
export type RoleName = (typeof ROLES)[number];

export type Actor = {
  id: string;
  role: RoleName;
  centerId: string;
  active: boolean;
  displayName: string;
  learnerId: string | null;
  /// Sections of the offerings this teacher is assigned to now. Not a second
  /// permission to every subject in that group.
  assignedSectionIds: string[];
  /// Offerings this teacher may teach now. Dates and accessClosed are already applied.
  assignedOfferingIds: string[];
  enrolledSectionIds: string[];
  /// Active offerings of the sections this learner attends.
  enrolledOfferingIds: string[];
};

export type LearnerScope = {
  id: string;
  userId: string;
  centerId: string;
  sectionIds: string[];
};

export type SectionScope = {
  id: string;
  centerId: string;
};

export type ResourceScope = {
  id: string;
  centerId: string;
  sectionId: string | null;
  courseSectionIds: string[];
  /// Set when the material belongs to one offering.
  offeringId?: string | null;
  /// Offerings of the resource's course. Used for a course-wide file, which has
  /// neither a section nor an offering. It must not open a section-only file.
  courseOfferingIds?: string[];
  /// A file with a section and no offering. True only when that section's stored
  /// course is this file's course, or the section has exactly one active offering
  /// of this file's course. Missing or false keeps the file closed for a learner.
  legacyCourseMatch?: boolean;
  /// The same old group file, for a teacher. True only when that teacher is
  /// assigned to the active offering of this file's course on this exact group.
  /// Missing or false keeps the file closed.
  legacyTeacherMatch?: boolean;
};

/// A section-only file left over from before offerings. The section's own course
/// is a match. Otherwise exactly one active offering of this file's course on
/// that section is a match. Zero or several means we do not guess.
export function legacySectionCourseMatch(input: {
  resourceCourseId: string;
  sectionCourseId: string | null;
  matchingActiveOfferingCount: number;
}): boolean {
  if (input.sectionCourseId !== null && input.sectionCourseId === input.resourceCourseId) return true;
  return input.matchingActiveOfferingCount === 1;
}

/// courseOfferings must belong to this file's course. A learner only reaches
/// this when the file names a section and no offering.
export function legacyMatchForLearner(input: {
  sectionId: string | null;
  offeringId: string | null;
  resourceCourseId: string;
  sectionCourseId: string | null;
  courseOfferings: { sectionId: string; active: boolean }[];
}): boolean | undefined {
  if (input.offeringId || !input.sectionId) return undefined;
  const matchingActiveOfferingCount = input.courseOfferings.filter(
    (offering) => offering.active && offering.sectionId === input.sectionId,
  ).length;
  return legacySectionCourseMatch({
    resourceCourseId: input.resourceCourseId,
    sectionCourseId: input.sectionCourseId,
    matchingActiveOfferingCount,
  });
}

/// courseOfferings must belong to this file's course. A teacher reaches this
/// only for a file that names a group and no offering. The assigned offering
/// must be that course on that same group, and it must still be active.
export function legacyMatchForTeacher(input: {
  sectionId: string | null;
  offeringId: string | null;
  courseOfferings: { id: string; sectionId: string; active: boolean }[];
  assignedOfferingIds: string[];
}): boolean | undefined {
  if (input.offeringId || !input.sectionId) return undefined;
  return input.courseOfferings.some(
    (offering) =>
      offering.active && offering.sectionId === input.sectionId && input.assignedOfferingIds.includes(offering.id),
  );
}

export type AccountScope = {
  id: string;
  role: RoleName;
  centerId: string;
};

function activeActor(actor: Actor): boolean {
  return actor.active;
}

function sharesCenter(actor: Actor, centerId: string): boolean {
  return actor.centerId === centerId;
}

function teacherHasSection(actor: Actor, sectionId: string): boolean {
  return actor.role === "TEACHER" && actor.assignedSectionIds.includes(sectionId);
}

function learnerHasSection(actor: Actor, sectionId: string): boolean {
  return actor.role === "STUDENT" && actor.enrolledSectionIds.includes(sectionId);
}

export function homeForRole(role: RoleName): string {
  switch (role) {
    case "STUDENT":
      return "/student";
    case "TEACHER":
      return "/teacher";
    case "CENTER_DIRECTOR":
      return "/director";
    case "ADMIN":
      return "/admin";
    case "PARENT":
      return "/parent";
  }
}

export function canReadLearner(actor: Actor, learner: LearnerScope): boolean {
  if (!activeActor(actor) || !sharesCenter(actor, learner.centerId)) return false;
  if (actor.role === "PARENT") return false;
  if (actor.role === "STUDENT") return actor.learnerId === learner.id;
  if (actor.role === "TEACHER") {
    return learner.sectionIds.some((sectionId) => teacherHasSection(actor, sectionId));
  }
  if (actor.role === "CENTER_DIRECTOR") return true;
  return false;
}

export function canReadSection(actor: Actor, section: SectionScope): boolean {
  if (!activeActor(actor) || !sharesCenter(actor, section.centerId)) return false;
  if (actor.role === "PARENT") return false;
  if (actor.role === "STUDENT") return learnerHasSection(actor, section.id);
  if (actor.role === "TEACHER") return teacherHasSection(actor, section.id);
  if (actor.role === "CENTER_DIRECTOR") return true;
  return false;
}

// LMS-7 reads performance on the server. A learner can open a section timetable,
// but Day 11 does not give learners this dashboard. Admins manage accounts and
// do not receive a back door into grades. Hiding a link is not the check.
export function canViewPerformance(actor: Actor, section: SectionScope): boolean {
  if (!activeActor(actor) || !sharesCenter(actor, section.centerId)) return false;
  if (actor.role === "TEACHER") return teacherHasSection(actor, section.id);
  if (actor.role === "CENTER_DIRECTOR") return true;
  return false;
}

function sharesOffering(ids: string[], offeringIds: string[] | undefined): boolean {
  if (!offeringIds || offeringIds.length === 0) return false;
  return offeringIds.some((offeringId) => ids.includes(offeringId));
}

export function canReadResource(actor: Actor, resource: ResourceScope): boolean {
  if (!activeActor(actor)) return false;
  // An administrator can read a file or reading list that belongs to the whole
  // subject. A resource tied to one learner group, or to one offering, stays
  // with the director and the people assigned to that group. This does not
  // open grades or private notes.
  if (actor.role === "ADMIN") {
    return resource.centerId.length > 0 && !resource.sectionId && !resource.offeringId;
  }
  if (!sharesCenter(actor, resource.centerId)) return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (resource.offeringId) {
    if (actor.role === "STUDENT") return actor.enrolledOfferingIds.includes(resource.offeringId);
    if (actor.role === "TEACHER") return actor.assignedOfferingIds.includes(resource.offeringId);
    return false;
  }
  // A section-only file is not course-wide. Another group studying the same
  // course must not receive it, and a missing course match stays closed.
  if (actor.role === "STUDENT" && resource.sectionId) {
    if (!learnerHasSection(actor, resource.sectionId)) return false;
    return resource.legacyCourseMatch === true;
  }
  // A teacher of the same course in another group does not receive the file.
  // The assignment has to be the active offering of this course on this group.
  if (actor.role === "TEACHER" && resource.sectionId) {
    if (!teacherHasSection(actor, resource.sectionId)) return false;
    return resource.legacyTeacherMatch === true;
  }
  // Course-wide files have no group. A person assigned to one active offering
  // of that course can read them. This list must not open a group file.
  if (!resource.sectionId && resource.courseOfferingIds) {
    if (actor.role === "STUDENT") return sharesOffering(actor.enrolledOfferingIds, resource.courseOfferingIds);
    if (actor.role === "TEACHER") return sharesOffering(actor.assignedOfferingIds, resource.courseOfferingIds);
    return false;
  }
  const sectionIds = resource.sectionId ? [resource.sectionId] : resource.courseSectionIds;
  if (actor.role === "STUDENT") return sectionIds.some((sectionId) => learnerHasSection(actor, sectionId));
  if (actor.role === "TEACHER") return sectionIds.some((sectionId) => teacherHasSection(actor, sectionId));
  return false;
}

/// Creating a course, a learner group, or an offering is catalogue work.
/// Directors do it for their own centre. Administrators do it for the centres
/// they already administer. Teachers do not.
export function canManageCourse(actor: Actor, centerId: string): boolean {
  if (!activeActor(actor) || centerId.length === 0) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, centerId);
}

export function canBrowseCourses(actor: Actor): boolean {
  if (!activeActor(actor)) return false;
  return actor.role === "ADMIN" || actor.role === "CENTER_DIRECTOR" || actor.role === "TEACHER";
}

// Teachers edit the timetable only for sections they are assigned to now.
// Directors cover every section in their center. Learners can look, not edit.
export function canManageTimetable(actor: Actor, section: SectionScope): boolean {
  if (!canReadSection(actor, section)) return false;
  return actor.role === "TEACHER" || actor.role === "CENTER_DIRECTOR";
}

// Kiosk attendance is a teaching task for the section the staff member can
// manage now. Learners can see the timetable. They cannot write marks.
// Admins have no teaching role, so they cannot either.
export function canRecordAttendance(actor: Actor, section: SectionScope): boolean {
  return canManageTimetable(actor, section);
}

// Grades and progress notes belong to the teacher assigned to that section now.
// A director, an admin, or a learner is not given this job only because they
// can sign in. Conflict review uses the same rule.
export function canEditAssignedRecords(
  actor: Actor,
  section: SectionScope,
  offeringId?: string | null,
): boolean {
  if (!activeActor(actor) || actor.role !== "TEACHER") return false;
  if (!sharesCenter(actor, section.centerId)) return false;
  if (offeringId) return actor.assignedOfferingIds.includes(offeringId);
  if (offeringId === null) return false;
  return teacherHasSection(actor, section.id);
}

/// Operational spreadsheets name real learners. They use the same read rule as
/// a progress note: the teacher assigned to that subject now, or the director
/// of that centre. An administrator does not gain a back door into rosters,
/// attendance, or marks. A donor export is a different check and stays separate.
/// A closed subject stays available to the director, because the records still
/// belong to the centre. A teacher loses it when the assignment is no longer active.
export function canExportSpreadsheet(
  actor: Actor,
  offering: { id: string; centerId: string; active: boolean },
): boolean {
  if (!canOpenSpreadsheetTools(actor) || offering.id.length === 0 || offering.centerId.length === 0) return false;
  if (!sharesCenter(actor, offering.centerId)) return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  return offering.active && actor.assignedOfferingIds.includes(offering.id);
}

export function canOpenSpreadsheetTools(actor: Actor): boolean {
  return activeActor(actor) && (actor.role === "TEACHER" || actor.role === "CENTER_DIRECTOR");
}

// Reading a progress note is separate from editing one. The assigned teacher
// and the center director can read. A director does not gain the edit or
// conflict-resolution job through this check. Admins and learners do not.
export function canViewProgressNote(
  actor: Actor,
  note: { centerId: string; sectionId: string; offeringId?: string | null },
): boolean {
  if (!activeActor(actor) || !sharesCenter(actor, note.centerId)) return false;
  if (actor.role === "PARENT") return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (actor.role === "TEACHER") {
    if (note.offeringId) return actor.assignedOfferingIds.includes(note.offeringId);
    if (note.offeringId === null) return false;
    return teacherHasSection(actor, note.sectionId);
  }
  return false;
}

/// The incoming teacher sees a pack only when it names one offering they still
/// teach. An older pack with no offering is section-wide and is not guessed.
/// A director sees the centre. An admin does not receive note text through a handoff.
export function canViewHandoff(
  actor: Actor,
  report: { centerId: string; sectionId: string; assignedToId: string; offeringId?: string | null },
): boolean {
  if (!activeActor(actor) || !sharesCenter(actor, report.centerId)) return false;
  if (actor.role === "PARENT") return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (actor.role === "TEACHER") {
    if (!report.offeringId || !actor.assignedOfferingIds.includes(report.offeringId)) return false;
    return actor.id === report.assignedToId && teacherHasSection(actor, report.sectionId);
  }
  return false;
}

/// Directors and administrators change who teaches a subject. Admins manage any
/// centre. A director manages only their own. Teaching rows live on the offering.
export function canReassignSection(actor: Actor, section: SectionScope): boolean {
  if (!activeActor(actor)) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, section.centerId);
}

/// Directors see their center. Admins already manage accounts across centers,
/// so the audit screen follows that same scope. Teachers and learners do not.
export function canViewAuditLog(actor: Actor): boolean {
  return activeActor(actor) && (actor.role === "ADMIN" || actor.role === "CENTER_DIRECTOR");
}

// FEAT-4. Donor exports name no learner, but they still describe a real center.
// A director can export only their own center. An admin can export a center
// because account administration already spans centers. Teachers and learners
// cannot. A switched-off account cannot. The export module checks this again
// before it builds a file. Hiding a button is not the check.
export function canExportCenter(actor: Actor, centerId: string): boolean {
  if (!activeActor(actor) || centerId.length === 0) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, centerId);
}

// The director keeps the center's short skill-tag list. Teachers only choose
// from tags that are still active.
export function canManageSkillTags(actor: Actor, centerId: string): boolean {
  return activeActor(actor) && actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, centerId);
}

// Risk flags name a learner and suggest a check-in. Admins manage accounts and
// do not receive that list. Teachers and learners do not run the score.
// Hiding the button is not the check. The server uses this on every action.
export function canViewRiskSuggestions(actor: Actor): boolean {
  if (actor.role === "PARENT") return false;
  return activeActor(actor) && actor.role === "CENTER_DIRECTOR";
}

export function canManageCenterRisk(actor: Actor, centerId: string): boolean {
  return canViewRiskSuggestions(actor) && sharesCenter(actor, centerId);
}

export function canManageResource(actor: Actor, resource: ResourceScope): boolean {
  if (!activeActor(actor)) return false;
  // An administrator can add a file or a reading list for the whole subject.
  // A file tied to one group stays with the director and the assigned teacher.
  if (actor.role === "ADMIN") {
    return resource.centerId.length > 0 && !resource.sectionId && !resource.offeringId;
  }
  if (!sharesCenter(actor, resource.centerId)) return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (actor.role !== "TEACHER") return false;
  if (resource.offeringId) return actor.assignedOfferingIds.includes(resource.offeringId);
  if (!resource.sectionId && resource.courseOfferingIds) {
    return sharesOffering(actor.assignedOfferingIds, resource.courseOfferingIds);
  }
  const sectionIds = resource.sectionId ? [resource.sectionId] : resource.courseSectionIds;
  return sectionIds.some((sectionId) => teacherHasSection(actor, sectionId));
}

// The course page knows every section, but a teacher may only add a file to a
// class they are assigned to now. A director covers the centre. Whole-course
// material is a separate choice: it is shared with every enrolled section,
// and canManageResource allows it when the teacher already teaches one of them.
export function sectionsForMaterialUpload<T extends { id: string }>(actor: Actor, sections: T[]): T[] {
  if (!activeActor(actor)) return [];
  if (actor.role === "ADMIN") return [];
  if (actor.role === "CENTER_DIRECTOR") return sections;
  if (actor.role !== "TEACHER") return [];
  const assigned = new Set(actor.assignedSectionIds);
  return sections.filter((section) => assigned.has(section.id));
}

// The optional phone is director-only and is never exported (SYS-2).
export function canReadContact(actor: Actor, learner: LearnerScope): boolean {
  return activeActor(actor) && actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, learner.centerId);
}

export function canListAccounts(actor: Actor, centerId: string): boolean {
  if (!activeActor(actor)) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "CENTER_DIRECTOR" && sharesCenter(actor, centerId);
}

export function canResetPin(actor: Actor, learner: LearnerScope): boolean {
  if (!activeActor(actor)) return false;
  if (actor.role === "ADMIN") return true;
  if (!sharesCenter(actor, learner.centerId)) return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (actor.role === "TEACHER") {
    return learner.sectionIds.some((sectionId) => teacherHasSection(actor, sectionId));
  }
  return false;
}

export function canResetPassword(actor: Actor, target: AccountScope): boolean {
  if (!activeActor(actor)) return false;
  if (target.role === "STUDENT") return false;
  if (actor.role === "ADMIN") return true;
  return (
    actor.role === "CENTER_DIRECTOR" &&
    sharesCenter(actor, target.centerId) &&
    target.role !== "ADMIN"
  );
}

export function canSetActive(actor: Actor, target: AccountScope): boolean {
  if (!activeActor(actor) || actor.id === target.id) return false;
  if (actor.role === "ADMIN") return true;
  return (
    actor.role === "CENTER_DIRECTOR" &&
    sharesCenter(actor, target.centerId) &&
    target.role !== "ADMIN"
  );
}

export function canReleaseDevice(actor: Actor, locked: AccountScope, learnerSections: string[]): boolean {
  if (!activeActor(actor)) return false;
  if (actor.role === "ADMIN") return true;
  if (!sharesCenter(actor, locked.centerId)) return false;
  if (actor.role === "CENTER_DIRECTOR") return true;
  if (actor.role === "TEACHER" && locked.role === "STUDENT") {
    return learnerSections.some((sectionId) => teacherHasSection(actor, sectionId));
  }
  return false;
}

export function canManageGuardians(actor: Actor): boolean {
  return activeActor(actor) && actor.role === "CENTER_DIRECTOR";
}

export function canOpenParentHome(actor: Actor): boolean {
  return activeActor(actor) && actor.role === "PARENT";
}

export function pageGuard(
  actor: Actor | null,
  role: RoleName,
): { ok: true } | { ok: false; redirectTo: string } {
  if (!actor) return { ok: false, redirectTo: "/" };
  if (actor.role !== role) return { ok: false, redirectTo: homeForRole(actor.role) };
  return { ok: true };
}
