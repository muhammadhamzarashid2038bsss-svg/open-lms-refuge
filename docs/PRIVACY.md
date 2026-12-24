# Privacy

This note explains what this version of Open LMS Refuge stores, where information is stored, which external services may receive it, and what privacy protections and limitations exist. It is a description of the software. It is not legal advice, and it is not a claim that the software meets any particular law.

A learning centre must decide whether this prototype is appropriate for its learners, and it must review the consent sheet in [pilot/INFORMATION_AND_CONSENT_TEMPLATE.md](pilot/INFORMATION_AND_CONSENT_TEMPLATE.md) before any real use.

## Data minimization

Learner profiles store a learner code, a nickname, and an age band. Age bands are ranges such as 12–14 or 15–17. The app does not have a field or a form that asks for:

- legal or immigration status
- a home address
- an exact date of birth or a birth year

A class meeting link is a Google Meet, Zoom, or Jitsi address for that class. It is not a learner's home address. A centre record stores a name, a short code, and a time zone. It does not store a street address.

The database can also store an optional gender, from a fixed list, and an optional phone number that only a director of that centre can read. The current screens do not ask for either value. The synthetic demo seed writes a gender for some fake learners and leaves the phone option turned off. There is no screen that saves a new phone number.

These limits do not stop every possible collection. A teacher can type a legal status, an address, or a date of birth into a progress note or a grade comment. A homework photo or PDF can show the same information. The app does not scan notes or files for sensitive content.

## Information the application handles

### Collected by the current screens

| Information | Where it is entered | Where it is stored | Sent outside this app? |
| --- | --- | --- | --- |
| Staff email, display name, and password | Staff accounts in the demo come from the seed. Staff enter their email and password at sign-in. An admin or director can reset the password. | The password is stored as a hash. The plain password is not stored. | No. |
| Parent email, optional display name, and password | An active centre director creates the account on the director home. There is no public registration form. The parent later enters the email and password at `/sign-in/parent`. | The account is a `PARENT` user in the same centre. The password is stored as a hash. The plain password is not stored. The display name is optional. A blank name, or a name that contains `@` or `.`, is stored as null. The name is limited to 80 characters. The password must be 8 to 200 characters. | No. The parent sign-in stays inside this app. |
| Guardian link | The same director chooses which learner accounts that parent can open, and can revoke a link. | One `GuardianLink` row per parent and learner, in that centre. A revoked link keeps the row and sets `revokedAt`. Linking the same pair again clears that time instead of inserting a second row. | No. |
| Learner code, nickname, age band, and PIN | Learner profiles in the demo come from the seed. At sign-in, learners enter the centre code, learner code, and 4-digit PIN. There is no registration form. | The PIN is stored as a hash. | The learner code is sent to the risk service when a director runs a score. The nickname, age band, and PIN are not. |
| Attendance and a closed absence reason | The attendance screen, including offline. Reasons are Illness, Family care, Transport or cost, Family circumstances (details not recorded), and Unknown. | PostgreSQL, and on the phone until and after sync. | Dates, statuses, and a yes/no family-circumstances flag go to the risk service. The reason words do not. |
| Grades and an optional grade comment | The gradebook and the offline record editor. The comment can be up to 500 characters. | PostgreSQL, with older versions kept. A waiting edit is also on the phone. | Points and maximums can go to the risk service. The comment does not. |
| Homework files | The learner homework page. Large photos are reduced on the phone first. | The file waits in IndexedDB. Metadata is in PostgreSQL. The bytes go to a private Backblaze B2 bucket, under `submissions/`, only when that storage is configured. | The file bytes go to Backblaze when it is configured. They are not sent to the risk service. |
| Progress notes and skill gaps | The teacher record editor. The note can be up to 2,000 characters. Skill gaps are a fixed list plus one centre-defined tag. | PostgreSQL, with older versions kept. A waiting edit is also on the phone. | No. The note text is shown inside a handoff report to the assigned recipient. |
| Courses, materials, and the timetable | Teachers and directors. | Links and reading text stay in PostgreSQL. A video item is a link, not an embedded player. Course PDF and MP3 bytes go to the same private Backblaze B2 bucket as homework, under `course-resources/`, when that storage is configured. | Opening a meeting link or a web link is the browser visiting that site. The app does not attach the roster to that request. PDF and MP3 bytes go to Backblaze when it is configured. They are not sent to the risk service. |
| Risk scores and check-in notes | A director starts a run and may later write a note of up to 160 characters or choose a dismissal reason. | PostgreSQL. | The scoring request described below is sent to the Python service. The saved flag stays in this app. |
| Handoff reports | Created when a teacher is switched off or a section assignment ends. | PostgreSQL. Opening the report shows nicknames, learner codes, attendance, grades, skill gaps, and the linked note text. | No external service. The recipient can print the page from the browser. |
| Donor exports | A director or admin downloads a CSV or PDF from the Export page. That page can also record a learner-level requirement and turn one off. The saved explanation cannot be edited. | The file is downloaded. An audit row records the export. The requirement text stays in PostgreSQL and is not copied into the file. | The file goes to the person who downloaded it. It is not sent to a funder automatically. |
| Audit records | Written for views or changes of grades, progress notes, handoff reports, risk flags, exports, accounts, homework submissions, skill tags, and stored funder requirements. Attendance is an allowed type, and the demo seed includes sample attendance rows. The live attendance save does not write an audit row for each mark. | PostgreSQL. The visible details are short tokens such as an action and a count. Note text is not copied into the log. | No. |
| Shared-phone handover | A staff member releases a locked phone and types a reason of 10 to 200 characters. | PostgreSQL. The screen asks them not to type a PIN or a family story. The text is not checked. | No. |

