# UX audit checklist

Source review of the Next.js screens. Nothing here is a design change. Tick an item after you have looked at it. For the 375px list, look on a screen that is 375 pixels wide (a common cheap-phone width).

Words used below:

- **Shell** is the shared page frame in `components/ui.tsx`. It draws the page title, the short introduction under the title, and the column width.
- **Signed chrome** is the fixed bar at the top of a signed-in page (`components/signed-chrome.tsx`): product name, role, Sign out, and the role menu. Under that bar, still in the chrome, sits the phone status (`components/role-status.tsx`).
- **Notice** is the colored message with an icon and a label such as “Error.” or “Saved.” (`components/notice.tsx`). A message that is only a sentence in a paragraph is **plain text**.
- A switched-off account is treated as signed out. The signed-in frame sends that phone to `/session/clear`, which drops the cookie and returns to `/`.

There is no `not-found` page and no `error` page. A page the person may not open sends them to their home, or to `/` when nobody is signed in.

## How the frames stack

Every React page sits in `app/layout.tsx`: white page, skip link, no column width.

Signed-in pages also sit in `app/(signed)/layout.tsx`. That frame checks the phone, then draws the signed chrome, then the page. The chrome column is `max-w-3xl` (48rem, 768px), centered, with 16px of side padding.

Each page then picks a Shell width. The default is `max-w-lg` (32rem, 512px). `wide` is `max-w-3xl`. `wide="performance"` is `max-w-3xl` until the screen is at least 1280px, then `max-w-6xl` (72rem, 1152px).

On a screen wider than 512px, a default Shell stops growing while the header and the phone-status strip keep growing until 768px. The work sits in a phone-width column under a wider bar. That is why some desktop pages look like a phone. The pages that pass `wide` line up with the header. Performance pages grow past the header from 1280px upward; the title and introduction stay in the 768px reading column and sit in the middle of the wider area.

At 375px every Shell is already wider than the screen, so the column is the screen minus the 16px padding. The phone-column look starts above 512px, not at 375px.

Loading lines (`<p className="p-4 text-lg">Loading…</p>`) are drawn by the page while data loads. They are not inside a Shell, so on a wide screen they run the full width under the header, then the real page snaps to its column.

## 1. Routes

Tick when the role and the column still match the code.

Public pages have no signed chrome. Signed-in pages have the chrome plus the Shell named here.

