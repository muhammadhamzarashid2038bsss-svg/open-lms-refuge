# Changelog

This log follows the development days in [docs/DEV_LOG.md](docs/DEV_LOG.md) and the Git history. Dates are the days recorded in the log or on the commits. It summarises finished work. It does not treat a planned requirement as a finished feature.

`package.json` says `0.1.0`, the starting project number. The educator-feedback description is in [docs/releases/v0.1.0.md](docs/releases/v0.1.0.md). Automated application checks were recorded at `f0e6db4` on 18 December 2026. Pull request #26 (`324a805`) merged the release documentation into `main`, and the annotated `v0.1.0` tag on `origin` points to that merge. Whether a GitHub Release webpage exists was not verified. `main` contains subsequent documentation-only commits, including `1205e11`. Those commits are not in the tag. They do not move the tag or change application code. The day-by-day notes below are historical development records, not separate releases. The note originally pointing to `e1cf2f6` (30 November 2026) remains in the 28–30 November section.

## 23–24 October 2026 · Project start

- Created the Next.js app, added the product requirements, the MIT licence, and environment-variable examples.
- Kept secrets out of Git. The first commit is the Create Next App commit on 23 October 2026. The project files were committed on 24 October 2026.

## 3–4 November 2026 · Day 2 · Database

- Added the Phase 1 PostgreSQL schema through Prisma, including sync metadata for grades and notes and a separate queue for homework files.
- Added a synthetic demo centre: 30 learners and fake attendance and grades.
- Added tests that attendance rows cannot be edited in place.
- Development used Prisma's local Postgres. A cloud database was not connected.

## 4–5 November 2026 · Day 3 · Sign-in and roles

- Added sign-in with iron-session, separate home pages for admins, directors, teachers, and learners, and server-side permission checks.
- Added a lockout after repeated failed sign-ins.
- Added shared-phone sign-out that locks unsent local records instead of deleting them.

## 5–6 November 2026 · Day 4 · Courses and materials

- Teachers and directors can manage courses, sections, and materials.
- Learners can open materials for their own sections, including whole-course materials.
- The demo seed was split into shorter database transactions after a timeout.

## 6–7 November 2026 · Day 5 · Timetable

- Added the weekly timetable, with in-person, live online, and pre-recorded sessions.
- Live sessions can store a Google Meet, Zoom, or Jitsi link.
- Learners see **Today's classes** on their home page.
- Fixed a sign-in redirect loop that could trap the browser on the opening page.

## 7–8 November 2026 · Day 6 · Attendance screen

- Added the attendance sheet with Present, Absent, Late, and Excused.
- Absence reasons are a fixed list. There is no free-text family story.
- Corrections add a new attendance event. They do not overwrite the earlier one.

## 8–9 November 2026 · Day 7 · Offline phone and kiosk shell

- Made the app installable and cached the public attendance shell for offline opening.
- Added IndexedDB storage for rosters, attendance events, and the phone lock.
- Sign-out writes the lock before it asks the server to revoke the session.
- The production build loaded the kiosk shell while the browser was offline.
- Chrome refused persistent storage during that test, so the app correctly refused to claim that a new offline attendance mark had been saved.

## 9 November 2026 · Day 8 · Attendance sync

- Added foreground sync. The signed-in page sends saved attendance when it can reach the server.
- Added gzip for attendance batches, with a plain-JSON fallback, size limits, and retries.
- The server rejects another website's upload and ignores identity fields supplied by the phone.
- Automated tests passed. A full manual browser-to-database check was still blocked by the storage limitation from Day 7.

## 10 November 2026 · Day 9 · Offline grades, notes, and conflicts

- Two phones can edit the same grade or progress note offline. The server keeps both versions and asks a teacher to choose.
- Ordering uses version vectors, not the phone clock.
- Grade and note edits can be saved when the browser reports enough space, with a warning if it will not promise to keep them. On this day, attendance still asked for the stronger storage promise. That attendance rule changed on 21 November 2026.

## 10 November 2026 · Day 10 · Gradebook and homework files

- Teachers can create Paper, Digital, Both, and in-class exam assignments and use one gradebook.
- Learners can queue a JPEG, PNG, WebP, or PDF. Large photos are reduced in the browser. PDFs are not.
- The server is written to store files in private Cloudflare R2 and to check size and SHA-256 before accepting them.
- No real R2 bucket was created. Upload tests used a stand-in, not a live bucket.

## 11 November 2026 · Day 11 · Performance dashboard

- Added learner, section, and centre views of attendance, grade trajectory, and file receipt.
- Teachers see their own sections. Directors see their centre. A teacher assigned to a different section is refused.

## 12 November 2026 · Day 12 · Progress notes

