import { describe, expect, it } from "vitest";
import { displayTimeZone } from "../lib/lms/timetable";
import { phoneWorkFlags, relativeDueLabel, workToDoRows, type WorkSource } from "../lib/lms/work-to-do";

const now = new Date("2026-12-02T08:00:00.000Z");

const story: WorkSource = {
  id: "story",
  title: "Read the short story",
  sectionName: "Morning Group",
  courseTitle: "English",
  dueAt: "2026-12-02T16:00:00.000Z",
  submitted: false,
};

const tables: WorkSource = {
  id: "tables",
  title: "Times table sheet",
  sectionName: "Morning Group",
  courseTitle: "Number sense",
  dueAt: "2026-12-03T16:00:00.000Z",
  submitted: false,
};

const map: WorkSource = {
  id: "map",
  title: "Map sketch",
  sectionName: "Afternoon Group",
  courseTitle: "English",
  dueAt: "2026-11-28T16:00:00.000Z",
  submitted: false,
};

const photo: WorkSource = {
  id: "photo",
  title: "Photo of the exercise",
  sectionName: "Morning Group",
  courseTitle: "Number sense",
  dueAt: "2026-12-04T16:00:00.000Z",
  submitted: false,
};

const notes: WorkSource = {
  id: "notes",
  title: "Listening notes",
  sectionName: "Afternoon Group",
  courseTitle: "English",
  dueAt: null,
  submitted: false,
};

const sent: WorkSource = {
  id: "sent",
  title: "Already sent practice",
  sectionName: "Morning Group",
  courseTitle: "English",
  dueAt: "2026-12-01T16:00:00.000Z",
  submitted: true,
};

const items = [notes, sent, photo, story, map, tables];

describe("work to do", () => {
  it("uses the centre clock for Today, Tomorrow, and a short date", () => {
    expect(displayTimeZone("UTC")).toBe("UTC");
    expect(displayTimeZone("Not/AZone")).toBeUndefined();
    expect(displayTimeZone(null)).toBeUndefined();
    expect(relativeDueLabel(story.dueAt, now, "UTC")).toBe("Today");
    expect(relativeDueLabel(tables.dueAt, now, "UTC")).toBe("Tomorrow");
    expect(relativeDueLabel(photo.dueAt, now, "UTC")).toBe("Fri 4 Dec");
    expect(relativeDueLabel(map.dueAt, now, "UTC")).toBe("Sat 28 Nov");
    expect(relativeDueLabel(null, now, "UTC")).toBe("No due date");
    expect(relativeDueLabel(story.dueAt, now, "Not/AZone")).toBe("Due date unavailable");
    expect(relativeDueLabel("2026-12-02T18:00:00.000Z", now, "Asia/Kuala_Lumpur")).toBe("Tomorrow");
    expect(relativeDueLabel("2026-12-02T18:00:00.000Z", now, "UTC")).toBe("Today");
  });

  it("sorts the soonest due date first, leaves out sent work, and keeps a phone file", () => {
    const rows = workToDoRows(items, new Set(["photo"]), new Set(), now, "UTC");
    expect(rows.map((row) => row.title)).toEqual([
      "Map sketch",
      "Read the short story",
      "Times table sheet",
      "Photo of the exercise",
      "Listening notes",
    ]);
    expect(rows.map((row) => row.status)).toEqual(["overdue", "todo", "todo", "waiting", "todo"]);
    expect(rows[0]?.context).toBe("Afternoon Group · English");
    expect(rows[4]?.dueLabel).toBe("No due date");
  });

  it("lets a file still on the phone outrank a past due date, and hides a confirmed phone file", () => {
    const overdueWaiting = workToDoRows([map], new Set(["map"]), new Set(), now, "UTC");
    expect(overdueWaiting[0]?.status).toBe("waiting");
    const confirmed = workToDoRows([story], new Set(), new Set(["story"]), now, "UTC");
    expect(confirmed).toEqual([]);
    const secondFile = workToDoRows([sent], new Set(["sent"]), new Set(["sent"]), now, "UTC");
    expect(secondFile.map((row) => row.status)).toEqual(["waiting"]);
  });

  it("treats any unsent phone file as waiting, including a failed send", () => {
    const flags = phoneWorkFlags([
      { assignmentId: "photo", status: "queued" },
      { assignmentId: "map", status: "failed" },
      { assignmentId: "story", status: "submitted" },
      { assignmentId: "photo", status: "submitted" },
    ]);
    expect([...flags.waiting].sort()).toEqual(["map", "photo"]);
    expect([...flags.submitted]).toEqual(["story"]);
  });

  it("orders two tasks due at the same time by title", () => {
    const apple: WorkSource = { ...story, id: "apple", title: "Apple sheet" };
    const banana: WorkSource = { ...story, id: "banana", title: "Banana sheet" };
    const rows = workToDoRows([banana, apple], new Set(), new Set(), now, "UTC");
    expect(rows.map((row) => row.title)).toEqual(["Apple sheet", "Banana sheet"]);
  });
});
