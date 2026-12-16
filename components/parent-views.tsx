import Link from "next/link";
import { FamilyExpander } from "@/components/parent-expander";
import type { ParentChildCard, ParentChildPage, ParentClassRow } from "@/lib/data/parent-portal";
import type { MessageKey } from "@/lib/i18n/messages-en";
import type { Translator } from "@/lib/i18n/translate";
import {
  attendanceCounts,
  comingClasses,
  familyWorkItems,
  formatMark,
  partitionFamilyWork,
  type FamilyWorkItem,
} from "@/lib/lms/parent-view";

const STATUS_KEY: Record<ParentChildPage["attendance"][number]["status"], MessageKey> = {
  PRESENT: "parent.present",
  ABSENT: "parent.absent",
  LATE: "attendance.status.LATE",
  EXCUSED: "attendance.status.EXCUSED",
};

const TO_HAND_IN_PREVIEW = 8;

export function ParentHomeView({ childCards, t }: { childCards: ParentChildCard[]; t: Translator }) {
  return (
    <div className="family-home">
      <h1 className="family-title">{t("parent.homeTitle")}</h1>
      {childCards.length === 0 ? <p className="family-sentence">{t("parent.empty")}</p> : null}
      <ul className="family-children" data-single={childCards.length === 1 ? "true" : "false"}>
        {childCards.map((child) => (
          <li key={child.linkId}>
            <article className="family-card">
              <h2 className="family-child-name">{child.displayName}</h2>
              <RightNow
                nextValue={homeNextValue(child, t)}
                nextDetail={homeNextDetail(child)}
                homework={homeworkValue(child.homeworkTotal, child.homeworkHandedIn, true, t)}
                homeworkDone={child.homeworkTotal > 0 && child.homeworkHandedIn === child.homeworkTotal}
                waiting={waitingValue(child.waitingCount, t)}
                t={t}
              />
              <Link className="family-button" href={`/parent/children/${child.linkId}`} prefetch={false}>
                {t("parent.seeLearning", { name: child.displayName })}
              </Link>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ParentChildView({ page, t }: { page: ParentChildPage; t: Translator }) {
  const upcoming = comingClasses(page.classes);
  const earlier = page.classes.filter((row) => row.when === "earlier");
  const next = upcoming[0] ?? null;
  const preview = upcoming.slice(0, 4);
  const work = partitionFamilyWork(familyWorkItems(page.grades, page.homework));
  const workTotal = work.toHandIn.length + work.marked.length + work.waiting.length + work.handedIn.length;
  const counts = attendanceCounts(page.attendance);
  const latest = page.attendance.slice(0, 4);
  const latestHasAbsence = latest.some((row) => row.status === "ABSENT");
  const lastAbsence = page.attendance.find((row) => row.status === "ABSENT") ?? null;
  const homeworkKnown = page.homework.length;
  const homeworkDone = page.homework.filter((row) => row.received).length;
  const shownWork = previewWork(work);
  const shownCount = shownWork.toHandIn.length + shownWork.marked.length + shownWork.waiting.length + shownWork.handedIn.length;
  return (
    <div className="family-child">
      <p>
        <Link className="family-back" href="/parent" prefetch={false}>
          {t("parent.allChildren")}
        </Link>
      </p>
      <h1 className="family-title">{page.displayName}</h1>
      <section className="family-hero">
        <h2>{t("parent.rightNow")}</h2>
        <RightNow
          nextValue={next ? classValue(next, t) : t("parent.noClasses")}
          nextDetail={next ? classDetail(next) : null}
          homework={homeworkValue(homeworkKnown, homeworkDone, true, t)}
          homeworkDone={homeworkKnown > 0 && homeworkDone === homeworkKnown}
          waiting={waitingValue(work.waiting.length, t)}
          t={t}
        />
      </section>
      <div className="family-columns">
        <div className="family-column-side">
          <article className="family-card" id="coming-up">
            <h2>{t("parent.comingUp")}</h2>
            <p className="family-caption">{t("parent.comingCaption")}</p>
            {upcoming.length === 0 ? <p className="family-sentence">{t("parent.noClasses")}</p> : <ClassGroups rows={preview} t={t} />}
            {upcoming.length > 4 || earlier.length > 0 ? (
              <FamilyExpander label={t("parent.seeAllClasses", { count: page.classes.length })}>
                <ClassGroups rows={upcoming} t={t} />
                {earlier.length > 0 ? (
                  <div>
                    <p className="family-day">{t("parent.earlierToday")}</p>
                    {earlier.map((row) => (
                      <ClassRow key={row.sessionId} row={row} t={t} />
                    ))}
                  </div>
                ) : null}
              </FamilyExpander>
            ) : null}
          </article>
          <article className="family-card">
            <h2>{t("parent.attendanceTitle")}</h2>
            <p className="family-caption">{t("parent.attendanceCaption")}</p>
            {page.attendance.length === 0 ? <p className="family-sentence">{t("parent.attendanceNone")}</p> : null}
            {page.attendance.length > 0 ? (
              <>
                <div className="family-tiles">
                  <AttendanceTile kind="present" count={counts.PRESENT} label={t("parent.present")} />
                  <AttendanceTile kind="absent" count={counts.ABSENT} label={t("parent.absent")} />
                  {counts.LATE > 0 ? <AttendanceTile kind="late" count={counts.LATE} label={t("attendance.status.LATE")} /> : null}
                  {counts.EXCUSED > 0 ? <AttendanceTile kind="excused" count={counts.EXCUSED} label={t("attendance.status.EXCUSED")} /> : null}
                </div>
                <p className="family-note">{t("parent.attendanceCounted")}</p>
                <h3 className="family-subhead">{t("parent.latestClasses")}</h3>
                {latest.map((row) => (
                  <AttendanceLine key={row.sessionId} row={row} t={t} />
                ))}
                {lastAbsence && !latestHasAbsence ? <p className="family-note">{t("parent.lastAbsent", { date: lastAbsence.dateLabel })}</p> : null}
              </>
            ) : null}
            {page.attendance.length > 0 ? (
              <FamilyExpander label={t("parent.seeAllAttendance", { count: page.attendance.length })}>
                {groupByMonth(page.attendance).map((group) => (
                  <div key={group.month || "days"}>
                    {group.month ? <h3>{group.month}</h3> : null}
                    {group.rows.map((row) => (
                      <AttendanceLine key={row.sessionId} row={row} t={t} />
                    ))}
                  </div>
                ))}
              </FamilyExpander>
            ) : null}
          </article>
        </div>
        <article className="family-card family-column-work" id="family-work">
          <h2>{t("parent.work")}</h2>
          <p className="family-caption">{t("parent.workCaption")}</p>
          {workTotal === 0 ? <p className="family-sentence">{t("parent.workNone")}</p> : <WorkGroups work={shownWork} totals={work} t={t} />}
          {workTotal > shownCount ? (
            <FamilyExpander label={t("parent.seeAll", { count: workTotal })} name={t("parent.seeAllName", { count: workTotal })}>
              <WorkGroups work={work} totals={work} t={t} />
            </FamilyExpander>
          ) : null}
        </article>
      </div>
    </div>
  );
}

function RightNow({
  nextValue,
  nextDetail,
  homework,
  homeworkDone,
  waiting,
  t,
}: {
  nextValue: string;
  nextDetail: string | null;
  homework: string;
  homeworkDone: boolean;
  waiting: string;
  t: Translator;
}) {
  return (
    <div className="family-answers">
      <Answer label={t("parent.nextClass")} value={nextValue} detail={nextDetail} />
      <Answer label={t("parent.homeworkLabel")} value={homework} done={homeworkDone} />
      <Answer label={t("parent.waitingMarked")} value={waiting} />
    </div>
  );
}

function Answer({ label, value, detail, done = false }: { label: string; value: string; detail?: string | null; done?: boolean }) {
  return (
    <div className="family-answer">
      <p className="family-answer-label">{label}</p>
      <p className="family-answer-value">
        {done ? <CheckMark /> : null}
        {value}
      </p>
      {detail ? <p className="family-answer-detail">{detail}</p> : null}
    </div>
  );
}

function CheckMark() {
  return (
    <svg className="family-check" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
      <path d="M3 8.2 6.2 11.4 13 4.6" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function homeNextValue(child: ParentChildCard, t: Translator): string {
  if (!child.nextClass) return t("parent.noClasses");
  return classPhrase(child.nextClass.dateLabel, child.nextClass.timeLabel, t);
}

function homeNextDetail(child: ParentChildCard): string | null {
  if (!child.nextClass) return null;
  return classDetail(child.nextClass);
}

function homeworkValue(total: number, handedIn: number, known: boolean, t: Translator): string {
  if (total === 0) return t("parent.noHomework");
  if (!known) return t("parent.handedInCount", { count: handedIn });
  if (handedIn === total) return t("parent.allHandedIn");
  return t("parent.stillToHandIn", { count: total - handedIn });
}

function waitingValue(count: number, t: Translator): string {
  if (count === 0) return t("parent.nothingWaiting");
  return t("parent.waitingPieces", { count });
}

function classPhrase(dayToken: string, time: string, t: Translator): string {
  if (dayToken === "today") return `${t("parent.today")}, ${time}`;
  if (dayToken === "tomorrow") return `${t("parent.tomorrow")}, ${time}`;
  return `${dayToken}, ${time}`;
}

function classValue(row: ParentClassRow, t: Translator): string {
  const start = row.timeLabel.split("–")[0] ?? row.timeLabel;
  return classPhrase(row.when === "today" || row.when === "tomorrow" ? row.when : row.dateLabel, start, t);
}

function classDetail(row: { subject: string; group: string }): string {
  const group = row.group && row.group !== row.subject ? row.group : "";
  return [row.subject, group].filter(Boolean).join(" · ");
}

function ClassGroups({ rows, t }: { rows: ParentClassRow[]; t: Translator }) {
  const groups: { key: string; label: string; rows: ParentClassRow[] }[] = [];
  for (const row of rows) {
    const label = dayLabel(row, t);
    const last = groups[groups.length - 1];
    if (!last || last.key !== `${row.when}:${row.dateLabel}`) groups.push({ key: `${row.when}:${row.dateLabel}`, label, rows: [row] });
    else last.rows.push(row);
  }
  return (
    <div>
      {groups.map((group) => (
        <div key={group.key}>
          <p className="family-day">{group.label}</p>
          {group.rows.map((row) => (
            <ClassRow key={row.sessionId} row={row} t={t} />
          ))}
        </div>
      ))}
    </div>
  );
}

function dayLabel(row: ParentClassRow, t: Translator): string {
  if (row.when === "today") return t("parent.todayWithDate", { date: row.dateLabel });
  if (row.when === "tomorrow") return t("parent.tomorrowWithDate", { date: row.dateLabel });
  return row.dateLabel;
}

function ClassRow({ row, t }: { row: ParentClassRow; t: Translator }) {
  const [start, end] = row.timeLabel.split("–");
  const group = row.group && row.group !== row.subject ? row.group : "";
  return (
    <div className="family-class">
      <div>
        <p className="family-start">{start}</p>
        {end ? <p className="family-end">{t("parent.toTime", { time: end })}</p> : null}
      </div>
      <div>
        <p className="family-subject">{row.subject}</p>
        {group ? <p className="family-group">{group}</p> : null}
      </div>
    </div>
  );
}

function AttendanceTile({ kind, count, label }: { kind: string; count: number; label: string }) {
  return (
    <div className={`family-tile family-tile-${kind}`}>
      <p className="family-tile-count">{count}</p>
      <p className="family-tile-label">
        <i className={`family-mark family-mark-${kind}`} aria-hidden="true" />
        {label}
      </p>
    </div>
  );
}

function AttendanceLine({ row, t }: { row: ParentChildPage["attendance"][number]; t: Translator }) {
  return (
    <div className="family-attend-row">
      <div>
        <p className="family-attend-date">{row.dateLabel}</p>
        <p className="family-attend-subject">{row.subject}</p>
      </div>
      <span className={`family-status family-status-${row.status.toLowerCase()}`}>
        <i className={`family-mark family-mark-${row.status.toLowerCase()}`} aria-hidden="true" />
        {t(STATUS_KEY[row.status])}
      </span>
    </div>
  );
}

function groupByMonth(rows: ParentChildPage["attendance"]) {
  const groups: { month: string; rows: ParentChildPage["attendance"] }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (!last || last.month !== row.monthLabel) groups.push({ month: row.monthLabel, rows: [row] });
    else last.rows.push(row);
  }
  return groups;
}

function previewWork(work: ReturnType<typeof partitionFamilyWork>) {
  return {
    toHandIn: work.toHandIn.slice(0, TO_HAND_IN_PREVIEW),
    marked: work.marked.slice(0, 4),
    waiting: work.waiting.slice(0, 3),
    handedIn: work.handedIn,
  };
}

function WorkGroups({
  work,
  totals,
  t,
}: {
  work: ReturnType<typeof partitionFamilyWork>;
  totals: ReturnType<typeof partitionFamilyWork>;
  t: Translator;
}) {
  return (
    <div>
      <WorkGroup title={t("parent.toHandIn")} total={totals.toHandIn.length} items={work.toHandIn} t={t} mode="due" />
      <WorkGroup title={t("parent.marked")} total={totals.marked.length} items={work.marked} t={t} mode="score" />
      <WorkGroup title={t("parent.waitingMarked")} total={totals.waiting.length} items={work.waiting} t={t} mode="waiting" />
      <WorkGroup title={t("parent.handedIn")} total={totals.handedIn.length} items={work.handedIn} t={t} mode="plain" />
    </div>
  );
}

function WorkGroup({
  title,
  total,
  items,
  t,
  mode,
}: {
  title: string;
  total: number;
  items: FamilyWorkItem[];
  t: Translator;
  mode: "due" | "score" | "waiting" | "plain";
}) {
  if (total === 0) return null;
  const subjects = groupBySubject(items);
  return (
    <section>
      <h3>
        {title} ({total})
      </h3>
      {subjects.map((group) => (
        <div key={group.subject || title}>
          {group.subject ? <p className="family-subject-label">{group.subject}</p> : null}
          {group.items.map((item) => (
            <div key={item.assignmentId} className="family-work-row">
              <div>
                <p className="family-work-title">{item.title}</p>
                {mode === "due" && item.dueLabel ? <p className="family-work-due">{t("parent.dueLine", { when: item.dueLabel })}</p> : null}
              </div>
              <div className="family-work-side">
                {mode === "score" && item.points && item.maxPoints ? (
                  <p className="family-score-line">
                    <span className="family-score">{t("parent.scoreLine", { earned: formatMark(item.points), maximum: formatMark(item.maxPoints) })}</span>
                    <span className="family-points">{t("parent.pointsWord")}</span>
                  </p>
                ) : null}
                {mode === "due" ? <span className="family-chip family-chip-out">{t("parent.notHandedIn")}</span> : null}
                {mode === "waiting" && item.handedIn === true ? (
                  <span className="family-chip family-chip-in">
                    <CheckMark />
                    {t("parent.handedIn")}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function groupBySubject(items: FamilyWorkItem[]): { subject: string; items: FamilyWorkItem[] }[] {
  const order: string[] = [];
  const map = new Map<string, FamilyWorkItem[]>();
  for (const item of items) {
    const existing = map.get(item.subject);
    if (!existing) {
      map.set(item.subject, [item]);
      order.push(item.subject);
    } else {
      existing.push(item);
    }
  }
  return order.map((subject) => ({ subject, items: map.get(subject) ?? [] }));
}
