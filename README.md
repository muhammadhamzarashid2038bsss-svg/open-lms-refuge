# Open LMS Refuge

Open LMS Refuge is an open-source school management system and learning app for community learning centres that teach refugee learners. It is built for shared phones, weak internet, small mobile-data budgets, volunteer teachers who change often, and families who have strong reasons to limit what a centre stores about them.

It is a working prototype, not a finished product in daily use at a centre. **Learning Space v0.1.0 — Educator Feedback Release** is the name for demonstrations, controlled evaluation, and educator feedback. It is not a production deployment and not approval to store real learner records. No learning centre has formally committed to adoption or a pilot. The description, the limits, and the checks are in [docs/releases/v0.1.0.md](docs/releases/v0.1.0.md). Those automated checks were run on application commit `f0e6db4` (18 December 2026). The release note was merged into `main` afterwards. The sections below say what works, what only partly works, and what is still planned.

## Why this exists

Standard learning platforms such as Moodle and Canvas often assume that students have a laptop, reliable Wi-Fi, and the documents needed for formal school. For many refugee learners in Malaysia, those assumptions do not hold.

Refugee children in Malaysia generally cannot enter the public-school system. Many depend on community learning centres run by NGOs, volunteers, and local educators, often with very little funding. Families may also lack secure documentation and have good reasons to worry about sharing personal information. A list of learner names that leaves a centre by mistake can create serious privacy and safety risks. Day-to-day classroom organisation is hard as well. Some informal schools still use WhatsApp groups to arrange lessons, share materials, and talk to learners.

I know this from my own family. While I was studying online at the University of the People on organised platforms such as Moodle and Brightspace, my sister was studying at an informal online school in Malaysia. I watched her spend hours looking for lost Zoom links in long WhatsApp chats. I watched her teachers use five minutes of a forty-minute class just to take attendance out loud. I watched her try to find PDFs and homework that had been lost in those chats.

Modern learning platforms solve many problems. They are not necessarily built for the constraints of refugee education: serious privacy concerns, unreliable internet, limited mobile data, and old or shared devices. I decided to build an open learning system for those constraints.

I contacted more than 15 learning centres by WhatsApp and email and asked for their input. Many centres are underfunded and understaffed, and some may also be careful about conversations that involve sensitive information. Almost none had time to reply. One centre was interested, but it was already busy with testing sessions and other work. Asking busy educators to explain their problems was not working. I decided to build a functioning prototype first. A real product is easier for a busy centre to review than a vague idea.

This repository does not name those centres, and it does not include their replies. [docs/USER_FEEDBACK.md](docs/USER_FEEDBACK.md) is empty until a centre chooses to give feedback that can be recorded.

## How real-world constraints shaped the design

Each large technical choice comes from a constraint a centre actually faces. The prototype is still evolving. The status table later on this page separates what works from what is only partly built.

### Weak or missing internet, and shared phones

Attendance can be recorded on the phone and sent later. The phone keeps marks in IndexedDB, a browser database, and sends them when the signed-in page can reach this app's server. A separate attendance kiosk lists classes that were opened while the phone was online, and it can record attendance offline. The installed app opens that attendance screen directly. It is an attendance screen, not a locked mode for the whole application.

Shared-phone safeguards lock the screen on sign-out so the next person does not see the previous person's classes through the app. Pending attendance is kept until the server confirms it. Confirmed marks stay on the phone as well, so a later correction still has a record to point at. The lock does not encrypt or delete those records.

### Volunteer teachers leaving

When a volunteer leaves, what they know about each learner can leave with them. A course is a subject in the catalogue. A section is a learner group. A course offering is one subject taught to that group. If an administrator or centre director switches a teacher off, the app prepares one transition report for each offering that teacher still teaches. Leaving English does not remove that teacher from mathematics. The report stores that subject's attendance, grade trend, lesson completion when those records exist, skill gaps, and a link to the progress-note version from that moment. It does not include another subject's grades or private notes. Later edits to a note do not replace that linked text.