- Added progress notes with skill gaps and centre-defined skill tags.
- Note views can be audited without copying the note text into the audit log.
- Opening the notes list does not count as opening every note.
- A phone workflow for lesson completion was deferred. The database table exists. Teachers cannot fill it in from the app.

## 12 November 2026 · Day 13 · Teacher handoff and audit log

- Switching off a teacher, or ending a section assignment, prepares a transition report in the same database transaction.
- The report goes to the only other current teacher on that section, or to the centre director when there is not exactly one.
- Directors and assigned recipients can open the report. Administrators who switch the account off cannot read the note text through the handoff.
- Added an audit log screen for directors and admins.
- Printing uses the browser's print dialog. The app records the print request. It cannot know whether a PDF was saved.

## 12 November 2026 · Day 14 · Risk-scoring service

- Added a separate Python FastAPI service that scores attendance, missing work, and grade trend.
- The service rejects extra fields such as names and notes.
- It was not connected to the website yet. Fifty-five pytest tests passed, and six synthetic requests were tried by hand.

## 12–13 November 2026 · Day 15 · Director check-ins

- The website calls the Python service from the server when a director starts a run.
- Results are saved as check-in suggestions. The director can mark a check-in done or dismiss it. Nothing happens automatically.
- A failed call does not invent a score.
- The learner code sent to the service is the centre's own learner code. The Day 14 and Day 15 notes called it anonymous. Later review of the code showed that the centre can match that code back to the learner. [docs/PRIVACY.md](docs/PRIVACY.md) uses that more precise description.

## 13–15 November 2026 · Days 16 and 17 · Donor exports

- Added aggregate CSV and PDF exports for directors and admins, with HMAC-SHA-256 pseudonyms and small-group suppression.
- At the end of these days, pseudonymized learner-level rows were offered only when an active funder requirement was already stored. There was still no screen to create that requirement. The Export page gained that screen later. See 26 November 2026.
- The Day 16 log recorded 421 passing Vitest tests. The Day 17 log later recorded 429. This review did not re-run the suite. The Prisma development database was left in place.
- A director's manual export check found no learner names in the aggregate file. The pseudonymized warning could not be clicked in the demo centre because that centre had no active funder requirement.

## Day 18 · 16 November 2026 · Architecture documentation and technical decisions

This milestone is the documentation commit. `docs/DEV_LOG.md` does not yet contain a Day 18 entry. No application feature was added or released on this day.

- Documented the implemented architecture and the technical decisions, including what was not built on that day: quizzes, lesson-completion sync, a funder-requirement screen, a live storage bucket, and encryption of phone storage. Later notes record the Export page, private Backblaze B2 storage, and the attendance save change.

Planned work that is not in this changelog as a finished feature includes in-app learner registration, learner erasure, quizzes, a teacher AI assistant, exam proctoring, and a hosted production deployment.

## 21 November 2026 · Day 19 attendance save

Committed in `dce54bf`. The development log for this day is already in [docs/DEV_LOG.md](docs/DEV_LOG.md). This note records the save rule that replaced the Day 7 and Day 9 attendance wording.

- Attendance can be written when the measured free space covers the rows and a separate read-back succeeds, even when the browser refuses `navigator.storage.persist()`.
- That refusal is not, by itself, a failed save. The screen then says the marks are on the phone and waiting to send, and that the browser did not promise to keep them.
- The stronger sentence, "Saved on this phone", is still used only when that promise was granted and the read-back succeeded.
- If there is not enough space, or the write or the read-back fails, the marks were not stored.
- Chrome could stall on `CompressionStream`. The send now uses a Blob stream, a five-second limit, and plain JSON when compression fails or takes too long.
- A Chrome check on this day saved attendance while online and offline, kept it after a reload, and sent it until the waiting count was zero. The Day 19 log recorded 434 passing Vitest tests across 43 files.
- That Chrome check is not the full attendance acceptance list. Still outstanding: 30 synthetic learners in under two minutes, a PostgreSQL row check, an interrupted upload and retry, and a shared-device account switch while a mark is still unsent.

## 22 November 2026 · Next.js 16.4.6

- Next.js was upgraded from 16.4.2 to 16.4.6 in `ce99436`. The branch was `fix/day20-nextjs-security`. It was merged on 27 November 2026 in pull request #2 (`673f1e1`).
- The commit message is `fix: upgrade Next.js to 16.4.6`. It does not name an advisory. This note does not add one.

## 23 November 2026 · Teacher handoff recipient