### Supported by the database, not by a current screen

- Optional gender, stored only if that centre option is on.
- Optional phone number, readable by the director if a row exists.
- Lesson-completion rows. Handoff reports can display them. Teachers have no screen to record them.

The Export page can record a funder-requirement explanation of 10 to 200 characters and can turn that requirement off. It cannot edit the saved explanation. The explanation is not copied into the export file.

Sign-in sessions store who signed in, when the session was last used, when it expires, and whether it was revoked. The browser cookie holds only a sealed session id. A session ends after 8 hours, or after 30 minutes without a page load. Failed sign-ins increment a counter stored under a SHA-256 hash of the email, learner code, or network address. The raw value is not stored in that counter.

## Free text and uploaded files

Progress notes, grade comments, check-in notes, handover reasons, course summaries, and reading-list text are ordinary text. Skill-tag names reject a short list of phrases such as "legal status" and "asylum". Note bodies do not.

Centres should tell staff not to write legal status, identity-document numbers, home addresses, exact birth dates, or sensitive family stories into these boxes.

A homework photograph or PDF is stored as the file. It may show a face, a document, or an address. The app does not read text out of the picture.

## Phones and shared devices

The phone uses IndexedDB, a browser database named `olr-local`, and a `localStorage` key named `olr.device.v1`. IndexedDB can hold the class roster, including nicknames and learner codes, attendance marks, grade and note edits, homework file bytes, and note-view receipts.

These stores are not encrypted by default. Anyone who can open the browser's storage tools can read them. Sign-out locks the application. It hides the class list. It does not encrypt the data, and it does not delete unsent attendance, grades, notes, or homework files. Confirmed attendance also stays on the phone so a later correction still has the earlier mark.

A browser may refuse to promise that it will keep stored data. That promise is separate from a successful IndexedDB write. Attendance can be written when the measured free space covers the rows and a separate read-back succeeds, even when the browser refuses the promise. The screen then says the marks are on the phone and waiting to send, and that the browser did not promise to keep them. It uses the stronger sentence, "Saved on this phone", only when the promise was granted and the read-back succeeded. If there is not enough space, or the write or the read-back fails, the marks were not stored. A granted promise still does not mean the person cannot clear the site, or that the browser can never remove the rows later.

## External services

This version does not use a third-party login provider or an analytics service. Staff and learners sign in against this app's own database.

### Risk-scoring service

A director can start a scoring run from **Check-in suggestions**. The Next.js server then calls the Python service at `RISK_SERVICE_URL`. If that address or the shared key is missing, no score is invented and no request is sent.

The request contains:

- the centre's real learner code
- the scoring date
- attendance rows with a synthetic id, a date, a status, and a yes/no family-circumstances flag
- how many file assignments were expected and how many are missing
- grade points, maximums, and whether the mark is settled, under synthetic ids
- the centre's Watch and High thresholds

It does not contain learner names, phone numbers, progress-note text, grade comments, or the database ids of the learner, the class, or the assignment. The Python service rejects any extra field.

The learner code is the same code printed on the learner's profile.
The centre can match it back to that person.
It is pseudonymous, not anonymous.
Dates plus an attendance pattern can also be distinctive in a small class.

The service is used only for that director-started run.
There is no daily automatic job in this version.

A public host is allowed only for a synthetic demo.
That demo must send synthetic learner codes and records, never a real learner's code or attendance.
The Next.js server must call it over HTTPS with its own shared key.
Interactive API pages are turned off.
This repository has not deployed that demo.

A future pilot that uses real learner data is not approved by this document.
It needs a separate risk-service deployment and a separate API key, or a private arrangement that is not this public demo.
No such deployment has been created, and no legal approval is claimed here.

### Backblaze B2

When `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`, and `OBJECT_STORAGE_SECRET_ACCESS_KEY` are all set and valid, the browser uploads files directly to one private Backblaze B2 bucket using a short-lived link.

Homework submissions use the object name `submissions/` plus an id. The link between that id and the learner stays in PostgreSQL. The picture or PDF itself can still contain personal information. The homework upload link lasts 10 minutes, and the download link lasts 2 minutes.

Course PDFs and MP3s use the same private bucket. Their object name is `course-resources/` plus an id. That id is tied to the course resource in PostgreSQL, not to a homework submission. A course file can also contain personal information. The course upload link lasts 60 minutes, and the download link lasts 2 minutes.

If any of those five settings is missing or invalid, the app says file storage is unavailable. The file stays on the phone. No public folder is used instead. This repository does not contain the application key. See [STORAGE.md](STORAGE.md).

