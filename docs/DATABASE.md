# Database

This database holds the Phase 1 records for learning centers: people, classes, attendance, grades, notes, and the bookkeeping needed to sync a phone that was offline. A center-owned row stores a center id, so one database can hold more than one center. The normal demo seed currently creates one center.

The app talks to PostgreSQL through [Prisma](https://www.prisma.io/) 7.10. Prisma is the tool that turns `prisma/schema.prisma` into tables and into TypeScript queries. Prisma 8 was a release candidate when this was added, so the project stays on 7.10.

The connection string lives in `.env` under the name `DATABASE_URL`. That file is not committed. `.env.example` lists the name without a real password.

## What is stored, and what is not

A learner row stores a learner code, a first name or nickname, an age band, and the section they attend. A center can turn on two optional facts: gender (a short fixed list) and a phone number for the director. The phone table stays empty unless that center has switched the phone field on. The demo center has not.

These things are not columns, and the tests check that they stay absent:

- home address
- exact birth date
- identity-document numbers
- immigration or legal status
- a free-text box for family circumstances

An absence can use the reason “family circumstances,” but that is only a label. The database has nowhere to type the details. Progress notes and grade comments are for schoolwork. They are length-limited so they are a poor place to store a life story, and the screen that writes them later must say so.

Accounts are switched off, not deleted. A teacher who leaves keeps their old attendance and notes.

## Three ways a phone sends data

A version vector is a small scoreboard: each phone has a count of how many times it has saved that record. The app compares scoreboards. It does not trust the clock on the phone, because those clocks are often wrong.

| Kind of record | Examples | What happens offline | If two phones disagree |
| --- | --- | --- | --- |
| Append-only event | Attendance | The phone stores a new event with its own `clientEventId`. | They do not disagree. A correction is another event. The server keeps both. |
| Editable record | Grade, progress note | The phone reuses the same record id and bumps its own count on the version vector. | The server keeps both full copies, marks a conflict, and shows the copy it received later until a teacher chooses. |
| File upload | Homework photo | The photo waits in its own queue. It is not inside the JSON batch. | A retry uses the same `clientSubmissionId`, so the gradebook does not grow a second row. |

JSON sync is the compressed batch of attendance, grades, and progress notes. The schema also allows a `LESSON_PROGRESS` label and a separate note-view receipt. No phone workflow currently saves lesson completion or sends it in that batch. Note-view receipts are implemented, and they are not lesson progress. The file queue is a different table with no link to that batch. A slow photo must not block the attendance batch, and the database never stores the photo bytes. It stores the size, the MIME type (what kind of file it is), a checksum (a fingerprint of the bytes), and a private storage key. The key is not a public web link.

`syncedAt` means when the server received that row or that version. `deviceRecordedAt` and `recordedAt` are the phone’s clock, kept so a person can read them, not so the software can sort them.

## How the tables connect

A foreign key is a link the database refuses to break. An index is a shortcut for a search the app does often, such as “attendance for this session” or “open conflicts.”

The three diagrams below are a subset of the tables. They show the learner group, the subject offering, and the optional offering link on a class or a task. Spreadsheet Tools write CSV files and print views. They do not add spreadsheet tables. The full set, including funder requirements, audit rows, and sync conflicts, is in `docs/architecture.md`.

```mermaid
erDiagram
  Center ||--o{ User : has
  User ||--o| LearnerProfile : "student account"
  Center ||--o{ Course : offers
  Course ||--o{ CourseOffering : "taught as"
  Section ||--o{ CourseOffering : studies
  Section ||--o{ Enrollment : includes
  LearnerProfile ||--o{ Enrollment : joins
  CourseOffering ||--o{ OfferingTeacher : "staffed by"
  User ||--o{ OfferingTeacher : teaches
  Course ||--o{ Resource : "course-wide file"
  CourseOffering |o--o{ ClassSession : "optional subject meeting"
  ClassSession ||--o{ AttendanceRecord : records
  LearnerProfile ||--o{ AttendanceRecord : "marked for"
```

```mermaid
erDiagram
  Section ||--o{ Assignment : sets
  CourseOffering |o--o{ Assignment : "optional subject task"
  Assignment ||--o{ GradeEntry : "graded in"
  LearnerProfile ||--o{ GradeEntry : receives
  GradeEntry ||--o{ GradeEntryVersion : "keeps copies"
  Assignment ||--o{ Submission : "files for"
  Submission ||--o| FileUploadQueueItem : "retries via"
  LearnerProfile ||--o{ ProgressNote : "noted about"
  ProgressNote ||--o{ ProgressNoteVersion : "keeps copies"
  SyncConflict }o--|| GradeEntryVersion : "version A or B"
  SyncConflict }o--|| ProgressNoteVersion : "version A or B"
```

```mermaid
erDiagram
  Section ||--o{ HandoffReport : "group of the pack"
  CourseOffering |o--o{ HandoffReport : "subject of a new pack"
  HandoffReport ||--o{ TransitionProfile : "one page per learner"
  TransitionProfile ||--o{ TransitionProfileNote : cites
  ProgressNote ||--o{ TransitionProfileNote : cited
  LearnerProfile ||--o{ RiskFlag : "may flag"
  Center ||--o{ AuditLog : records
  Device ||--o{ JsonSyncBatch : uploads
  JsonSyncBatch ||--o{ JsonSyncItem : contains
```

## People and the center

### Center

One center row. The normal demo seed creates a single row named Demo Learning Center, code `DEMO`. The timezone is an IANA name. The timetable uses it to show class times, and a donor export uses it to turn the reporting period and class instants into calendar dates. Saved timestamps stay in UTC, which is a shared clock that does not shift with a phone’s settings.

The center also stores the starting risk levels from the requirements (Watch at 40, High at 70) and the export minimum. A figure based on fewer learners than that minimum is hidden, including a count of zero. The default minimum is 5, which is shown as “<5”. The export refuses a saved minimum below 2 or above 100. Those are settings, not personal data.

### CenterOptionalField

One row per optional fact, per center, with an on/off switch. The demo center allows gender and does not allow a phone number. A database rule rejects a gender or phone row when the switch is off.

### FunderRequirement

A saved decision that learner-level export rows are required. The row stores a short reference, the explanation, whether the same pseudonym may be reused across reports, who recorded it, when, and whether it is still active. The older `funderName` column is still required by the table. The Export page does not ask for a name and stores "Not recorded" there. The demo seed does not contain one. A learner-level export looks for an active row. It does not trust an id typed into the request. The explanation stays on this row and is not copied into the audit log.

The Export page lists the history, records a new requirement, and turns one off. Turning it off blocks the next learner-level download. The download itself still needs a separate confirmation. The explanation cannot be edited after it is saved.

### User

A login for a student, teacher, center director, admin, or parent. `active` is the on/off flag. Turning it off sets `deactivatedAt` and keeps the row.

Staff and parents have an email and a password hash. Learners do not. A parent signs in at `/sign-in/parent`. Only an active centre director creates that parent account. A hash is a scrambled form of the secret that cannot be read back. This project uses Node’s built-in `scrypt`. Sign-in checks that same format. Maintained alternatives are `bcrypt` and `argon2`. Argon2 needs a native add-on, so the project stays with scrypt unless the hashes are deliberately rotated.

Staff sign in with email and password. Learners sign in with a learner code and a 4-digit PIN. The PIN is hashed the same way. The PIN itself is not stored. Five wrong tries lock that account for 15 minutes. Unknown emails and unknown learner codes get the same message as a wrong password, so the form cannot be used to discover which accounts exist.

A signed-in browser gets a sealed cookie from the `iron-session` library. The cookie holds a session id. The session row can be revoked on sign-out, so a copied cookie stops working. A session ends after 8 hours, or after 30 minutes with no use. Deactivated accounts cannot sign in.

The demo password for every staff account is `demo-password`. The demo PIN for every learner is `1234`. They are for this fake center only.

### AuthSession

One row per sign-in. `revokedAt` is set on sign-out, when the session goes idle, when the 8 hours are up, and when a password or PIN is changed.

### LoginThrottle

A counter for failed sign-ins. The key is a hash of the attempted email, learner code, or network address, not the raw value. Five failures set `lockedUntil` 15 minutes ahead. The row has no centre column. The demo seed removes only the known DEMO account keys. A network-address lockout, an unknown-account lockout, and every other centre’s lockout stay in place.

### DeviceHandover

A short note written by staff when a shared phone still has records that have not been sent. The records stay on the phone. This table does not contain them, and it does not contain a PIN or a password.

### LearnerProfile

The learner’s code (`LNR-0001` in the demo), nickname or first name, age band, and PIN hash. The age band is a range such as 12–14, never a birthday. The center id is repeated here, on purpose, so a learner query does not have to join the account table. A database rule keeps it equal to the account’s center.

### GuardianLink

One parent account linked to one learner in the same centre. The link is usable only while `revokedAt` is empty. Revoking a link keeps the row and sets that time. Linking the same pair again clears `revokedAt` instead of inserting a second row. The director who created the link is stored on `createdById`. A parent can open only learners with an active link.

### LearnerOptionalGender and LearnerOptionalContact

Split out so a dump of the main learner table does not include a phone number. Gender is one value from a fixed list. The phone table is the only place a phone number can go, it is meant for the director, and it must never be exported. The demo seed inserts no phone numbers.

### Device

A phone or laptop that syncs. Its id is the name used inside a version vector. The demo has a morning kiosk phone, an afternoon kiosk phone, and an office laptop.

## Classes

### Course

A subject in the centre catalogue for one year and semester. The demo course is “Demo English and Number Sense” for 2026, semester 1. A course is not a learner group.

### Section

A learner group. Learners enrol in a section. The group can study more than one subject. `courseId` is an older optional link kept for course-page section creation, the centre check, the section-name rule, and older materials. It is not the list of subjects a learner sees. The demo still has Morning Group and Afternoon Group, with 15 learners each, and those rows still point at the demo course.

### CourseOffering

One course taught to one section. A group with English and mathematics has two offerings. `active` false means the subject is retired: it is not offered as current work, and a retired subject's future class can still occupy a teacher. The pair of section and course is unique.

### OfferingTeacher

The teaching assignment for one offering, with a start date and an optional end date. An empty end date means the row is still open. More than one teacher may be open on the same offering. There is no primary-teacher column. `accessClosed` is set only when that teacher's account is switched off. A normal end leaves the flag false. Ending one offering does not end the same teacher's other offerings. New staffing and handoff writes go here. The row is kept. It is not deleted to make room for the next teacher.

Switching a teacher off closes each current offering row for that teacher. A named replacement is a new row on each affected offering, and only when that offering is still active. The same timetable clash check used for classes runs before that new row is saved.

### Enrollment

The link between a learner and a section, with a start date and a status: active, withdrawn, or completed. A learner can appear only once in the same section. Withdrawing requires a withdrawn date. Completing an enrollment stores `completedOn`, the last day that learner was enrolled, including that day. Older completed rows can still have an empty `completedOn`, because there was no reliable date to copy. `updatedAt` is not used as that date. Donor exports count a person once even when they are in two sections. An active enrollment stays open. A withdrawn enrollment includes the withdrawn date. A completed enrollment includes `completedOn`. A completed enrollment with no date is left out of the registered count, and retention for that report says the completion date is missing.

### SectionTeacher

The older section-level assignment table. It is still in the database. A database trigger copies a change on this table into `OfferingTeacher` when the section has exactly one offering, using the same row id. New handoff and staffing screens do not read or write this table. They use `OfferingTeacher`. A new offering assignment is not copied back, so the two tables can disagree. The table is kept so that older rows and the trigger history are not thrown away. Dropping it is a later decision, after those rows have been compared. The demo still creates these rows, and the trigger fills the matching offering assignment when the section has one offering.

### Resource

Something attached to a course, to one offering, or to one section. Types match the requirements: PDF, text, textbook link, audio, video link, and web link. Links store a URL. PDF and audio store a private storage key, size, MIME type, and checksum. The file itself is not in the database. A course-wide file has an empty section and an empty offering, so every offering of that course can use it. A file saved for one offering can be opened only with that offering. An older group file can still be authorized when `Section.courseId` matches the file's course, or when that section has an offering of the file's course even if `Section.courseId` is empty. A file for another offering is refused.

### ClassSession

One meeting on the timetable. `sectionId` is the learner group. `offeringId` is the subject offering and may be empty on an older row. The section is the learner group that meets. The offering is the subject. A lesson link uses that offering's course. A course-wide file of that course can be linked. A file from another offering cannot. A section timetable address with no offering is not guessed when the group has several subjects. A teacher with one assigned subject is sent to that subject. A teacher with several is sent back to the subject list. Live sessions may store a join link. Cancelled sessions stay in the table so the risk score can ignore them instead of treating them as absences. The demo has twelve Monday/Thursday sessions for each section across several weeks. One of those sessions is cancelled. One is live, with a fake `example.com` link. One is pre-recorded and points at a resource.

## Attendance

### AttendanceRecord

One tap, or one correction. The row is append-only: the database rejects updates, and it rejects deletes unless a local demo reset turns on a special switch. That switch still does not allow edits.

| Field | Meaning |
| --- | --- |
| `clientEventId` | Id from the phone. Sending the same id again must not create a second row. |
| `learnerId`, `sessionId` | Who, and which meeting. |
| `status` | Present, absent, late, or excused. |
| `reasonCode` | Optional coarse reason. Present cannot have one. |
| `deviceId` | Which phone saved it. |
| `recordedAt` | Phone clock. Not used to order corrections. |
| `syncedAt` | When the server received it. This orders corrections. |
| `createdOffline` | True when the phone saved it before it could reach the server. |

The demo includes one correction. The first event says absent and its phone clock is two days ahead. The second says present. The server received the present mark later, so that is the later correction even though the phone clock looks earlier.

## Grades, files, and notes

### Assignment

A task with a maximum score. `sectionId` is the learner group. `offeringId` is the subject offering and may be empty on an older row. The kind is Paper (a mark, no file), Digital (a file the teacher grades later), Both (a paper mark now and a digital file later), or an in-class paper exam. Both is its own kind. It is not stored as Digital. Existing in-class exam rows stay. Each demo section has four: a homework, a quiz, a photo homework, and a midterm. The gradebook shows every kind in one table. The mark is still a `GradeEntry`. A file upload stays a separate queue.

### GradeEntry

The mark the gradebook shows now. The `id` is created on the phone the first time the mark is saved, and every later edit of that same mark uses the same id.

It carries the same sync fields as a progress note:

- `deviceId`
- `versionVector`
- `deviceRecordedAt`
- `syncedAt`
- `createdOffline`

There is one current mark per learner per assignment. A short academic note is allowed. It is not a place for family details.

### GradeEntryVersion

A full copy of a mark each time one is saved, including both sides of a conflict. These rows are append-only. `preservedFromConflict` is true when the copy exists because two phones disagreed.

The demo has one open grade conflict. One phone saved 16. The office laptop saved 14. The laptop copy reached the server later, so the gradebook shows 14, and both copies remain.

### Submission

Metadata for one digital homework file. `clientSubmissionId` is the phone’s id for that upload. A retry with the same id and the same size, type, and checksum reuses this row. A retry with different details is refused. `uploadState` is queued, uploading, stored, or failed. The private `storageKey` is an opaque cupboard path, not a public web address and not the file itself. The checksum, size, and MIME type are the claim made at the start. The server marks the row stored only after it has read the stored bytes, checked the size, and calculated the SHA-256 itself. There is no column for the file bytes.

The demo checksums are the SHA-256 fingerprint of a short fake label, not of a real photo. SHA-256 is a standard fingerprint function built into Node. The four demo rows are photo metadata for the morning photo homework. Three say stored. One is still queued.

### FileUploadQueueItem

The retry line for those files. It points at one submission and tracks attempts and a short error code. It does not point at a JSON sync batch. The gradebook can show “queued” without reading this table. The worker that retries uploads can read this table without mixing photos into the attendance batch.

### LessonProgress

Whether a learner finished a class session: not started, in progress, or completed. A completed row must have a completion time. The others must not. This is a status flag, not a version-vector record. The `LESSON_PROGRESS` label exists on the JSON sync enum, but no phone workflow currently saves or synchronizes lesson completion. Seed data and tests can write rows, and a handoff report can read them. The optional section checklist stays deferred until an offline update rule exists for two phones changing the same learner and session.

### ProgressNote

A teacher’s academic note, plus skill-gap tags: reading, writing, speaking, number sense, or one center-owned custom tag. New saves store that tag’s id. Older rows keep their free-text `customSkillLabel`, including the synthetic “map reading” label, and leave the tag id empty. A deactivated tag stays readable on those notes and cannot be chosen for a new save. The label is not copied into `AuditLog`.

The sync fields match `GradeEntry` exactly, including the stable `id`. The demo includes one open note conflict with the same shape as the grade conflict: two preserved copies, and the gradebook-style current row matches the copy the server received later. The phone clock on that shown copy is the earlier clock, on purpose.

### ProgressNoteVersion

Append-only history for notes. Same sync fields as `GradeEntryVersion`, plus the note text and skill tags.

## Handoff, risk, and audit

### HandoffReport

One transition pack for one course offering. A teacher who leaves two subjects gets two packs. Each new pack stores that offering's id. Meetings, homework, grades, and notes in the pack are limited to that offering. Learners are the learners enrolled in the group. A pack does not include another subject's grades or private notes. `offeringId` may be empty on a pack created before this change. Those packs are not given an offering later, because a section-wide pack can contain more than one subject and guessing would be wrong. A director of that centre can still open them. A teacher cannot open a pack that has no offering, even when they teach one subject in that group. If a centre director names nobody, that director receives the new pack. An administrator's blank choice uses the centre's only active director, and is refused when the centre has none or more than one. A co-teacher is not chosen automatically. The previous offering assignment is not deleted. Deactivation sets the end date and `accessClosed`. An ordinary reassignment sets the end date and leaves `accessClosed` false. An assignment that started on the same UTC day then ends on that day and stays current until the day is over. An offering with no current teacher can receive a new assignment row. That row starts today and does not create a pack. A group with no offering is not listed as a subject waiting for a teacher.

The demo includes one report for the afternoon group, dated the day Teacher Two takes over from Teacher Three. Switching a teacher off, or ending their section assignment, now builds a report in the same database transaction. `sourceKey` makes a repeated request return the existing pack instead of a second one. The seed report uses the key `seed:afternoon-teacher-three`.

### TransitionProfile

One learner’s page inside that report. The requirements call this the Student Transition Profile. It stores counts and a trend label, not a copied essay. Notes stay in `ProgressNote` and are linked, so a later reader opens the real note.

A new profile stores the Day 11 attendance and grade rules from docs/DASHBOARD_METRICS.md, plus the note-version ids that existed at that moment. The seed’s trend label still compares the first two scores with the last two. That older demo row does not use the dashboard rule, and its `countsStored` flag stays false.

### TransitionProfileNote

The link between a transition page and the notes that were included. A link table exists so the report does not paste note text into a second place.

### RiskFlag

A suggested check-in for a director. It stores a score, a level, the reason codes, the plain-language reasons, and the numbers that were used. It does not store a name inside the score. The row points at the learner so the director’s screen can show a nickname. The Python service receives a learner code and numbers, not the nickname.

A score is empty when the level is “insufficient data”. That empty score is intentional. It is not stored as zero. Watch and High use the center’s levels from the moment of the run, so a later change does not rewrite an older flag. The weights stored on the flag are the approved 0.5, 0.3, and 0.2. The calculation version is stored so a later formula can be told apart from this one.

A dismissed flag must have a short reason from a fixed list: not needed, already supported, or the records look wrong. There is no free-text family field. A finished check-in may keep one optional operational note of at most 160 characters. That note is not copied into `AuditLog`.

The seed does not invent scores.

### RiskScoringRun

One click of “Run risk assessment”. The idempotency key stops a double tap, or a retry after a dropped connection, from saving a second copy for the same click. A later click uses a new key, so the older flags stay. Daily scheduling is not a row in this table. The hosting platform is not chosen yet, so there is no production schedule.

### AuditLog

Append-only list of who viewed or changed grades, notes, handoff reports, risk flags, exports, and related records. `metadata` may hold ids and field names. It must not hold names, note text, learner codes, or custom tag labels. A progress-note view stores `{ "source": "online" }` or `{ "source": "offline", "clientEventId": "..." }`. `at` is the server time. An offline view’s phone clock is not copied into this row. Opening the teacher records list does not record a view and does not send the note text to the phone. A view is recorded when one note is opened. Reloading that page needs a connection: the phone does not keep a copy of the page, so a fresh load cannot show notes while the connection is down. Note text from a note already opened stays in that open page's memory only. It is not written into the phone's view queue. The seed writes five “account created” rows whose metadata is only `{ "source": "synthetic-seed" }`.

## Sync bookkeeping

### SyncConflict

One clash between two saved versions. `state` is open or resolved. `resolution` is empty while it is open, and otherwise says the teacher kept the later-received copy, kept the other copy, or merged them.

A database rule requires both preserved versions, and requires them to be the same kind of record. A grade conflict points at two `GradeEntryVersion` rows and at the parent grade. A note conflict points at two `ProgressNoteVersion` rows and at the parent note. The other pair of columns stays empty. `shownGradeVersionId` or `shownNoteVersionId` is which preserved copy the screen shows meanwhile. It has to be one of the two copies.

### JsonSyncBatch and JsonSyncItem

One compressed JSON upload, and the records inside it. The phone currently sends attendance, grades, progress notes, and note-view receipts. The `LESSON_PROGRESS` label is on the enum, and the `LessonProgress` table exists, but no phone workflow saves or synchronizes lesson completion. File uploads cannot be in the batch. `clientMutationId` plus the device id is unique, so a retry does not apply the same save twice. The demo stores two small batches, one per kiosk phone, each with two attendance items already marked applied. The compressed size is a stand-in number. The gzip bytes are not stored.

## Demo data

All of it is fake.

| Item | Demo value |
| --- | --- |
| Center | Demo Learning Center (`DEMO`) |
| Admin | `admin@demo.invalid` |
| Director | `director@demo.invalid` |
| Teachers | `teacher.one@demo.invalid`, `teacher.two@demo.invalid`, `teacher.three@demo.invalid` |
| Extra teachers | `teacher.four@demo.invalid` through `teacher.nine@demo.invalid`. Each has a separate class and three learners (`LNR-0401`–`LNR-0403`, then `0501`, `0601`, `0701`, `0801`, and `0901`). Added with `npm run db:seed:teachers`, which does not change existing rows. |
| Staff password | `demo-password` |
| Learners | Demo Learner 01–30, codes `LNR-0001`–`LNR-0030` |
| Learner PIN | `1234` |
| Sections | Morning Group and Afternoon Group |
| Calendar | Mondays and Thursdays for 12 sessions, one cancelled |

Emails use `.invalid`, which is a reserved ending that does not deliver mail.

Re-running the seed deletes and rebuilds the `DEMO` center only. That includes the six extra teachers if they were added afterwards. Add those teachers again with `npm run db:seed:teachers` after a reseed. Do not put them in `prisma/seed.ts`. The seed does that in fifteen transactions, one after another. Reset is first. It turns on `app.allow_demo_reset` for that transaction only, so the append-only tables can be cleared. The switch ends when Reset commits. The later transactions insert the replacement rows and do not set the switch. Application code must not set that switch.

Never run `npm run db:seed` against a database that holds a real centre. The seed is synthetic demo data, and it still replaces the entire `DEMO` centre. If a centre coded `DEMO` is present, the reset removes sign-in lockout rows only for the known DEMO accounts: the five demo staff emails and learner codes `LNR-0001` through `LNR-0030`. A lockout for a network address stays, because phones on that address may belong to another centre. A lockout for an unknown email or learner code stays, because that hash cannot be tied to `DEMO`. Lockouts for every other centre stay as well.

## How to look at it

This computer did not have PostgreSQL installed. Local development uses Prisma’s own Postgres server, started with `npx prisma dev`. It speaks the normal Postgres protocol. Prisma’s local server currently names the database `template1`. That name is only a local quirk. A hosted database should use a normal name such as `open_lms_refuge`.

Prisma 7 reads `DATABASE_URL` in `prisma7.config.ts`, not in `prisma/schema.prisma`. That file loads `.env` and passes `process.env.DATABASE_URL` to Prisma. A `DATABASE_URL` already set in the shell wins over `.env`. `npm run db:migrate` is `prisma migrate dev`. Prisma finds `prisma7.config.ts` on its own, so that local command uses the same URL. Do not point it at a hosted database. `migrate dev` can ask questions and can offer to reset the database. It also needs `SHADOW_DATABASE_URL` when the local Prisma server is in use.

1. Start the local database: `npx prisma dev --detach --name open-lms-refuge`
2. Run `npx prisma dev ls` and copy the TCP address into `.env` as `DATABASE_URL`. Copy the shadow address into `SHADOW_DATABASE_URL`. The shadow database is a scratch copy Prisma uses while checking migrations. A normal PostgreSQL install can leave `SHADOW_DATABASE_URL` unset.
3. Create the tables on this computer: `npm run db:migrate`
4. Load the fake data: `npm run db:seed`
5. Open the tables: `npx prisma studio`
6. Run the checks: `npx vitest run tests/phase1-schema.test.ts`

## Hosted migrations

A hosted database, such as Neon for a synthetic demo, does not use `npm run db:migrate`. The production command is:

```bash
npm run db:migrate:deploy
```

That runs `prisma migrate deploy --config prisma7.config.ts`. `migrate deploy` applies the migration files already in `prisma/migrations`. It does not open a shadow database, it does not ask what to do if the schema and the files disagree, and it does not reset the database.

Run it by hand from a trusted computer. Do not put it in a Vercel request, a page load, or the running web app. The website only reads and writes rows. It must not migrate.

Use two different Neon addresses:

- The command above needs Neon’s direct address, the one that is not the pooled host. Put that address in `DATABASE_URL` for this command only. Do not set the Vercel app to that direct address.
- The Vercel app needs Neon’s pooled address in its own `DATABASE_URL`. Set `DATABASE_POOL_MAX=1` there. Each running copy then opens one connection. If `DATABASE_POOL_MAX` is left unset, production still uses 1. It does not use the PostgreSQL driver’s default of 10. A normal local database can still set a larger whole number. `npx prisma dev` on this computer should keep `DATABASE_POOL_MAX=1`.

Before you run the command, read the host name in the URL you are about to use. Do not read the password aloud or paste it into a note. Confirm three things: it is the intended Neon project, it is the direct host rather than the pooled host, and it is not the local Prisma address in `.env`. If the shell has no `DATABASE_URL`, the config file loads `.env`, and a production URL left in that file would make the next local `npm run db:migrate` hit the hosted database.

`npm run db:seed` stays a local demo command. Do not run it on a database that contains real centre data.

In Prisma Studio, open `attendance_records` and search for `demo-att-morning-2-4`. You should see two rows for the same learner and session. Then open `sync_conflicts`. You should see two open rows, each pointing at two different version ids.

Sign-in, the offline phone, attendance sync, grade and note conflicts, the risk service, and donor exports now use these tables. How those pieces fit together is described in `docs/architecture.md`. This page remains the table-by-table guide.