- A director or administrator names the incoming teacher when switching a teacher off or ending a section assignment. This behaviour is in `bc0021e`.
- If a director names nobody, that director receives the report. An administrator's blank choice works only when the centre has exactly one active director.
- The named teacher is added to the current classes so they can open the report. The departing teacher's class rows are kept and closed immediately, including one that started today, so switching the account back on does not reopen them. Giving that teacher the same section again the same UTC day is refused with a clear message. An ordinary section reassignment that started today still lasts until the end of that UTC day.

## 26 November 2026 · Section assignments in one place

- Staffed and unstaffed sections are managed in one place, Manage section assignments (`8e1ad54`).
- A director or administrator can assign an active teacher to a section that has no current teacher. That assignment starts today, does not create another handoff report, and leaves older assignment rows and reports unchanged.
- A shared display name is shown with the teacher's email so accounts such as the synthetic Lock Test teachers can be told apart.

## 27 November 2026 · Learner-level export screen

Committed in `2e533c1` at 00:53 +08.

- Aggregate CSV and PDF remain the usual grant export.
- A pseudonymized learner-level file is offered only when an active funder requirement is stored. The Export page does not collect a funder name.
- Before that file can be downloaded, the director or administrator must confirm that it is still sensitive and is not anonymous. The server refuses the download without that confirmation.
- The audit row records that the confirmation was given. It does not store the warning text, the funder reason, or a learner code.
- A director can record and turn off a learner-level requirement for their own centre. An administrator can do that for any centre. The form asks for an explanation and an optional short reference. It does not ask for a funder name. Turning the requirement off blocks the next learner-level download.
- The saved explanation cannot be edited. Turning a requirement off does not change that text.
- The Export page puts the aggregate download first. Recording a requirement stays in a closed section underneath. A learner-level download without the confirmation returns to this page with an error and does not start a file.

## 27 November 2026 · Private Backblaze B2 files

Committed in `c970784`. Day 10 had selected Cloudflare R2 and tested it with a stand-in. This commit is the private Backblaze B2 bucket, through its S3-compatible API. The application key is not in this repository.

- Homework files use object names that start with `submissions/`. The limit stays 1 MB. The upload link lasts 10 minutes. The download link lasts 2 minutes. The server still checks file type, size, and SHA-256.
- A teacher can upload a course PDF of up to 25 MB or an MP3 of up to 20 MB. Those object names start with `course-resources/`. The course file is listed only after the server has checked its size, type, and checksum. The upload link lasts 60 minutes. The download link lasts 2 minutes.
- The five settings are `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`, and `OBJECT_STORAGE_SECRET_ACCESS_KEY`.
- The bucket is configured. A course PDF upload and a learner download of that file were checked by hand. Automated tests still use a stand-in store. That hand check does not cover every homework file type, an interrupted homework upload, or every permission case on the live bucket.

## 28 November 2026 · UX Stage 2 role homes

These are not extra days of the original plan. The commits are on `main`.

- Pull request #3 (`01fa9db`) added the shared role menu. A teacher sees **Home**, **My sections**, **Attendance**, and **Gradebook** on the bar. **Materials** is on that bar on a wider screen and inside **More** on a narrow screen. **More** also holds **Save a grade or note**, **Conflicts**, **Handoff reports**, and **This phone**.
- Pull request #4 (`d740909`) reorganised the learner home around daily learning tasks.
- Pull request #5 (`64f0c8e`) shows the teacher's offline jobs as cards on the home page: save a grade or note, review conflicts, and handoff reports. Assigned sections are not listed on that home page.
- Pull request #6 (`63fc6bf`) reorganised the director home around centre operations.
- Pull request #7 (`7fb2849`) reorganised the administrator home around sections and accounts.

## 28–30 November 2026 · UX Stage 3

Five packages were merged. They change how existing jobs are shown. They do not add quizzes, learner erasure, or a production deployment.

- Package A, pull request #8 (`ca1435e`, 28 November 2026). On the signed-in attendance sheet, a chosen status says **not saved yet**, a mark kept on the phone says **on this phone**, and a mark the server has says **on the server**. **Save attendance** stays under the scrolling class list. The week being viewed marks **Today**. The installed kiosk can still say **Saved:** for a mark that is only on the phone.
- Package B, pull request #9 (`694b7bb`, 28 November 2026). The gradebook shows a waiting phone mark in the box. **Save marks on this phone** and **Send saved edits** stay separate. Typing stays off until this visit has read the phone. On a narrow screen the gradebook is one card per learner.
- Package C, pull request #10 (`65867e6`, 29 November 2026). Homework feedback stays on the task that produced it. A file still on the learner's phone is **Waiting on this phone**. The learner sends it with **Send pending submissions**. Removing a course material asks first, and says people who use the course will no longer be able to open it.
- Package D, pull request #11 (merged as `b9307dd`, 30 November 2026, including `22f0620`). Performance numbers are labelled lines below 1280 pixels and tables from 1280 pixels. The reading column is centred on the wider page. The calculations are unchanged.
- Package E, pull request #12 (`7f202ee`, merged as `e1cf2f6`, 30 November 2026). Check-in suggestions are shown before the run form and the Watch and High form. Switching an account off, and reassigning a section, each ask for confirmation before the change. The **This phone** count says it is practice records plus attendance waiting to send, and that grades, notes, and homework are not in that count. The audit log shows plain labels such as **Viewed** and **Check-in suggestion**. The stored codes are unchanged.