A director or administrator chooses the teacher who is taking over that subject. That person receives the report. If a director leaves the choice blank, that director receives it. An administrator's blank choice works only when the centre has exactly one active director. The app does not guess a co-teacher or a new volunteer. Switching a teacher off closes their current offering assignments immediately, including one that started today. Switching the account back on does not reopen those rows. That teacher cannot be given the same subject again until the next UTC day. An ordinary reassignment that started today still lasts until the end of that UTC day. If a subject then has no current teacher, a director or administrator can assign an active teacher from that centre. The assignment starts today, uses the same double-booking check as the timetable, and does not create another handoff report. A group with no subject is not listed as waiting for a teacher. Older assignment rows and reports stay as they are. An older report that does not name one subject stays that way, and a teacher cannot open it. Both jobs are in one place on the director and administrator home pages: Manage subject assignments. When several teachers share a display name, the menu also shows the email address.

There is no phone screen yet for teachers to record lesson completion. The report can show lesson rows that already exist in the database, including demo data. It cannot show a checklist the teacher has no way to fill in.

### Expensive mobile data

Large JPEG, PNG, and WebP homework photos are reduced in the browser before they join the upload queue, and they stay in the same format. The target is about 500 KB when the writing can stay readable, and the hard limit is 1 MB. Smaller photos and PDFs are not recompressed.

Attendance saved on the phone is gzip-compressed before upload when the browser can do that and the compressed batch is within 32 KB. If compression is missing or the gzip result is too large while the plain text still fits, the same attendance is sent as ordinary JSON. Grade edits, progress notes, and note-view receipts are sent as ordinary JSON.

Course items that point to a video are stored as links. The app does not embed video or start it automatically.

### Privacy and fear of data exposure

Learner profiles store a learner code, a nickname, and an age band. The app has no dedicated field or form for legal status, a home address, or an exact date of birth. Sensitive details can still be typed into a progress note or a grade comment, or shown inside a homework photo. The app does not scan notes or files for that information.

Donor exports use HMAC-SHA-256 pseudonyms and small-group suppression. A count based on fewer learners than the centre's minimum, 5 by default, is shown as `<5`. These steps reduce what a report reveals. They do not make a report anonymous. A pseudonymized learner-level file must still be treated as sensitive. The Export page asks for that confirmation before a learner-level download, and the server refuses the file if the confirmation is missing. A missing confirmation stays on the Export page with an error. It does not download a file. The risk-scoring service does not receive learner names or note text. It does receive the centre's real learner code, which the centre can match back to the learner.

### Classroom organisation that currently lives in WhatsApp

Courses, learner groups, subjects, materials, and the weekly timetable live in one app. A director adds a subject to a group by creating a course offering, then assigns a teacher to that offering. A learner enrols in the group and then opens each active subject. A retired subject is not shown as available. The home card names the group on its own and lists each active subject. Materials, the timetable, the gradebook, and homework are for that subject. A course-wide file can be used by every offering of that course. A file saved for one offering stays with that offering. Learners see **Today's classes** on their home page, with a **Join** button when a live class has a meeting link. The timetable refuses a class that overlaps the same subject, the same group, or the same teacher. A teacher timetable does not show another subject just because the learners share a group. The aim is to shorten the search through old chat messages. The app does not replace WhatsApp for every conversation a centre has with families.

## Features and project phases

The product requirements in [docs/PRD.md](docs/PRD.md) sort the work into three phases: Phase 1, Pilot Core; Phase 2, Pilot & Expansion; and Phase 3, Extended Features. A row in that document is not the same as a finished screen.

