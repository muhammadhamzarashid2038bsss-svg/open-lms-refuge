import type { RoleName } from "@/lib/auth/permissions";
import type { MessageKey } from "./messages-en";

const NAV: Record<RoleName, Record<string, MessageKey>> = {
  STUDENT: {
    home: "nav.student.home",
    sections: "nav.student.sections",
    homework: "nav.student.homework",
    phone: "nav.student.phone",
  },
  TEACHER: {
    home: "nav.teacher.home",
    sections: "nav.teacher.sections",
    attendance: "nav.teacher.attendance",
    gradebook: "nav.teacher.gradebook",
    spreadsheet: "nav.teacher.spreadsheet",
    materials: "nav.teacher.materials",
    records: "nav.teacher.records",
    conflicts: "nav.teacher.conflicts",
    handoff: "nav.teacher.handoff",
    phone: "nav.teacher.phone",
  },
  CENTER_DIRECTOR: {
    home: "nav.director.home",
    sections: "nav.director.sections",
    offerings: "nav.director.offerings",
    people: "nav.director.people",
    "check-ins": "nav.director.check-ins",
    performance: "nav.director.performance",
    notes: "nav.director.notes",
    handoff: "nav.director.handoff",
    audit: "nav.director.audit",
    export: "nav.director.export",
    spreadsheet: "nav.director.spreadsheet",
    "skill-tags": "nav.director.skill-tags",
    courses: "nav.director.courses",
    timetable: "nav.director.timetable",
  },
  ADMIN: {
    home: "nav.admin.home",
    accounts: "nav.admin.accounts",
    sections: "nav.admin.sections",
    groups: "nav.admin.groups",
    courses: "nav.admin.courses",
    offerings: "nav.admin.offerings",
    timetable: "nav.admin.timetable",
    audit: "nav.admin.audit",
    export: "nav.admin.export",
  },
  PARENT: {
    home: "nav.parent.home",
    children: "nav.parent.children",
    phone: "nav.parent.phone",
  },
};

const MENU: Record<RoleName, MessageKey | null> = {
  STUDENT: null,
  TEACHER: "nav.teacher.menu",
  CENTER_DIRECTOR: "nav.director.menu",
  ADMIN: "nav.admin.menu",
  PARENT: null,
};

const ROLE: Record<RoleName, MessageKey> = {
  STUDENT: "role.STUDENT",
  TEACHER: "role.TEACHER",
  CENTER_DIRECTOR: "role.CENTER_DIRECTOR",
  ADMIN: "role.ADMIN",
  PARENT: "role.PARENT",
};

export function navMessageKey(role: RoleName, id: string): MessageKey | null {
  return NAV[role][id] ?? null;
}

export function menuMessageKey(role: RoleName): MessageKey | null {
  return MENU[role];
}

export function roleMessageKey(role: RoleName): MessageKey {
  return ROLE[role];
}