|  | Route | Who can stay on it | Column |
| --- | --- | --- | --- |
| [ ] | `/` | Anyone | Shell, default (`max-w-lg`) |
| [ ] | `/sign-in/staff` | Anyone | Shell, default |
| [ ] | `/sign-in/learner` | Anyone | Shell, default |
| [ ] | `/device-release` | Anyone. Shown when this phone must be handed over. | Shell, default, inside `components/device-release.tsx` |
| [ ] | `/opening` | Signed-in phone check only. Sends a signed-out person to `/`. Sends a signed-in person to their home after the phone check. | No Shell. `DeviceGate` in continue mode, no chrome. |
| [ ] | `/session/clear` | Not a page. Drops the cookie and redirects to `/`. | — |
| [ ] | `/kiosk-shell` | Separate HTML document, not a React page and not Tailwind. Attendance can be shown from this document. | Its own `<style>` in `lib/device/kiosk-shell-html.ts`. Body padding 16px. No max width. |
| [ ] | `/student` | Learner | Shell, default |
| [ ] | `/student/homework` | Learner with a learner record. Others go to `/student`. | Shell, default |
| [ ] | `/student/sections/[sectionId]` | Learner enrolled in that section. Others go to `/student`. | Shell, default |
| [ ] | `/teacher` | Teacher | Shell, default |
| [ ] | `/teacher/sections` | Teacher | Shell, default |
| [ ] | `/teacher/attendance` | Teacher. The list only links to timetables. | Shell, default |
| [ ] | `/teacher/gradebook` | Teacher | Shell, default |
| [ ] | `/teacher/sections/[sectionId]/gradebook` | Teacher assigned to that section. Others go to `/teacher`. | Shell, `wide` |
| [ ] | `/teacher/sections/[sectionId]/performance` | Teacher assigned to that section. Others go to `/teacher`. | Shell, `wide="performance"` |
| [ ] | `/teacher/sections/[sectionId]/performance/[learnerId]` | Same teacher rule. A missing learner goes to `/teacher`. | Shell, `wide="performance"` |
| [ ] | `/teacher/records` | Teacher | Shell, `wide` |
| [ ] | `/teacher/conflicts` | Teacher | Shell, default |
| [ ] | `/teacher/conflicts/[conflictId]` | Teacher who may review that conflict. The review itself is `wide`. The “could not record the view” screen and the “not one you can review” screen use the default column. | Shell, `wide` on the review. Shell, default on the two stops. |
| [ ] | `/director` | Centre director | Shell, default |
| [ ] | `/director/check-ins` | Centre director | Shell, `wide` |
| [ ] | `/director/performance` | Centre director | Shell, `wide="performance"` |
| [ ] | `/director/sections/[sectionId]/performance` | Centre director, this centre only. Others go to `/director/performance`. | Shell, `wide="performance"` |
| [ ] | `/director/sections/[sectionId]/performance/[learnerId]` | Same director rule. | Shell, `wide="performance"` |
| [ ] | `/director/notes` | Centre director | Shell, default |
| [ ] | `/director/notes/[noteId]` | Centre director, this centre. | Shell, default |
| [ ] | `/director/skill-tags` | Centre director | Shell, default |
| [ ] | `/admin` | Administrator | Shell, default |
| [ ] | `/courses` | Teacher and centre director. Learner and administrator go home. | Shell, default |
| [ ] | `/courses/[courseId]` | Teacher and centre director. A missing course goes to `/courses`. | Shell, default |
| [ ] | `/sections/[sectionId]/timetable` | Learner if enrolled, teacher if assigned, director in the same centre. Administrator is sent home. A bad centre clock uses a second, narrower Shell (no `wide`). | Shell, `wide`. Clock failure: Shell, default. |
| [ ] | `/sections/[sectionId]/sessions/[sessionId]/attendance` | Teacher assigned to the section, or director in the same centre. Learners and administrators are sent home. | Shell, `wide` and `compact` |
| [ ] | `/handoff` | Teacher, for reports assigned to them while they still teach that section. Director, for this centre. Learner and administrator go home. | Shell, default |
| [ ] | `/handoff/[reportId]` | Director for this centre. Teacher only when the report was assigned to them and they still teach the section. A failed view record sends them home with `?notice=`. | Shell, `wide` |
| [ ] | `/handoff/[reportId]/print` | Same people as the report. | Its own `<main class="max-w-3xl">` in the page file. The signed chrome is still on screen (`print:hidden` when printing). |
| [ ] | `/audit` | Administrator and centre director. | Shell, `wide` |
| [ ] | `/export` | Director for their own centre. Administrator for a chosen centre. Teacher and learner go home. An administrator with no centre chosen still sees the picker. | Shell, default |

Menu targets that are not their own routes: `/student#today`, `/student#sections`, `/student#this-phone`, `/teacher#this-phone`, `/director#timetables`, `/director#people`, `/admin#accounts`, `/admin#sections`.

## 2. Where each page sets its own column

The shared choice lives in one place: `Shell` in `components/ui.tsx`. Pages pass `wide` or `wide="performance"`, or they pass nothing and stay at 512px. The header does not follow that choice. It is always 768px.