| Feature | Requirement | Phase | What exists now |
| --- | --- | --- | --- |
| Staff and learner sign-in, roles, and home pages | SYS-1 | Phase 1 | Works. Staff use email and a password. Learners use a centre code, a learner code, and a 4-digit PIN. Parents use a separate sign-in at `/sign-in/parent`, also with email and a password. A parent account cannot sign in on the staff door, and a staff account cannot sign in on the parent door. |
| Courses, sections, offerings, and learning materials | LMS-1 | Phase 1. Saving a resource on the phone is Phase 2. | A course is the subject, a section is the learner group, and an offering is that subject taught to that group. Links work, and course PDFs and MP3s work when the private Backblaze bucket is configured. A course PDF upload and a learner download were checked by hand. Saving materials for offline reading is not built. |
| Weekly timetable and Today's classes | LMS-2 | Phase 1 for the schedule and links. Offline media is Phase 2. | Works for one subject at a time. Live classes can store a Google Meet, Zoom, or Jitsi link. A save is refused when it would double-book the subject, the group, or the teacher. |
| Attendance kiosk and offline marks | LMS-3 | Phase 1. Automatic tracking of online classes is Phase 2. | The kiosk and offline save exist. A save can succeed when there is enough free space and the app reads the rows back, even if the browser refuses to promise it will keep them. Without that promise, the app does not claim the browser will retain the data. |
| Attendance sync | FEAT-1 | Phase 1 | The ordinary path works in automated tests. Those tests cover compression, fallback to plain JSON, and server storage. A Chrome check on 21 November 2026 saved a mark, kept it after reload, and sent it until the waiting count was zero. On 4 December 2026 the maintainer reported a separate acceptance check: attendance for 30 synthetic learners was saved on the phone, kept after a reload, and sent without duplicate rows. The strict target of finishing that send in under two minutes was not established. Android sign-in and navigation were checked on local HTTPS. Android offline attendance synchronization was not conclusively demonstrated. These manual results are the maintainer's report. This repository does not include screenshots or device logs for them. A direct PostgreSQL row check of one attendance save, an interrupted attendance upload and retry, and an account switch that leaves an unsent mark are not recorded as their own checks. An earlier sentence on this page recorded a maintainer report that offline attendance and synchronization worked on Android and was shown at an MRLC presentation. The 4 December development-log entry says Android offline attendance synchronization was not conclusively demonstrated. Both records are kept. Neither is treated as disproving the other. No log in this repository establishes Android offline sync, so this page does not present it as confirmed. The MRLC presentation was a demonstration, not a centre adoption. |
| Shared-phone lock and handover | SYS-1 | Phase 1 | The screen lock and a staff handover note exist. Local records are not encrypted or deleted on sign-out. |
| Grades, homework files, and the gradebook | LMS-4 | Phase 1 | **Save marks on this phone** keeps a grade on the phone. **Send saved edits** sends it. Homework files go to the same private Backblaze B2 bucket, under `submissions/`. A file still on the learner's phone is **Waiting on this phone** until they tap **Send pending submissions**. Not every homework file type has been uploaded to that bucket by hand. |
| Progress notes and skill gaps | FEAT-2 | Phase 1 | Works, including offline edits and conflicts. Custom skill tags are chosen from a centre list. |
| Teacher handoff reports | FEAT-2 | Phase 1 | A report is created for each offering when a teacher is switched off or one subject assignment ends. A director names the incoming teacher, or receives the report if nobody is named. An administrator's blank choice needs exactly one director at that centre. An offering with no current teacher can be given a teacher later, without a new report. An older report with no offering stays unchanged, and a teacher cannot open it. |
| Performance dashboard | LMS-7 | Phase 1 | Works for assigned teachers and the director of that centre. |
| Risk score and check-in suggestions | FEAT-3 | Phase 1 | Works when the Python service is configured and a director starts a run. There is no daily automatic run. |
| Donor CSV and PDF exports | FEAT-4 | Phase 1 | Aggregate export is the default for a director or admin. The Export page can record and turn off a learner-level requirement without a funder name. The saved explanation cannot be edited. A learner-level file also needs that requirement to be active and an explicit confirmation that the file is still sensitive. A pseudonymized file is still sensitive. It is not anonymous. |
| Parent and guardian portal | Added in December 2026. It is not a row in the original phase list. | In the v0.1.0 educator-feedback release | Works for an active parent and the children linked to that account. An active centre director creates the parent account and the guardian links. Teachers and administrators do not. The parent signs in at `/sign-in/parent`. The family pages are read from the server. They show attendance, upcoming classes, whether digital homework has been handed in, and settled marks for those linked children. They do not show staff progress notes, risk flags, handoff reports, or grade comments. A parent cannot open an unlinked child or the staff tools. |
| English and Myanmar | Added in December 2026. It is not a row in the original phase list. | In the v0.1.0 educator-feedback release | English is the original interface language. Myanmar is an AI-assisted draft in `lib/i18n/messages-my.ts`. A native Myanmar-speaking educator has not reviewed it. The choice is the `lms-locale` cookie, `en` or `my`. It changes the interface language. It does not change accounts or learner records. Some offline, sync, and audit sentences stay in English. |
| Spreadsheet Tools | Added in December 2026. It is not a row in the original phase list. | In the v0.1.0 educator-feedback release | A teacher or a centre director can export a roster, an attendance sheet, or a gradebook as CSV, and can open a print view of that same file. A centre director can import a confirmed roster CSV. A centre director, or a teacher of that subject, can import a confirmed attendance CSV. These files use the centre's own names and learner codes. They are operational copies. They are not the pseudonymized donor export. Importing a meeting platform's attendance report is not built. |
| Quizzes | LMS-5 | Phase 2 | Not built. |
| Low-bandwidth AI help for teachers | LMS-8 | Phase 2 | Not built. |
| Exam Integrity Suite (exam browser and photo proctoring) | LMS-6 | Phase 3 | Not built. The requirements say this needs a separate privacy review before any work starts. |