A full validation reported for `e1cf2f6` passed 596 Vitest tests in 72 files, 67 pytest tests, ESLint, and the production build. This changelog entry did not re-run those commands. It is not a release, and it is not a claim that the project is ready for a real centre.

## December 2026 · Course offering architecture

This work was developed on `feat/course-offering-architecture` and merged to `main` in pull request #20 (`2df6218`, 3 December 2026). It is part of the software described for the educator feedback release. It was not published as its own GitHub Release, and `package.json` stays at 0.1.0. No centre has piloted it.

- A course stays the catalogue subject. A section is the learner group. A course offering is one subject taught to that group. Teachers are dated rows on the offering. Learners still enrol in the group and then open each active subject.
- Directors and administrators create offerings, assign teachers to an offering, and retire a subject without deleting its history.
- Teachers open one workspace for each subject they teach. Learners see each active subject, including a second subject when an older course link is still stored on the group. A retired subject is not listed as available.
- The weekly timetable keeps one table. A class is refused when it overlaps the same subject, the same group, or the same teacher. A class that remains on a retired subject can still occupy the teacher. Cancelled classes do not.
- A handoff pack is one subject. Switching a teacher off closes that teacher's current offering assignments and writes one pack per offering. Assigning a replacement uses the same teacher double-booking check. A group with no subject is not treated as a subject waiting for a teacher.
- `Section.courseId` and `SectionTeacher` are still in the database. New handoff and staffing screens use the offering. Older handoff packs that do not name an offering are left unchanged. A teacher cannot open those packs. A director of the centre still can.
- Decision 15 and Decision 16 in `docs/DECISIONS.md` record the choice. The original requirements in `docs/PRD.md` were not rewritten.

## 16–17 December 2026 · Parent portal, Myanmar draft, and Spreadsheet Tools

The following features were merged into `main` before the `v0.1.0` tag. They are recorded here as implemented functionality; they do not indicate centre adoption or a pilot agreement. The development log contains the detailed chronology.

- Parent portal. Pull request #23 (`174a733`, 16 December 2026), feature commit `7211c9f`. An active centre director creates a parent account and links it to children at that centre. Parents sign in at `/sign-in/parent`. They can open only those linked children, and only for attendance, upcoming classes, homework handed-in status, and settled marks. They cannot open staff progress notes, risk flags, handoff reports, grade comments, or an unlinked child. The maintainer later recalled manually checking the Family Update refinements. Related automated checks included 31 tests across five files. No separate merge commit for the later layout refinements is identified in this changelog.
- Myanmar draft. The same pull request added the `lms-locale` cookie, with `en` and `my`. English remains the reference wording. The Myanmar catalogue is an AI-assisted draft. A native Myanmar-speaking educator has not reviewed it.
- Spreadsheet Tools. A teacher or a centre director can export a roster, an attendance sheet, or a gradebook as CSV and open a print view. A teacher may export only a subject they are assigned to. A centre director can import a confirmed roster CSV. A centre director, or a teacher assigned to that subject, can import a confirmed attendance CSV. Administrators and parents cannot open these tools. These are operational files, separate from the pseudonymized donor exports. The development log records the manual checks as completed by the maintainer. This entry does not attach screenshots.

## 18 December 2026 · Educator feedback description for v0.1.0

Documented in [docs/releases/v0.1.0.md](docs/releases/v0.1.0.md). Automated checks were recorded against application commit `f0e6db4` (18 December 2026). The documentation was merged into `main` in pull request #26 (`324a805`). The annotated Git tag `v0.1.0` points at that merge. Later documentation on `main` is not in the tag. Whether a GitHub Release webpage exists was not verified. The description is for demonstrations and educator feedback. It is not a hosted deployment or a pilot agreement.

Work already on `main` at `f0e6db4` includes the family portal, an AI-assisted Myanmar draft, Spreadsheet Tools, the Day 2 test fixes, and the React hooks lint cleanup. The release note records the automated results from that commit and separates them from manual checks the maintainer reported. It does not add a centre endorsement. Documentation commits after `324a805` updated this changelog, the README, the release note, and the development log. They did not retag `v0.1.0`.