- [ ] Default 512px column, under a header that can be 768px: `/`, both sign-in pages, `/device-release`, `/student`, `/student/homework`, `/student/sections/[sectionId]`, `/teacher`, `/teacher/sections`, `/teacher/attendance`, `/teacher/gradebook`, `/teacher/conflicts`, both conflict stop screens, `/director`, `/director/notes`, `/director/notes/[noteId]`, `/director/skill-tags`, `/admin`, `/courses`, `/courses/[courseId]`, `/handoff`, `/export`, and the timetable clock-failure screen.
- [ ] `wide`, same 768px as the header: section gradebook, `/teacher/records`, the conflict review, check-ins, the audit log, the handoff report, the timetable, and attendance (`wide` plus `compact`, so the title is smaller).
- [ ] `wide="performance"`, wider than the header from 1280px: both performance homes, both section performance pages, both learner performance pages.
- [ ] Own frame, no Shell: `/handoff/[reportId]/print` (`<main class="mx-auto … max-w-3xl">`). `/opening` and the phone-lock messages in `components/device-gate.tsx` are bare paragraphs with `p-4`.
- [ ] Own document: `/kiosk-shell`.
- [ ] The phone-status strip (`RoleStatus`, including attendance sync) is in the 768px chrome, above the page column. On a default page it is wider than the work under it once the window is past 512px.
- [ ] Loading sentences are full width, then the Shell column appears.

## 3. Plain-text error, warning, and success

A row is plain text when the words sit in a `<p>` without the Notice border, icon, and label. Server actions fill `{state.error}` and `{state.message}` at the moment of the failure or save. Those strings change with the action. The checklist names the place, not every future sentence.

Already a Notice, so they are not plain text:

- [ ] Staff sign-in error. `components/staff-sign-in.tsx`.
- [ ] PIN reset error and success. `components/pin-reset-form.tsx`.
- [ ] Learner homework count in the chrome, except the two plain lines below: “Homework waiting to send is listed…”, the warning that the count failed, and “Homework waiting to send: N…”. `components/role-status.tsx`.
- [ ] `?notice=` on `/admin` and `/director`, including “The handoff view could not be recorded.” and “The print request could not be recorded.” Both homes pass that query string to Notice with the info tone. `app/(signed)/admin/page.tsx`, `app/(signed)/director/page.tsx`.

Plain text:

- [ ] Phone check and phone problem, including a failed sign-out. Bare paragraph, no Shell. `components/device-gate.tsx` (“Checking this phone…” and the problem text).
- [ ] Handover screen. Problem sentence, error (`role="alert"`), and “The note is saved…”. `components/device-release.tsx`.
- [ ] Learner sign-in error (`role="alert"`). `components/learner-sign-in.tsx`.
- [ ] Password reset error (`role="alert"`) and success sentence. `components/password-reset-form.tsx`.
- [ ] “Checking homework saved on this phone.” and “No homework is waiting to send.” (`role="status"`). `components/role-status.tsx`.
- [ ] Attendance sync: the live sentence, “Attendance waiting to send”, “Attendance refused by the server”, “waiting to try again”, and each refusal reason. Plain paragraphs inside the sync box. `components/attendance-sync.tsx`.
- [ ] Attendance save error (`role="alert"`, `text-sm`). `components/attendance-sheet.tsx`. The kiosk sets that text, including “Choose a status for at least one learner…”. `components/attendance-kiosk.tsx`.
- [ ] “Checking marks saved on this phone…” on the attendance page. `components/attendance-kiosk.tsx`.
- [ ] Homework file errors and successes (`role="alert"` or `role="status"`). Includes “This phone cannot keep that file.”, “This file is already being sent.”, and “This file could not be read. It was not saved.” `components/learner-homework.tsx`.
- [ ] Gradebook save and send lines (`role="alert"` or `role="status"`). Also the plain warnings “Checking marks saved on this phone…” and “Grade editing is unavailable…”. `components/section-gradebook.tsx`.
- [ ] Grade and note save and send lines on `/teacher/records`. `components/offline-record-editor.tsx`.
- [ ] Course, section, and material form errors, plus “Uploading…”. `components/course-forms.tsx`.
- [ ] New-class and edit-class errors. `components/timetable-forms.tsx`.
- [ ] “The center clock setting needs a fix before the timetable can be shown.” `app/(signed)/sections/[sectionId]/timetable/page.tsx`.
- [ ] Today’s classes, when the centre clock cannot be read (`today.message`). `components/learner-home.tsx`.
- [ ] “Your learner record could not be opened.” `app/(signed)/student/page.tsx`.
- [ ] Conflict view failure, the same sentence again under the title. `app/(signed)/teacher/conflicts/[conflictId]/page.tsx`.
- [ ] Conflict resolution error, success, and “This phone could not store its own name…”. `components/conflict-resolve-form.tsx`.
- [ ] Progress-note view failure. `app/(signed)/director/notes/[noteId]/page.tsx`.
- [ ] `?notice=` on `/export` is a plain `role="status"` paragraph. The same query is a Notice on the director and admin homes. `app/(signed)/export/page.tsx`.
- [ ] Export form errors (`role="alert"`), including the dates, format, denied, and failed sentences built in the export page. `components/export-download-form.tsx`, `app/(signed)/export/page.tsx`.
- [ ] Learner-level warning and the missing-confirmation error (`role="alert"`). `components/export-learner-level.tsx`, `components/export-report-choice.tsx`.
- [ ] Skill-tag error and success. `components/skill-tag-manager.tsx`.
- [ ] Check-in error (`role="alert"`) and success sentence. `components/risk-check-ins.tsx`.
- [ ] “This phone” error (`role="alert"`). `components/phone-tools.tsx`.
- [ ] New-assignment error (`role="alert"`). `components/assignment-form.tsx`.
- [ ] Kiosk document: `#kiosk-status`, `#kiosk-storage`, and `.message` are bold text on white. `lib/device/kiosk-shell-html.ts`.