## Exports

Directors and admins can download a report. Teachers and learners cannot. The server allows only a fixed set of fields. Names, learner codes, phone numbers, notes, and database ids are not in that set.

**Aggregate report.** This is the default. It contains centre counts for a date range: registered learners, retention, attendance, and assignment completion, plus age-band counts. Gender counts are included only when that centre has the gender option turned on. A count below the centre's minimum, 5 by default, is shown as `<5`. If hiding only one cell would let a reader recover it by subtracting the other cells from the total, one more cell is hidden. Overlapping date ranges and outside knowledge can still narrow a hidden group. The report text says so.

**Pseudonymized learner-level report.** This is offered only when the centre has an active funder requirement. A director or administrator records that requirement on the Export page and can turn it off. The saved explanation cannot be edited. Each learner row in that mode contains a pseudonym and nothing else. The pseudonym is HMAC-SHA-256 of a version label, the scope, a report or requirement id, and the learner code, using `EXPORT_SECRET`. The secret stays on the server and is not written into the file. A new report normally produces a new pseudonym. The same pseudonym is reused across reports only when the saved requirement says cross-report linkage is required.

The aggregate totals are still in that file. The learner-level rows do not add age or gender onto the same line as the pseudonym. The screen warns that pseudonymized learner-level data is still sensitive and is not anonymous. Someone who has the secret and a learner code can recompute the pseudonym. The whole learner list is withheld when the registered group is smaller than the minimum, because the number of rows would reveal that size.

Nothing in the app emails or uploads a report to a funder.

Spreadsheet Tools are a separate download. A teacher or a centre director can export a roster, an attendance sheet, or a gradebook as CSV, or open a print view. Those files contain real names and learner codes. They are not the pseudonymized donor export. A centre director can import a confirmed roster CSV. A centre director, or a teacher of that subject, can import a confirmed attendance CSV.

## Who can see what

- A learner can see their own profile, their sections, today's classes, their materials, and their homework page.
- A teacher can see the sections they are assigned to now, including attendance, grades, notes, and a handoff report assigned to them for one of those sections.
- A director can see their own centre, including optional phone numbers, check-in suggestions, handoff reports, and exports. Only an active centre director can create a parent account, link a child, or revoke that link.
- An administrator can manage accounts, reset passwords, switch accounts off, and export a centre. An administrator does not get grades, progress notes, or handoff note text through those permission checks. An administrator does not manage guardian links.
- A parent signs in on a separate page, `/sign-in/parent`. The staff sign-in does not accept a parent account. The parent can open only children with an active guardian link in that parent's centre. For those children, the family pages show attendance, upcoming classes, whether digital homework has been handed in, and settled marks. They do not show staff progress notes, risk flags, handoff reports, or grade comments. A parent cannot open staff tools or an unlinked child. Hiding the staff menu is not the check. The parent read refuses another role, another centre, and a revoked link.

Hiding a link is not the check. The server repeats the check on the page and on the API.

Audit records show that an allowed person viewed or changed something the log covers. They do not stop that person from reading a record they are allowed to open. They do not contain the note text. Marking attendance is not, by itself, written to this log.

## Retention and deletion

Staff and learner accounts are switched off. They are not deleted, so older records still have an author. Switching a teacher off also revokes their sign-in sessions and prepares the handoff reports described above. Switching the same teacher off again does not create a second set of reports.

This version has no action that erases a learner profile, their attendance, their notes, or their files. Real learner erasure and a retention procedure are not implemented. On 4 December 2026 the maintainer reported an isolated restore drill: a custom-format PostgreSQL backup was restored into a PostgreSQL 18.7 test instance, the restored database contained 39 public tables, and the checked row counts matched. The backup file is not in this repository. That drill was not production disaster-recovery verification.

The app does delete some narrower things:

- a homework object that fails the size or checksum check, when the server created that object
- a class session or a course resource that an authorised person removes
- a failed-sign-in counter after a successful sign-in

There is no general retention period in the software. A centre that needs one must define it outside this prototype.

## Limitations

- IndexedDB is not encrypted by default. Sign-out locks the application. It does not encrypt records, and it does not erase unsent records.
- Free-text fields and uploaded files can hold information the profile form never asks for.
- The risk service receives the centre's learner code. That code is pseudonymous, not anonymous. The centre can match it back to the learner.
  A public synthetic demo is not an approval to send real learner data.
- Pseudonyms are not anonymous. Small-group suppression does not survive every overlapping report or every outside fact.
- There is no learner-erasure workflow, no retention procedure in the software, and no in-app registration form.
- No private pilot deployment exists. An isolated PostgreSQL 18.7 restore drill was reported, with 39 public tables and matching checked row counts. The backup is not in this repository, and production disaster recovery has not been established.
- [USER_FEEDBACK.md](USER_FEEDBACK.md) has headings only. It does not contain centre feedback.
- The consent sheet is a template for a centre to review. It is not legal advice and it is not a completed centre approval.
- A public demonstration must use synthetic data only. This document does not claim that the prototype is production-ready or pilot-ready, or that it meets a law, guarantees anonymity, or is completely secure.