## Setup and local development

These commands are the ones defined in this repository. Development so far has used Prisma's local Postgres, started with `prisma dev`, not a cloud database. I have not re-run this full setup while writing this page. If a command fails, treat the message on screen as the source of truth and check [docs/DATABASE.md](docs/DATABASE.md) and [docs/TEST_DATABASE.md](docs/TEST_DATABASE.md).

### What you need

- Node.js and npm. The app currently uses Next.js 16.4.6, React 19, and Prisma 7, as listed in `package.json`. This repository does not pin a Node version in an `engines` field. Older notes in `docs/DEV_LOG.md` describe the setup used on those days. They are not the current dependency list.
- For the risk score only: Python. The risk-service folder was set up with Python 3.14.6. See [services/risk_engine/README.md](services/risk_engine/README.md).
- For the full automated test suite: PostgreSQL 18 on port 5433, as described in [docs/TEST_DATABASE.md](docs/TEST_DATABASE.md). The app itself does not need that test database.

### Install

```bash
git clone <your-repository-url>
cd open-lms-refuge
npm install
```

`npm install` downloads the JavaScript libraries the app needs.

### Environment file

```bash
cp .env.example .env
```

On Windows PowerShell you can copy the file with `Copy-Item .env.example .env`.

Open `.env` and replace the placeholder secrets. Never commit `.env`. The important names are:

| Name | What it is for |
| --- | --- |
| `DATABASE_URL` | The Postgres address Prisma uses. |
| `SHADOW_DATABASE_URL` | Optional. Needed for `prisma dev`. A normal Postgres install can leave it empty. |
| `DATABASE_POOL_MAX` | How many database connections one running copy may open. Use `1` with `prisma dev`. On Vercel set `1` and use Neon’s pooled address. If it is unset in production, the app uses 1. |
| `SESSION_SECRET` | Seals the sign-in cookie. At least 32 characters. The example in `.env.example` is rejected. |
| `SESSION_COOKIE_SECURE` | `true` (the default) keeps the sign-in cookie on HTTPS only. Set `false` for a production build opened over plain HTTP on a local network, and for `npm run dev` on `http://localhost`. |
| `EXPORT_SECRET` | The HMAC key for export pseudonyms. It must be 64 lowercase hex characters. |
| `RISK_SERVICE_URL` and `RISK_SERVICE_API_KEY` | Where the Next.js server calls the Python score service, and the shared key. The example key in `.env.example` is rejected. Leave the service unstarted if you are not using check-ins. |
| `NEXT_PUBLIC_APP_URL` | The address of this website. Locally that is `http://localhost:3000`. |
| `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY` | Private homework files and course PDFs and MP3s on Backblaze B2. The endpoint, region, and bucket name are in [docs/STORAGE.md](docs/STORAGE.md). Leave the key id and application key empty until you type them into `.env`. A missing or invalid value makes file upload say storage is unavailable. |

Generate a new random value for each secret. An example is in `.env.example`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Database

Start Prisma's local Postgres and leave it running:

```bash
npm run db:dev
```

That runs `prisma dev --detach --name open-lms-refuge`. Then run `npx prisma dev ls` and copy the printed addresses into `.env` as `DATABASE_URL` and `SHADOW_DATABASE_URL`. Set `DATABASE_POOL_MAX=1` for this local server.