## 4. Dialogs, boxes, and popups

There is no `<dialog>` element and no dimmed backdrop. Confirmation questions are boxes in the page. Escape closes the question and does not also close the More menu.

- [ ] Switch a teacher (or any account) off. On an active account, Switch off opens a box: “Switch off {name}? They cannot sign in…”. Cancel and Switch off are inside the box. The “Who is taking over?” menu sits above the box for an active teacher. Switch on sends immediately, with no box. `components/account-list.tsx`, on `/director` and `/admin`.
- [ ] Reassign a section. “Reassign {section} ({course}) from {name}?” with Cancel and Reassign section. `components/manage-section-assignments.tsx`, inside the bordered “Manage section assignments” block on `/director` and `/admin`.
- [ ] Assign a teacher to a section that has none. The button sends immediately. There is no question box. Same file.
- [ ] Remove a course material. “Remove “{title}”?” with Cancel and Remove. `components/course-forms.tsx`, used from `components/resource-list.tsx`.
- [ ] Remove a homework file still on the phone. “Remove this file from this phone? It will not be sent.” `components/learner-homework.tsx`.
- [ ] More (teacher) and Reports (director). A fixed menu (`z-40`) under the button, white box, black border. It closes on Escape, on a tap outside, and when a link is used. It can cover the page, including a switch-off box. `components/role-nav.tsx`.
- [ ] Change this class. A disclosure on each timetable card, not a popup. Save, cancel, restore, and remove send from inside it. Remove has no second question. `components/timetable-forms.tsx`.
- [ ] Earlier results. A disclosure on check-ins. `components/risk-check-ins.tsx`.
- [ ] Record funder requirement, and Earlier requirements. Disclosures on the export page. Turn off requirement sends immediately. `components/funder-requirements.tsx`.
- [ ] Browser print dialog. The print page explains it, and `components/print-button.tsx` calls `window.print()`. The app does not draw that dialog.
- [ ] Skip link. Fixed at the top while focused (`z-index` 60), over the header. `app/globals.css`.

Always-visible bordered regions, so a later pass does not count them as popups: account cards, the assignments block, PIN and password panels, phone tools, sync panel, course and section forms, timetable day cards, gradebook learner cards, check-in cards, audit rows, handoff rows, and the two copy cards on a conflict.

## 5. What can collide on a 375px-wide screen

