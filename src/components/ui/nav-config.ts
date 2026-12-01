// One menu for the new shell. The hrefs come from the live menu so this
// shell cannot name a route the app does not already use. Icons are added
// here only. The signed-in pages still use lib/navigation.ts directly.

import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  HeartHandshake,
  House,
  Library,
  NotebookPen,
  PenLine,
  Scale,
  ScrollText,
  Smartphone,
  Tags,
  TrendingUp,
  Users,
} from "lucide-react";
import type { RoleName } from "@/lib/auth/permissions";
import { hrefPath, navigationFor, type NavDestination } from "@/lib/navigation";

const ICONS: Record<string, LucideIcon> = {
  home: House,
  today: CalendarDays,
  sections: BookOpen,
  homework: FileText,
  phone: Smartphone,
  attendance: ClipboardCheck,
  gradebook: GraduationCap,
  materials: Library,
  records: PenLine,
  conflicts: Scale,
  handoff: ArrowLeftRight,
  people: Users,
  accounts: Users,
  "check-ins": HeartHandshake,
  performance: TrendingUp,
  notes: NotebookPen,
  audit: ScrollText,
  export: Download,
  "skill-tags": Tags,
  courses: Library,
};

export type ShellNavItem = NavDestination & { icon: LucideIcon };

export function shellNavigation(role: RoleName): ShellNavItem[] {
  return navigationFor(role).items.map((item) => {
    const icon = ICONS[item.id] ?? House;
    return { ...item, icon };
  });
}

function normPath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

// A preview page such as /dev/ui-kit is not in the menu. The shared helper
// still answers "home" for an unknown path, so the shell only highlights an
// item when the address really belongs to that menu.
export function navOwnsPath(items: readonly ShellNavItem[], pathname: string): boolean {
  const path = normPath(pathname);
  return items.some((item) => {
    const href = hrefPath(item.href);
    return path === href || path.startsWith(`${href}/`);
  });
}

/// A hash item such as "This phone" is active only when that hash is in the
/// address. Sharing the home path is not enough, or the home page lights up
/// the phone item.
export function activeNavId(items: readonly ShellNavItem[], pathname: string, hash: string): string | null {
  const path = normPath(pathname);
  const mark = hash.startsWith("#") ? hash : hash ? `#${hash}` : "";
  const hashHit = items.find((item) => {
    if (!item.href.includes("#")) return false;
    const itemHash = item.href.slice(item.href.indexOf("#"));
    return hrefPath(item.href) === path && itemHash === mark;
  });
  if (hashHit) return hashHit.id;
  const pages = items
    .filter((item) => !item.href.includes("#"))
    .filter((item) => {
      const itemPath = hrefPath(item.href);
      return path === itemPath || path.startsWith(`${itemPath}/`);
    })
    .sort((a, b) => hrefPath(b.href).length - hrefPath(a.href).length);
  return pages[0]?.id ?? null;
}