Create the tables and load synthetic demo data:

```bash
npm run db:migrate
npm run db:seed
```

`db:migrate` runs `prisma migrate dev`. With the migrations already in the repository, it applies those migrations. It may ask a question if the schema and the migrations disagree. `db:seed` loads the fake Demo Learning Center. Re-running the seed deletes and rebuilds that demo centre only.

`npm run db:seed:teachers` adds six more demo teachers (`teacher.four@demo.invalid` through `teacher.nine@demo.invalid`) with the same password. Each gets a separate class and three learners. It does not delete or edit existing rows. Running `npm run db:seed` later still rebuilds the whole demo centre and removes those six, so run `db:seed:teachers` again afterwards.

The demo sign-in values are synthetic and are listed in [docs/DATABASE.md](docs/DATABASE.md). They include `teacher.one@demo.invalid` with password `demo-password`, and learner code `LNR-0001` with PIN `1234` at centre code `DEMO`. Do not reuse these secrets for a real centre.

`npm run db:studio` opens Prisma Studio so you can look at the tables. `npm run db:generate` regenerates the Prisma client after a schema change.

### Run the website

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use **Staff sign-in**, **Learner sign-in**, or **Parent sign-in**. Parent sign-in is a separate page. It accepts an active parent account only.

### Risk score service

This is optional. From `services/risk_engine`, follow [services/risk_engine/README.md](services/risk_engine/README.md). The service listens on `127.0.0.1:8000` and uses the same `RISK_SERVICE_API_KEY` as `.env`. The browser never calls it. The Next.js server does, and only when a director starts a check.

### Tests and production build

URL and pure logic checks that do not need the test database:

```bash
npm run test:url
```

The full Vitest suite refuses to start unless `.env.test` points at the isolated test database described in [docs/TEST_DATABASE.md](docs/TEST_DATABASE.md):

```bash
npm run db:test:verify
npm run db:test:migrate
npm run db:test:seed
npm test
```

`npm test` runs `vitest run`. The Day 16 log recorded 421 passing Vitest tests. The Day 17 log later recorded 429. The Day 19 log recorded 434. A full validation reported for commit `e1cf2f6` passed 596 Vitest tests in 72 files. This documentation pass did not re-run the suite.

Python tests, from `services/risk_engine`:

```bash
.\.venv\Scripts\python.exe -m pytest
```