The content column at 375px is about 343px after the Shell’s 16px padding. A card with its own padding is narrower still. Text wraps at spaces. A single long token (an email, a code, a name with no spaces) does not wrap unless the element says `break-words` or `break-all`.

- [ ] Header spacer starts at 12rem (192px) and is corrected after the header is measured. Learner menu items are Home, Today’s classes, My sections, Homework, and This phone. On 375px those wrap to about three rows, which is taller than 192px. Until the measure runs, the top of the page can sit under the fixed header. `components/signed-chrome.tsx`, `app/globals.css`.
- [ ] More / Reports menu. `max-w-[calc(100vw-1rem)]` is the full screen minus 16px. If the button is in the left half, the menu’s left edge is the button’s left edge, and the max width is not reduced by that offset. A wide open menu can pass the right edge. The menu is `position: fixed` and paints over whatever is underneath. `components/role-nav.tsx`.
- [ ] Account line `{role} · {email} · {code}` and the display name have no wrap class. A long email can leave the card and cover the next account. `components/account-list.tsx`.
- [ ] Page titles and names with no wrap class: Shell `h1` (course title, “Hello, {name}”, centre name, “{section} attendance”, learner name on performance), gradebook learner name (`text-2xl`), attendance learner name, section and course titles on home cards, timetable class titles, handoff names, the notes list link, resource titles, and audit metadata `{key}: {value}`. Audit record ids do use `break-all`. `components/ui.tsx` and the cards named in section 1.
- [ ] Audit filters. The action, record type, actor, and date controls have no `w-full` or `max-w-full`. The control grows with the longest option. “Updated a check-in suggestion” is already close to 343px at `text-lg`. A long actor name is wider than the column. `components/audit-log.tsx`.
- [ ] Full-width buttons and links use `w-full` and can wrap at spaces. A course-list label or a material title that is one long token can still stick out, because those controls do not set `break-words`. `components/course-list.tsx`, `components/ui.tsx`.
- [ ] Attendance reason “Family circumstances (details not recorded)” is a full-width `text-sm` button in one column below 640px. It has spaces, so it should wrap inside the card. Confirm the two lines still fit the tap target. `components/attendance-sheet.tsx`.
- [ ] Attendance Save stays in the page flow, under the scrolling list, so it is not a fixed bar over the status buttons. Confirm that on a short 375px screen with the header wrapped to several rows. `components/attendance-sheet.tsx`.
- [ ] Performance tables are hidden below 1280px. At 375px the same cells are stacked cards with `break-words`. The sticky first column exists only on the wide table. Confirm the cards, not the table, are what you see. `components/performance-dashboard.tsx`.
- [ ] Focus rings are 3px with a 3px offset, drawn outside the control. On a full-width control they can sit on the next control. `app/globals.css`.
- [ ] Kiosk document buttons are inline, with a right margin and no width rule in the document style. If a row of status buttons is painted into `#kiosk-root`, that row can run off 375px. The script that paints them is `public/kiosk/shell.js`. `lib/device/kiosk-shell-html.ts`.

Checked in source and expected to wrap at 375px: the header row (product name is in `min-w-0`, Sign out is `shrink-0`, “Learning Space” is short), the role links (`flex-wrap`), homework file rows (`flex-wrap`, `min-w-0`, `break-words`), timetable days (one column below 768px), gradebook marks (one column below 768px), and funder references (`break-words`).

## Re-run this list

1. Pages are `app/**/page.tsx`. Compare each `pageGuard`, `role !==`, or `can…` check with section 1.
2. Column width is the `wide` prop on `Shell`, or a `<main>` that is not `Shell`.
3. Plain messages are `<p` with `role="alert"` or `role="status"`, plus `{state.error}`, `{state.message}`, and `setMessage`, in `components/` and `app/`. Skip files that render `Notice`.
4. Boxes are `setConfirming`, `<details`, and the fixed menu in `components/role-nav.tsx`.
5. Overflow risks are elements that show a person, email, title, or code and do not use `break-words`, `break-all`, or `w-full` / `max-w-full`.