The Day 14 log recorded 55 passing pytest tests. The Day 15 log later recorded 64. A full validation reported for commit `e1cf2f6` passed 67 pytest tests. This documentation pass did not re-run them.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run lint` | Runs ESLint. |
| `npm run build` | Builds the Next.js app and the service worker. |
| `npm start` | Serves the production build. Run `npm run build` first. |

The offline kiosk was checked with a production build, not with `npm run dev`. The development log says the production service worker was tested on port 3100. This repository does not define a script that chooses that port. To try it, run `npm run build`, then `npx next start -p 3100`.

## Deployment

There is no production deployment in this repository. No demo URL, host name, or production database is configured here. No private pilot deployment exists. No learning centre has formally committed to adoption. The project is not production-ready or pilot-ready. A public demonstration must use synthetic data only. On 4 December 2026 the maintainer reported an isolated restore drill: a custom-format PostgreSQL backup was restored into a PostgreSQL 18.7 test instance, the restored database had 39 public tables, and the checked row counts matched. This repository does not include that backup. The drill was not production disaster-recovery verification, and a hosted production restore has not been set up. See [docs/releases/v0.1.0.md](docs/releases/v0.1.0.md).

Development has used Prisma's local Postgres. A hosted Postgres database is the intended next step. The website on Vercel should use Neon’s pooled address and `DATABASE_POOL_MAX=1`. If that setting is missing in production, the app uses 1 connection per running copy instead of the driver default of 10. Table updates are a separate manual command, `npm run db:migrate:deploy`, using Neon’s direct address. Do not run `npm run db:migrate` or `npm run db:seed` against a hosted database. The steps are in [docs/DATABASE.md](docs/DATABASE.md). That deployment has not been completed or tested.

The requirements document names Vercel for the website, Render for the risk service, and a hosted Postgres database as a possible free-tier demo. Day 7 of the development log records that an optional Vercel deployment was skipped. Do not treat those names as a live setup.

Homework files and course PDFs and MP3s go to one private Backblaze B2 bucket through its S3-compatible API. The bucket name, region, and endpoint are in [docs/STORAGE.md](docs/STORAGE.md). Local development has those settings. A course PDF upload and a learner download were checked by hand. If the five `OBJECT_STORAGE_` values are missing, the app says file storage is unavailable and keeps a waiting homework file on the phone.

The risk service runs on this computer at `127.0.0.1` during development.
A later synthetic demo may use a public HTTPS address.
That demo must not receive real learner data.
A real-data pilot needs a separate deployment and a separate key, or a private arrangement.
See [services/risk_engine/README.md](services/risk_engine/README.md).
No Render service has been created.

If a demo server is added later, it may take a little time to wake up, so the application may respond slowly when first opened. No such server is linked from this repository today.

## Architecture

The website is a Next.js app. Pages and server checks live in the same project. PostgreSQL, through Prisma, holds the centre's records. The phone keeps a second copy in IndexedDB for attendance, grades, notes, and homework files that are still waiting to send. A service worker caches the public attendance shell so that screen can open offline. It does not cache private pages or learner records.

Attendance sync, grade and note sync, and file upload are separate. Attendance may be gzip-compressed. Grades and notes are plain JSON, with version vectors so two offline edits are both kept until a teacher resolves them. Homework bytes go to the private Backblaze bucket only when that storage is configured. Course PDFs and MP3s use the same bucket under a separate `course-resources/` name. The Python risk service receives one scoring request from the Next.js server and returns a score. It does not read the database. Donor exports are built on the server and downloaded as CSV or PDF. Spreadsheet Tools are a separate download: a roster, an attendance sheet, or a gradebook, as CSV or a print view, for a teacher or director who is allowed to see that subject. Those files are not pseudonymized. Parent pages are rendered on the server from the children linked to that parent. They are not part of the phone's attendance database.

More detail, including the five diagrams, is in:

- [docs/architecture.md](docs/architecture.md)
- [docs/DATABASE.md](docs/DATABASE.md)
- [docs/DECISIONS.md](docs/DECISIONS.md)

The scoring rules are in [docs/RISK_MODEL.md](docs/RISK_MODEL.md). What the app stores and shares is in [docs/PRIVACY.md](docs/PRIVACY.md).

## Honest implementation status

| Status | Item |
| --- | --- |
| Works | Sign-in for staff, learners, and parents, role checks, course and section materials, weekly timetable, Today's classes, the learner home week board, progress notes, skill tags, performance dashboard, aggregate CSV and PDF export, Spreadsheet Tools for an allowed teacher or director, and the audit log. Attendance can be saved when there is enough free space and the read-back succeeds. A refused browser persistence promise does not, by itself, block that save, and it is not a promise that the browser will keep the rows. |
| Works, with a condition | Risk scores, when `RISK_SERVICE_URL` and `RISK_SERVICE_API_KEY` are set and a director opens **Check-in suggestions**. Homework upload and course PDF and MP3 upload, when the private Backblaze B2 settings are present. A course PDF upload and a learner download were checked by hand. Not every storage case has been tested against the live bucket. |
| Works on the reported path | Attendance can be recorded offline and sent later. Automated tests cover compression, fallback to plain JSON, and server storage. Day 19 checked a Chrome save, a reload, and a send that brought the waiting count to zero. On 4 December 2026 the maintainer reported the same kind of functional check for 30 synthetic learners. The two-minute target was not established. Android sign-in and navigation were checked. Android offline attendance synchronization was not conclusively demonstrated. The repository has no screenshots or device logs for those manual checks. A direct PostgreSQL row check of one attendance save, an interrupted attendance upload and retry, and an account switch that leaves an unsent mark are not recorded as their own checks. An earlier sentence recorded a maintainer report that the same kind of check worked on Android and was shown at an MRLC presentation. That report is kept as history. It is not treated as confirmed, and it is not treated as disproving the 4 December log. |
| Partly works | Homework photo compression. Large JPEG, PNG, and WebP files are reduced before queueing. PDFs and already-small photos are not. The compression tests use a stand-in encoder. A 1.4 MB PNG was reduced to 532 KB during a manual test. |
| Partly works | The attendance kiosk. It is a real offline attendance screen. It is not a restricted mode for every page. A save still needs enough free space and a successful read-back. Refusing the persistence promise does not, by itself, block the save. The installed kiosk can still say **Saved:** for a mark that is only on the phone. |
| Partly works | Teacher handoff. A director names the incoming teacher for one subject, or receives the report if nobody is named. An administrator's blank choice needs exactly one director at that centre. An offering with no current teacher can be given a teacher later, without a new report. Lesson completion appears when those rows already exist. Teachers have no screen to record lesson completion. |
| Partly works | Privacy of the risk request. Names and notes are not sent. The learner code is the centre's real code and can be linked back. |
| Partly works | Exports. Aggregate reports work. The Export page can record and turn off a learner-level requirement. The saved explanation cannot be edited. A learner-level file is offered only while a requirement is active, and only after a separate confirmation that the file is still sensitive. The file is pseudonymized. It is not anonymous. |
| Works, with a limit on who | Parent portal. An active centre director creates the account and links each child. The parent signs in separately and can open only those linked children. The pages show attendance, upcoming classes, homework handed-in status, and settled marks. They do not show progress notes, risk flags, handoff reports, or grade comments. |
| Draft language | English is the reference wording. Myanmar is an AI-assisted draft. It has not been reviewed by a native Myanmar-speaking educator. Do not treat it as validated. |
| Planned | In-app learner registration. Learner accounts in the demo come from the seed. There is no registration form. |
| Planned | Learner erasure. Accounts are switched off, not deleted. There is no workflow that erases a learner's profile and history. |
| Not built | Editing a saved learner-level explanation. Recording and turning a requirement off are on the Export page. |
| Not in place | A private pilot, a centre adoption agreement, and a hosted production deployment. A retention procedure is not in the application. [docs/USER_FEEDBACK.md](docs/USER_FEEDBACK.md) has headings only. The maintainer reported an isolated PostgreSQL 18.7 restore drill with 39 public tables and matching checked row counts. The backup file is not in this repository. Production disaster recovery has not been established. |
| Not a readiness claim | Passing tests and a production build do not make this prototype production-ready or pilot-ready. A public demonstration must stay synthetic-data-only. |
| Planned | Cloud deployment, quizzes, offline copies of course files, import of a meeting platform's attendance report, and the Phase 2 AI assistant. The confirmed roster and attendance CSV import in Spreadsheet Tools is a separate workflow and is already in this release. |
| Not a privacy guarantee | Free-text notes, grade comments, and uploaded photos can still contain a legal status, an address, a date of birth, or a family story. Local phone storage is not encrypted. |

## AI assistance

The code for Open LMS Refuge was developed with AI assistance under my direction. I guided the project decisions, requirements, implementation work, reviews, and testing. I also wrote the project story in this README. The wording has been edited for clarity, and the technical claims were checked against the code.

## Documentation and pilot materials

- [Product requirements](docs/PRD.md)
- [Development log](docs/DEV_LOG.md)
- [Architecture](docs/architecture.md)
- [Database](docs/DATABASE.md)
- [Decision log](docs/DECISIONS.md)
- [Privacy](docs/PRIVACY.md)
- [Risk model](docs/RISK_MODEL.md)
- [Homework storage](docs/STORAGE.md)
- [Dashboard calculations](docs/DASHBOARD_METRICS.md)
- [Test database](docs/TEST_DATABASE.md)
- [Future improvements](docs/future-improvements.md)
- [User feedback](docs/USER_FEEDBACK.md)
- [v0.1.0 educator feedback release](docs/releases/v0.1.0.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Teacher quick guide](docs/pilot/TEACHER_QUICK_GUIDE.md)
- [Information and consent template](docs/pilot/INFORMATION_AND_CONSENT_TEMPLATE.md)
- [Pilot feedback form](docs/pilot/FEEDBACK_FORM.md)

The project is licensed under the MIT License. See [LICENSE](LICENSE).
