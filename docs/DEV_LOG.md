# Development Log

## Day 1 of 20 · 2026-10-23

### What I built

- Set up Next.js project with TypeScript and Tailwind CSS.
- Created a GitHub repository and successfully pushed my code.
- Added the PRD v2 document to the docs folder.
- Added an MIT license.
- Set up the .env and .env.example files for the database connection.
- Configured Cursor project rules so the AI knows how to help me.

### What went wrong

- I accidentally started creating my project folder inside OneDrive, which can cause issues. I had to cancel and move it to my main user folder.
- I got a scary red error in the terminal saying "running scripts is disabled." I learned I had to change a Windows PowerShell security setting.
- I got a little lost trying to find the "Rules" settings in Cursor's new layout, but eventually figured out how to use a `.cursorrules` file.
- I saw a "hydration error" in the browser console, but realized it was just a minor mismatch issue and didn't break the app.

### What I learned

- I learned that `.env` files store secret passwords (like database connections) and must NEVER be uploaded to GitHub. 
- I learned how to use Cursor's Agent mode to write code for me, and how to verify the changes it makes in the browser.

### Outreach

- Sent introductory messages to 5 organizations and educators to learn about their needs. Four messages went by WhatsApp, and one went through a website form. I am not naming the organisations in this public log.
- Will follow up in 3 to 5 days if I don't hear back.

## Day 2 of 20 · 2026-11-03

### What I built

- Set up Prisma and created the entire Phase 1 database schema.
- Built complex sync metadata (version vectors) for grades and notes so offline edits won't be lost.
- Created a separate file queue for digital homework so files don't block attendance sync.
- Generated fully synthetic (fake) data: 1 center, 30 learners, 331 attendance records, and fake grades.
- Wrote and passed 8 automated tests to prove the database rejects edits to attendance and handles conflicts correctly.

### What went wrong

- Hit a roadblock getting a Cursor subscription because their Stripe billing didn't accept my digital e-wallet. I had to get creative: I used Google Pay on my phone to buy a SuperGrok subscription, then linked that to Cursor to power the AI agent.
- The AI took about 27 minutes to build the database. I was worried it was stuck and using up my weekly pool, but it successfully built the database, ran the tests, and wrote the documentation in one go.
- Noticed the AI set up a local database instead of using my Neon cloud database. I will keep using the local one for now while developing, and switch to Neon when deploying.

### What I learned

- I learned that a "version vector" is like a scoreboard that keeps track of edits made on different phones, so the server knows exactly how to merge them without losing data.
- I learned how to troubleshoot Prisma Studio when it loses its connection, and how to use the visual interface to see the fake data.
- I learned that technical problems aren't just about code; sometimes the hardest part is figuring out how to pay for and access the right tools!

## Day 3 of 20 · 2026-11-04

### What I built

- Added a secure login system using iron-session.
- Created separate dashboards for Admins, Directors, Teachers, and Learners.
- Added server-side authorization to block users from accessing pages they don't have permission for (tested by trying to access teacher URLs as a learner).
- Implemented a 15-minute lockout after 5 failed login attempts.
- Built a shared-device logout system that locks unsent local records so the next person can't see them.
- Wrote automated tests for permissions, lockouts, and data isolation.

### What went wrong

- The AI gave me the credentials for the teacher and learner, but forgot to give me the admin email. I had to find it by searching through the generated data.
- Hit a known bug where Prisma Studio and DBeaver couldn't connect to the local Prisma 7 / PostgreSQL 17 database ("Connection Reset" and "Metadata Unavailable" errors). I had to skip the visual database check and trust the automated tests instead, to avoid wasting time.

### What I learned

- I learned the difference between Authentication (who you are) and Authorization (what you are allowed to see).
- I learned that hiding a button on a screen isn't enough security; the server itself must block unauthorized users (which is why the learner got a 404 error when typing a teacher URL).
- I learned how shared devices are dangerous and why the app needs to lock down local data on logout.

## Day 4 of 20 · 2026-11-05

### What I built

- Built the Syllabus and Course Manager.
- Teachers can now create courses, assign them to sections, and add course-wide or section-specific learning materials, including links and supported file resources.
- Added the ability to create a course without an initial section and add sections later.
- Built learner-facing section pages where learners can view course materials and download supported files.
- Implemented resource visibility so that whole-course materials are available to all appropriately enrolled learners, while section-specific materials remain restricted to their respective sections.
- Added server-side authorization for course management, resource access, and file downloads.
- Updated the teacher, director, and student dashboards to provide access to the new course functionality.
- Checked the pages for mobile responsiveness and confirmed the remaining Day 4 browser tests.

### What went wrong

- When I created a course without providing a first-section name, the course was saved successfully but did not appear in the teacher's course list. The problem was that the teacher's course query only displayed courses containing sections assigned to that teacher. This was fixed so teachers can see empty courses within their center and add sections later.
- Whole-course resources appeared on teacher screens but were missing from learner screens. The problem was that these resources were stored with an empty section association, but learner queries only retrieved resources belonging directly to their sections. This was fixed in the learner section pages, learner home-page resource counts, and section API while preserving the existing authorization checks.
- The new resource visibility tests initially lacked coverage for whole-course materials. I added tests to verify that learners from both sections can see shared materials without gaining access to resources belonging exclusively to the other section.
- I also encountered Prisma database seed transaction timeouts. The original large seed transaction exceeded the transaction timeout, so the seed process was divided into fifteen shorter sequential transactions. Later, another verification revealed that a successful seed message did not always guarantee that all records were durably committed when other database clients were connected.
- To investigate the database issue, I stopped the application and other database clients, reseeded the DEMO database, and verified the results using a separate Prisma client. The expected database counts were confirmed: 30 learners, 2 sections, 6 resources, 24 class sessions, 331 attendance records, 120 grades, 2 open conflicts, and 4 submissions.
- The targeted course tests passed all 6 tests, and ESLint passed on the modified Day 4 files. However, the Phase 1 schema test suite still has 2 tests that exceed the 30-second timeout. The other 6 tests pass. These timeouts remain under investigation and are not confirmed application logic failures.

### What I learned

- I learned how server-side authorization applies to API routes, database queries, and file downloads, not just page views.
- I learned how database relationships affect resource visibility. A whole-course resource with a null section association must be included separately when retrieving resources for individual sections.
- I learned that course visibility and resource visibility must account for both the course and the learner's section enrollment.
- I learned how to use the browser's Developer Tools to simulate a mobile phone screen and test responsiveness.
- I learned that successful database seed output does not necessarily prove that transactions have been durably committed. Verifying records through a separate database client is important.
- I learned to add automated tests for both successful access and restricted access so that fixing visibility issues does not weaken existing permissions.

## Day 5 of 20 · 2026-11-06 (End of Week 1!)

### What I built

- Built the weekly timetable functionality for the Hybrid Classroom Dashboard.
- Teachers and directors can manage weekly timetables for their sections.
- Added three session types: In-person, Live online, and Pre-recorded.
- Live online sessions support Google Meet, Zoom, and Jitsi meeting links, with a Join button for learners.
- Pre-recorded sessions can link to an existing course lesson or learning resource.
- The learner home page now displays "Today's classes" in simple language, showing the sessions scheduled for the center's current day.
- Added timetable validation to prevent sessions from having an end time earlier than or equal to their start time and to prevent overlapping sessions within the same section.
- Updated navigation so teachers can access section timetables and learners can access timetables through their course pages.
- Tested the timetable on simulated mobile screens and checked basic keyboard accessibility and focus visibility.
- Added automated tests for timetable behavior and permissions.

### What went wrong

- After starting the application with `npm run dev`, the browser became stuck on the "Checking this phone..." screen and kept returning to the opening page. There were no obvious browser console or network errors. Grok investigated the problem and identified a redirect loop involving an expired sign-in cookie and the opening page's loading process. The problem was related to how redirects were handled in the application's Next.js version. This was fixed by improving the session checks, adding a session cleanup route, and changing the device checking process.
- The opening-page fix affected authentication and shared-device protection, while the timetable implementation was a separate feature. I kept these changes in two separate commits to make the Git history easier to understand and maintain.
- I initially had difficulty understanding how to test shared-device protection because the instructions asked me to create a practice record that was waiting to synchronize. However, the actual offline attendance workflow and its waiting-to-synchronize indicator are scheduled for Day 7. Day 5 did not yet provide the intended learner activity for generating a real unsynchronized attendance record, so I postponed that test until the offline workflow is implemented.
- During manual timetable testing, I noticed some possible improvements. The system allows teachers to create sessions for past dates, the session creation form displays only the weekday instead of the full date, and learners must navigate through a course page to find the weekly timetable. I also noticed that overlapping sessions are checked within individual sections, but scheduling conflicts involving teachers assigned to multiple sections may need additional protection. I recorded these observations in a separate future improvements backlog rather than treating them as Day 5 failures.
- The targeted automated test runs passed after the changes were separated into two commits. ESLint also completed without errors. It reported a warning that the CSS file did not match the supplied lint configuration, but this did not produce any lint errors.

### What I learned

- I learned how a ClassSession connects to a specific section and can link to an existing course lesson or learning resource.
- I learned that a weekly timetable needs more than displaying dates and times. It also needs validation to prevent invalid session durations and scheduling conflicts.
- I learned how to use the browser's Developer Tools to simulate different screen sizes and check keyboard accessibility and focus visibility.
- I learned that authentication, session management, and shared-device protection can affect how the application loads, even when the actual page feature is working correctly.
- I learned to separate unrelated changes into different Git commits. This makes it easier to track features and fixes independently.
- I learned to distinguish between features that are already implemented and features scheduled for later development. For example, the real offline attendance workflow and synchronization indicator will be developed in the following days.

### Week 1 Review: 3 Decisions That Shaped the Project

1. **Decision:** Used `iron-session` for managing user sessions instead of adopting a larger authentication framework.
   **Why:** This keeps session management relatively lightweight and gives the application control over its login process. It also supports the project's requirement for learners to sign in using a code or PIN instead of depending on email addresses.

2. **Decision:** Designed attendance records as append-only records.
   **Why:** Attendance history should not be silently rewritten or deleted. For example, if a teacher initially records a learner as Absent and later needs to correct the record to Present, the original record should remain available as part of the attendance history. The database tests verify that existing attendance records cannot simply be edited or deleted. Corrections should preserve the original history by using additional records or events.

3. **Decision:** Enforced authorization on the server side instead of relying only on hiding buttons and links.
   **Why:** A user could try to access another role's page or information by entering its URL directly. Server-side authorization checks ensure that users cannot access information they are not permitted to see. I tested this during Day 3 by attempting to access teacher pages as a learner.

### Week 1 Summary

During the first five development days, I established the project, created the database and synthetic data, implemented authentication and role-based access, built the course manager, and added the weekly timetable.

I also learned that developing an application involves more than writing code. Testing, database troubleshooting, security, accessibility, and understanding how different features connect are equally important.

The core timetable functionality is now implemented, and both the timetable feature and the opening-page fix have been committed and pushed to GitHub.

**Week 1 completed!**

## Day 6 of 20 · 2026-11-07

### What I built

- Built the Kiosk Mode attendance screen for teachers.
- Created large, high-contrast one-tap buttons for Present, Absent, Late, and Excused.
- Added the fixed list of five approved reasons for Absent and Excused: Illness, Family care, Transport or cost, Family circumstances (details not recorded), and Unknown. There is no free-text option for entering private family details.
- Made unmarked learners visually distinct so teachers do not accidentally assume they are present or absent.
- Built an append-only attendance history so corrections create new events without overwriting original records.
- Generated a unique `clientEventId` for each attendance event to prevent duplicate records when the same event is submitted again.
- Added server-side authorization so teachers can only record attendance for sections they are assigned to, while directors can manage attendance within their own center.
- Added a read-only session history to show original attendance events and later corrections.
- Added automated tests for attendance statuses, reason validation, duplicate event IDs, simultaneous submissions, device reuse, and learner enrollment restrictions.

### What went wrong

- During the initial database test, an older test expected 24 class sessions but found 28. I remembered creating additional class sessions during my previous manual testing. These were legitimate testing records rather than confirmed application defects, so I kept them instead of deleting them or resetting the database.
- The initial automated test review revealed several gaps in coverage. For example, the tests did not verify that Excused was actually stored with the correct status or that repeated attendance saves reused the same web kiosk device. Grok added eight more automated tests without changing the application code or database schema.
- I also encountered a recurring Vite configuration warning when running Vitest. However, it did not prevent the tests from running successfully.

### What I learned

- I learned how to build a fast and accessible interface for teachers using a phone or tablet at a classroom door. During manual testing, I was able to mark all 15 learners in just 24 seconds.
- I learned why append-only attendance records are important. When a teacher makes a mistake, the original record should remain in the database, and the correction should be stored as a new event. This preserves an accurate attendance history.
- I learned that an unmarked learner must remain different from an absent learner. The system should never automatically create an attendance record for someone the teacher has not marked.
- I learned why unique `clientEventId` values are important for preventing duplicate attendance records when a submission is repeated or retried.
- I learned that automated tests should verify what is actually stored in the database, not just whether the interface displays the correct result.
- I learned how to test keyboard accessibility by using Tab to navigate between attendance buttons and Enter to select a status.

### Outreach & Parallel Track

- **Follow-up:** One of the 5 centers I contacted on Day 1 replied and is interested in my application! They want to schedule a conversation next week. That reply was interest in a conversation. It was not a partnership, an endorsement, or an agreement to try the app.
- **New Outreach:** I contacted 10 additional learning centers in several countries to expand my network and gather feedback. I am not naming those centers or the places I wrote to.

### Testing and completion

- Manually tested all four attendance statuses and confirmed that corrections preserved the original events.
- Confirmed that the five approved reasons appear for Absent and Excused, without a free-text field.
- Verified that the session history is read-only and that all 18 manually created attendance events remained intact after automated testing.
- Confirmed that Teacher Two could not access Morning Group attendance.
- Added automated tests, bringing the targeted attendance and authorization test runs to 31 passing tests with no failures.
- Ran ESLint on all 15 modified files successfully.

## Day 7 of 20 · 2026-11-08

### What I built

- Turned the app into an installable Progressive Web App (PWA) using Serwist.
- Configured a Service Worker to cache the public kiosk shell and static application assets so the kiosk interface can load without an internet connection.
- Established strict caching boundaries to prevent authenticated pages, private API responses, and attendance data from being cached by the Service Worker.
- Created an IndexedDB database called `olr-local` with separate stores for device information, releases, locks, snapshots, rosters, and attendance events.
- Implemented a migration system to copy the existing `olr.device.v1` LocalStorage backup into IndexedDB while preserving the original backup unchanged.
- Wired the kiosk attendance system to save attendance events locally before synchronization, with storage-readiness checks to prevent the application from claiming that data was saved when the browser cannot meet the storage requirements.
- Added support for tracking locally saved records and their waiting-to-synchronize status.
- Implemented offline decision rules for sign-out, device locks, session expiry, and pending records.
- Strengthened shared-device privacy by saving the local device lock before requesting server-side session revocation.
- Added protection against another account accessing the previous user's unsynchronized records.
- Implemented authorized device handover with permission checks and handover notes.
- Preserved attendance ownership during handover so that transferring access to a phone does not transfer another user's attendance records.

### What went wrong

- During implementation, the work became more complex than the original single-stage prompt. I divided Day 7 into six stages to handle the offline decision rules, IndexedDB migration, local attendance, kiosk shell, PWA installation, and shared-device protection separately.
- Encountered browser and storage-related issues while testing. Chrome refused to grant persistent storage, returning `false` for both `navigator.storage.persisted()` and `navigator.storage.persist()`, even after installing the PWA and testing again.
- Because persistent storage was denied, the application correctly refused to save an offline attendance mark. It displayed a warning instead of falsely claiming that the attendance was saved.
- Initially, the development server on `localhost:3000` did not load the kiosk shell offline because it did not have the production Service Worker. I therefore built the production application and tested it separately on `localhost:3100`.
- Discovered that `localhost:3000` and `localhost:3100` are different browser origins, meaning their browser storage and Service Worker registrations are separate.
- The production PWA successfully activated its Service Worker, cached the public shell and static assets, and loaded the kiosk shell while Chrome was offline.
- Tested the shared-device handover system and discovered that not every teacher has permission to release another teacher's device lock. Only authorized staff, according to the server-side permission rules, can complete the handover.
- I skipped the optional Vercel deployment and physical-phone test. I focused on local development and production testing using Chrome DevTools and the installed PWA.

### What I learned

- I learned that IndexedDB is more suitable than LocalStorage for structured application data, including attendance events, rosters, snapshots, and device records. However, IndexedDB is not encrypted automatically.
- I learned that a Service Worker and IndexedDB have different responsibilities. The Service Worker caches the public application shell and static assets, while IndexedDB stores the application's local device data.
- I learned how to use Chrome DevTools to simulate offline conditions, inspect Service Worker registration, examine Cache Storage, and check browser storage permissions.
- I learned that allowing a website to save data and granting it persistent storage are two different things. A browser can allow ordinary storage while refusing to protect that storage from automatic eviction.
- I learned why an application must never display a successful save message unless the data has actually been stored.
- I learned that shared-device privacy requires more than signing out. The application must lock local data, preserve ownership of unsynchronized records, and prevent another account from accessing the previous user's information.
- I learned that device handover must be controlled by server-side permissions and must not transfer ownership of attendance records.
- I learned that an offline application must handle browser limitations honestly rather than weakening its safeguards to make a feature appear functional.

### Testing and final result

- All six Day 7 implementation stages were completed.
- The relevant Day 7 automated tests passed: 104 tests with zero failures.
- ESLint completed successfully for the Day 7 source files and tests.
- The production build completed successfully.
- The production Service Worker was activated, and the offline kiosk shell loaded successfully.
- IndexedDB migration and shared-device browser acceptance tests passed.
- Verified that the local Git branch was synchronized with `origin/main` and the working tree was clean.

### End-of-day result

Day 7 was completed with one documented browser limitation. The offline kiosk shell, caching boundaries, IndexedDB migration, and shared-device protection were verified. However, actual offline attendance saving could not be demonstrated because Chrome refused persistent storage. The application correctly blocked the save rather than risking an inaccurate confirmation. Uploading unsynchronized attendance records remains part of Day 8.

Later review, 30 November 2026: the block described above was the Day 7 rule. Day 19 changed it. A refused persistence promise does not by itself stop a local attendance write when there is enough measured space and the read-back succeeds. The app still must not claim that the browser will keep those rows.

## Day 8 of 20 · 2026-11-09

### What I built

- Built the foreground **Sync-When-Connected engine** in a new `lib/sync` module. It uploads locally saved attendance records when the signed-in page can successfully reach the server.
- Added an authenticated health endpoint. The app checks for a valid JSON response from the server instead of relying only on `navigator.onLine`, because the browser can report that it is online even when the application server is unreachable.
- Built the `/api/sync` endpoint to receive attendance batches securely. The server identifies the user and centre from the authenticated session rather than trusting identity information supplied by the browser.
- Reused the existing unique `clientEventId` constraint on attendance records to make uploads idempotent. This prevents repeated uploads from creating duplicate attendance records. No database schema change or migration was needed.
- Added server-side checks for each attendance event, including the user's permissions, centre, class session, section, learner enrolment, and correction references.
- Implemented per-record results so the server can distinguish between accepted records, records already accepted, permanently rejected records, and records that can be retried.
- Added gzip compression to reduce the amount of data sent over mobile connections. Batches are limited to 25 attendance events, with payload-size limits to prevent oversized requests. Added a plain JSON fallback when compression would exceed the compressed-size limit but the uncompressed payload is still acceptable.
- Added retry handling with exponential backoff and jitter for temporary failures. Automatic retries are capped, while the user can still manually retry temporary failures using **Sync now**.
- Built a foreground sync runner that starts when the signed-in page loads, when the browser comes back online, and when a retry is due. It does not depend on background synchronization or Service Worker uploads.
- Added an **Attendance sync** status panel to signed-in pages. It displays attendance waiting to upload, permanently refused records, retry information, the last confirmed sync time, and a **Sync now** button.
- Made the acknowledgement process cautious. A local attendance record is marked as acknowledged only when the server confirms the exact submitted records and the local database update succeeds and is verified. Records are never deleted just because an upload was attempted.
- Preserved the existing shared-device protections. The sync engine uploads only pending attendance records belonging to the currently signed-in account and the actual local device. It does not upload another account's records or the separate practice activity records.
- Added tests for the sync client, server endpoint, upload runner, retry behaviour, duplicate submissions, partial failures, interrupted uploads, and shared-device isolation.

### What went wrong

- The initial architecture review showed that the database already had a unique constraint on `AttendanceRecord.clientEventId`. I did not need to introduce another database field or migration for idempotency.
- During implementation, I identified a compression edge case: a gzip payload could exceed the compressed-size limit even when the original JSON payload was still within the allowed size. The implementation was corrected to fall back to plain JSON in that situation.
- I also added a narrow same-origin check to the sync endpoint so that requests from foreign websites are refused.
- The actual browser-to-database acceptance test was not completed. Cursor tested the implementation through automated tests, but it did not perform the complete signed-in browser workflow of saving an attendance record offline, reconnecting, synchronizing it, and manually checking the resulting database record.
- This browser limitation is connected to the storage issue discovered on Day 7. Chrome refused the app's request for persistent browser storage, so the app correctly refused to save a new offline attendance mark when durable storage could not be confirmed. The sync engine cannot upload an attendance record that was never safely saved.
- The Day 7 production-build test on `localhost:3100` was necessary to verify Service Worker and offline-shell behaviour. The development origin on `localhost:3000` did not have the same production Service Worker behaviour. However, that production-origin test does not count as a completed Day 8 browser-to-database sync test.

### What I learned

- I learned that `navigator.onLine` does not prove that the application server is reachable. The app must make an actual request and check the response before attempting synchronization.
- I learned how idempotency works. Every attendance event has a unique `clientEventId`, allowing the server to recognize a repeated upload instead of creating a duplicate record.
- I learned why a sync engine must handle each record separately. One rejected or temporarily failed record should not prevent other valid records in the same batch from being processed.
- I learned that an HTTP success response alone is not enough to safely mark local records as synchronized. The app must confirm which records the server accepted and verify that the local acknowledgement was saved.
- I learned why local attendance records should not be deleted immediately after uploading. Keeping them allows the app to retry safely if the response is interrupted or local acknowledgement fails.
- I learned that compression can reduce mobile data usage, but the application still needs payload-size limits and a fallback when compression is unavailable or produces an oversized payload.
- I learned that foreground synchronization is different from background synchronization. This implementation syncs while the authenticated page is open; it does not promise to upload attendance after the app has been closed.

### Testing and final result

- The sync client tests passed: 22 tests.
- The server-side attendance sync tests passed: 20 tests.
- The sync runner and panel tests passed: 19 tests.
- The shared-device regression tests passed: 11 tests.
- **Total: 72 relevant tests passed, with 0 failures.**
- ESLint passed for the changed files.
- The tests covered duplicate uploads, authorization, partial results, retryable failures, acknowledgement rules, and shared-device isolation.
- No database reset or reseed was performed.
- No database schema migration was required.
- The local attendance records remain stored on the device after synchronization; the engine does not delete them.

### End-of-day result

Day 8 is technically complete. The sync client, authenticated server endpoint, foreground runner, status panel, retry handling, and safety checks were implemented. All 72 relevant tests passed, ESLint passed, and the work was committed and pushed to GitHub. But the full manual browser-to-database acceptance test remains pending because of the persistent-storage limitation carried over from Day 7. This is documented rather than being reported as a successful browser test. I can move on to Day 9 while keeping that acceptance check on the outstanding verification list.

Later review, November 2026: that pending check describes the end of Day 8. It is not the current save rule. Day 19 records the later change: a refused persistence promise does not by itself stop a local attendance write when there is enough space.

## Day 9 of 20 · 2026-11-10

### What I built

- Built version-vector conflict handling for both GradeEntry and ProgressNote records.
- Implemented a version-vector comparison function that identifies whether an incoming edit is causally later, older, equal, or concurrent with the current version.
- Added per-device counters and version history so the system can track the order of edits without relying on phone timestamps.
- Implemented server-side conflict detection. When two devices make independent offline edits to the same record, the system preserves both complete versions instead of silently overwriting one.
- Created SyncConflict records and a teacher-facing conflict screen where an authorized teacher can review both versions and choose which one to keep or enter a merged version.
- Implemented conflict resolution using a new version vector that merges the previous counters and increments the resolving device's counter. The original versions and resolution history are preserved.
- Added safeguards for repeated uploads, including mutation IDs and content fingerprints, so the same edit is not applied twice.
- Added authorization checks so only an appropriately assigned teacher can edit and resolve records for their section.
- Updated the local IndexedDB database to store record mutations and per-device counters without deleting existing offline data.
- Added database-level checks to ensure conflict versions and resolution versions belong to the correct grade or progress note.
- Fixed the local record-saving behavior for grades and progress notes. Chrome and Edge refused to promise persistent storage, so these records can now still be saved when the browser reports sufficient available space. The interface displays a warning that the browser has not guaranteed it will keep the data.
- Fixed the ProgressNote editor so selecting an existing note loads its complete text, skill gaps, custom label, and original record ID. Selecting another note replaces the form content, while selecting New note clears it. Selecting a note does not automatically save anything.

### What went wrong

- The first major challenge was browser storage. Both Chrome and Edge refused to grant persistent storage, which initially prevented me from saving grade and progress note edits offline. We changed the saving behavior to allow these records to be stored when sufficient browser space is available, while keeping a clear warning that the browser has not promised to retain them. Attendance still uses the stronger persistent-storage requirement.

  Later review, November 2026: the last sentence was true on Day 9 and is not the current behavior. Day 19 changed attendance as well. A refused persistence promise does not by itself prevent a local attendance write when there is enough space. The write still has to succeed in IndexedDB and pass the read-back check.
- My first attempt to test GradeEntry and ProgressNote conflict handling was affected by the storage restriction. After fixing the local saving behavior, I was able to save different versions in Chrome and Edge and synchronize them separately.
- During the ProgressNote test, the saved note disappeared from the records page after refreshing, even though the sync system had acknowledged it. A database investigation confirmed that the note was successfully stored, including its skill gaps and version history. The actual problem was in the editor: it loaded the saved note into the existing-note menu but did not populate the text box and skill-gap selections when the note was selected.
- The first editor fix appeared to work in development, but my browser was still using an older production build on port 3100. After rebuilding the production app, I tested the corrected behavior in both Chrome and Edge. I also added a test that renders the actual form and checks the dropdown interaction, rather than only testing the helper function.
- I used Chrome and Edge as two independent browser environments to simulate two devices editing the same records offline. This allowed me to test the complete workflow: saving different versions, synchronizing them separately, detecting conflicts, resolving them, and making another edit afterward.
- I also encountered older TypeScript errors in the sync code that were preventing the production build. These were corrected before continuing with the production browser testing.

### Testing and results

**Automated testing:**
- Added and ran tests for normal updates, concurrent grade and progress note edits, repeated uploads, equal and dominating version vectors, incorrect phone clocks, conflict resolution followed by another edit, and unauthorized access.
- Added database trigger tests to verify that original conflict versions and resolution versions belong to the correct record.
- Added tests for selecting an existing progress note, switching between notes, selecting New note, and saving an edit while retaining the original record ID.
- Final focused editor and local-record tests passed: 13 tests across 3 test files.
- TypeScript check (`npx tsc --noEmit`) passed.
- ESLint passed on the changed files.
- `git diff --check` passed.
- The production build completed successfully after the earlier TypeScript issues were corrected.

**Manual two-browser testing:**

- **GradeEntry:** Saved 75 in Chrome and 50 in Edge while both were offline. Synchronized Chrome first and Edge second. The system detected the conflict and displayed both versions. I resolved it by choosing 75. The conflict disappeared, and a later edit changing the grade to 95 was accepted without creating another conflict.
- **ProgressNote:** Created and synchronized a reading progress note, then selected that same note in both browsers. Saved different offline versions in Chrome and Edge, using "familiar words" in one version and "similar words" in the other. After synchronizing them separately, the conflict screen displayed both complete versions. I resolved the conflict by choosing the Chrome version. Both browsers displayed the selected version afterward.
- **Post-resolution ProgressNote test:** Made another edit to the resolved note in Chrome and synchronized it. No new conflict appeared, and after refreshing Edge, it also displayed the latest version.

Both GradeEntry and ProgressNote successfully passed the manual two-browser conflict detection, resolution, and subsequent-edit tests.

### What I learned

- I learned what a Version Vector is: it allows the system to track which device made changes and the causal order of those changes without relying on phone clocks, which may be incorrect.
- I learned the difference between a normal update and a concurrent edit. A later edit can be accepted normally when it follows the previous version, but two independent offline edits create a conflict that requires a human decision.
- I learned that a conflict is not necessarily a system failure. It is a situation where the system must preserve the different versions and allow an authorized person to decide what should happen.
- I learned that synchronization acknowledging an edit does not automatically mean the user interface is displaying the saved record correctly. The database, synchronization process, and editor must all work together.
- I also learned that browser storage permissions are important for offline applications. Saving something in IndexedDB does not guarantee that the browser will keep it permanently, even when the save operation succeeds.

## Day 10 of 20 · 2026-11-10 (End of Week 2!)

### What I built

- Built the Hybrid Assignment Portal, allowing teachers to create assignments marked as Paper, Digital, or Both. Preserved the existing In-class exam assignment type.
- Added a new `BOTH` assignment kind to the Prisma schema through a small, additive database migration. Existing assignment records were preserved without resetting or reseeding the database.
- Built a section gradebook with one row per learner and columns for the section's assignments. It displays existing grades, maximum marks, conflict information, and digital submission status in one table.
- Implemented offline paper grade entry by reusing the existing GradeEntry local-saving functionality, the Day 8 record synchronization engine, and the Day 9 version-vector conflict handling. No separate grading or synchronization system was created.
- Built the teacher assignment creation form with server-side authorization so teachers can only create assignments for sections they are currently assigned to.
- Built the server-side digital homework submission system using Cloudflare R2 as the selected private storage provider. The implementation uses the official AWS SDK v3 because R2 provides an S3-compatible API.
- Created authenticated API routes for starting a submission, uploading a file through a short-lived authorized URL, confirming the upload, and requesting a short-lived download link.
- Implemented server-side file verification. The server checks the actual stored file size and independently calculates its SHA-256 checksum. A submission is marked as stored only after the file passes verification and the database confirms the finalization.
- Added file validation for JPEG, PNG, WebP, and PDF, with a maximum stored file size of 1 MB. Unsupported formats such as SVG, HTML, executables, and archives are rejected.
- Built the learner-facing Homework files page, allowing learners to see their Digital and Both assignments and select files from their devices.
- Implemented browser-side photo compression using browser-native image processing. The target is to reduce photographs below 500 KB when readability can be preserved. PDFs are not compressed.
- Created a separate offline file-upload queue in IndexedDB. Upgraded the existing `olr-local` database from version 2 to version 3 by adding only the new `fileQueue` store and its indexes, without deleting or replacing existing attendance or record stores.
- Added file ownership checks using the signed-in account, centre, learner, and local device. The existing shared-device lock and storage-readiness safeguards are reused.
- Implemented a foreground file-upload process that is completely separate from the JSON attendance and grade synchronization batches. It handles upload authorization, progress, retries, expired upload links, duplicate submissions, and server finalization.
- Ensured that a queued file remains on the phone after an upload attempt. The local file is removed only after the server confirms that the submission is finalized and marked as stored.
- Extended the teacher's section gradebook to show digital submission statuses: Not submitted, Waiting to upload, Uploading, Submitted, and Upload failed.
- Corrected a gradebook status issue where a file waiting in the server queue was initially displayed as Uploading. The system now distinguishes between a file waiting to upload and one actually being uploaded.

### What went wrong

- The initial architecture audit revealed that the database already contained the Assignment, Submission, GradeEntry, and FileUploadQueueItem models. However, teachers could not create assignments through the application, and there was no learner-facing digital homework upload interface. I reused the existing database structures rather than creating unnecessary duplicate tables.
- The existing assignment type supported Paper, Digital, and In-class exam, but not Both. I therefore added Both as a new enum value through an additive migration. The migration was applied successfully without resetting or reseeding the database.
- During the paper gradebook testing, I discovered an existing grade conflict for Demo Learner 03. I deliberately avoided changing that conflicting record and used other learners for the ten-mark offline synchronization test.
- During the initial learner file testing, I used a small 4-byte JPEG named `sheet.jpg`. It was accepted and saved locally, but it did not provide a meaningful photo-compression test. I later selected a larger 1.4 MB PNG to test the actual preparation process.
- The photo-compression test reduced the 1.4 MB image to 532 KB. The application did not force the image below 500 KB because doing so could affect readability. It retained the prepared image because it was still below the 1 MB maximum and displayed a warning explaining that the 500 KB target had not been reached. However, the selected picture was an anime wallpaper rather than a worksheet, so I did not independently verify handwriting readability.
- The first teacher gradebook test used Chrome, but the existing shared-device lock prevented me from switching directly from the learner account to Teacher One because an older unsynchronized record was still present. I did not bypass the protection or clear browser data. Instead, I used Edge as a separate browser environment to test the teacher gradebook.
- During the teacher gradebook test, the fourth learner's seeded digital submission appeared as Uploading. A read-only database investigation showed that its actual state was `QUEUED`, with no upload attempts or errors. I corrected the status mapping so the teacher now sees Waiting to upload instead.
- The development database proxy stopped accepting connections during testing. It was restarted without resetting or reseeding the database. The existing demo data remained intact.
- A development overlay also reported a hydration difference in the existing attendance status line during one page reload. The attendance component was not changed as part of Day 10.
- The biggest remaining limitation is that I did not create a real Cloudflare account, bucket, or credentials. Therefore, the R2 integration was tested using a mock storage service rather than a real cloud upload. Actual browser uploads, downloads, CORS configuration, and server-side verification against a real R2 object remain to be tested.

### What I learned

- I learned that different types of offline data require different synchronization approaches. Small structured records such as attendance and grades can use JSON batches, but photographs and documents require a separate file-upload process.
- I learned why a file should not be removed from the phone immediately after a successful upload request. The server must independently verify the stored file and confirm the Submission record before the application acknowledges completion.
- I learned how presigned URLs work. They allow the server to authorize a temporary upload or download without exposing permanent storage credentials or making learner files publicly accessible.
- I learned that SHA-256 checksums can be used to verify that the file received by the server matches the file originally selected by the learner. The server must calculate its own checksum instead of trusting the phone's claim.
- I learned how IndexedDB can store actual file data using Blob objects, while keeping file submissions separate from attendance and grade mutations. I also learned why database upgrades must preserve existing local records.
- I learned that image compression involves balancing file size and readability. Reducing a photograph as much as possible is not useful if it makes handwritten work impossible to read.
- I learned that a unified gradebook does not mean every type of work needs the same record. A digital submission is evidence of completed work, while its grade remains a separate GradeEntry record.
- I learned that browser storage warnings must be communicated honestly. A file can be saved in IndexedDB without the browser promising to retain it permanently.

### Testing and final result

**Paper assignment and gradebook testing:**
- Manually opened the Morning Group section gradebook and confirmed that it displayed 15 learners, their learner codes, four seeded assignments, and existing grades.
- Created a separate Paper assignment for the offline grade-entry test.
- Entered ten marks while Chrome was offline. The application displayed the warning that the edits were on the phone and waiting to send, but the browser had not promised to keep them.
- Reconnected to the internet and clicked Send saved edits. The application confirmed that the records had been sent.
- Refreshed the gradebook and confirmed that all ten marks remained displayed correctly.
- Skipped Learner 03 because of the existing unresolved grade conflict.

**Assignment creation testing:**
- Confirmed that teachers can create Paper, Digital, and Both assignments.
- Created a temporary Both assignment in the browser and verified that it appeared as a separate gradebook column. I removed that temporary assignment after testing.

**Learner file-upload and offline queue testing:**
- Signed in as Learner 01 and opened the Homework files page.
- Confirmed that the Digital assignment appeared while the Paper assignment was excluded.
- Selected an SVG file and confirmed that the application rejected it because its format was unsupported.
- Selected the initial small `sheet.jpg` test file. It was saved locally with a waiting-to-send warning.
- Refreshed the page and signed out and back in as the same learner. The queued file remained visible.
- Selected a larger 1.4 MB PNG photograph. The browser prepared it to 532 KB and saved it in the local queue. The application correctly warned that the 500 KB target had not been reached, but the file was still below the 1 MB maximum.
- Did not click Send pending submissions because real Cloudflare R2 storage had not been configured.

**Teacher gradebook and submission-status testing:**
- Opened the Morning Group gradebook in Edge as Teacher One.
- Confirmed that the first three learners displayed Submitted for their seeded Demo photo homework records.
- Investigated the fourth learner's record and confirmed that its database status was `QUEUED`, not `UPLOADING`.
- Corrected the status display and manually verified that the fourth learner now showed Waiting to upload, while the remaining learners showed Not submitted.
- Confirmed that the teacher-facing gradebook distinguishes between a digital file submission and its separate grade.

**Automated testing and verification:**
- Gradebook tests: 11 passed.
- Submission backend tests: 18 passed.
- Learner file and offline queue tests: 14 passed.
- Local database tests: 10 passed.
- Local record-edit tests: 7 passed.
- **Total: 60 tests passed across 5 test files, with 0 failures.**

Additional checks:
- TypeScript (`npx tsc --noEmit`) passed.
- ESLint passed on the changed source and test files.
- `git diff --check` reported no whitespace errors.
- The production build completed successfully, including the new learner homework page, teacher gradebook page, and submission API routes.
- Confirmed that the production build did not perform a database reset, migration, or reseed.
- Confirmed that the existing attendance synchronization and Day 9 version-vector code were preserved.

**Real Cloudflare R2 testing remains pending.** The implementation has not yet been tested against a real bucket. Actual presigned uploads and downloads, bucket CORS, server verification of real uploaded objects, and interrupted real uploads still require cloud configuration.

### End-of-day result

Day 10 was completed with the Hybrid Assignment Portal, offline paper gradebook, private digital submission backend, learner file queue, browser photo preparation, and teacher submission-status display implemented.

The ten-mark offline grade-entry test passed manually, and the learner file queue and photo preparation were also tested in the browser. Automated tests, TypeScript, ESLint, and the production build all passed.

The implementation was committed and pushed to GitHub. Real Cloudflare R2 acceptance testing remains pending until the private bucket and credentials are configured.

Later review, 30 November 2026: the provider in the paragraph above was the Day 10 choice. Commit `c970784` on 27 November 2026 points homework and course files at one private Backblaze B2 bucket. A course PDF upload and a learner download of that file were checked by hand. Automated tests still use a stand-in. Live homework uploads, an interrupted upload, and every permission case on that bucket were not part of that check. See the note after Day 19.

---

### Week 2 Review: 3 Decisions That Shaped the Project

1. **Decision:** Used version vectors instead of relying on phone timestamps for offline edits.
**Why:** During Day 9, I implemented version-vector conflict handling for grades and progress notes. Phone clocks can be incorrect, and relying on timestamps could cause the system to overwrite a newer edit with an older one. Version vectors allow the server to understand the causal order of changes made by different devices. When two devices edit the same record independently while offline, the system preserves both complete versions and allows an authorized teacher to resolve the conflict. I manually tested this using Chrome and Edge and confirmed that both versions were preserved and that later edits worked after conflict resolution.

2. **Decision:** Kept file uploads separate from the JSON synchronization engine.
**Why:** During Days 8 and 10, I established two different synchronization workflows. Attendance records and grades are relatively small pieces of structured data, so they can be sent through the existing JSON record-sync engine. Photographs and documents are much larger and may take longer to upload or fail partway through. Sending them through the same JSON batch could delay smaller records and make retries more complicated. I therefore built a separate IndexedDB file queue and foreground upload process. The file remains on the phone until the server verifies its contents and confirms that the Submission record has been finalized.

3. **Decision:** Compressed photographs in the browser before uploading them.**
**Why:** Refugee learning centres and learners may depend on mobile data and unreliable internet connections. Uploading unnecessarily large photographs can consume expensive data and take longer on weak connections. Preparing photographs on the phone can reduce the amount of data transferred before an upload begins. I tested this with a 1.4 MB PNG, which the application reduced to 532 KB. The 500 KB target was not reached, but the application retained the prepared image under the 1 MB maximum instead of forcing further compression that could affect readability. This taught me that saving data is important, but preserving the quality of a learner's submitted work is more important than achieving a particular file size.

## Day 11 of 20 · 2026-11-11

### What I built

- Built the Performance Dashboard with individual learner views, section performance views, and a center wide performance view for the Director.
- Added grade performance calculations for paper assignments, in class exams, and digital assignments. Grades are converted into percentages so assignments with different maximum marks can be compared.
- Added section grade averages using each learner's own settled grade average, so learners with more graded assignments do not have extra weight in the section average.
- Added attendance calculations using eligible past sessions. Cancelled sessions and future sessions are excluded. The dashboard also separates confirmed attendance from recording coverage and shows unmarked sessions.
- Implemented the academic trajectory labels: Improving, Steady, Declining, and Insufficient data. The calculation uses up to the latest eight settled marks, requires at least four marks, and compares the medians of earlier and later results using the approved 10 percentage point threshold.
- Ensured missing grades, ungraded assignments, and marks with open conflicts do not incorrectly affect the grade average or academic trajectory.
- Expanded the dashboard to include file receipt trends for digital assignments and the file submission part of Both assignments. Paper assignments are not treated as file submissions.
- Added a section level file receipt table and an individual learner file receipt table. These show expected files, received files, receipt dates, and the received by now rate.
- Documented the measurement rules in `docs/DASHBOARD_METRICS.md`, including how attendance, grades, academic trajectories, and file receipts are calculated.
- Added strict server side authorization. Teachers can only access their currently assigned sections, while Directors can see performance across their own center.
- Added automated tests for dashboard calculations, missing data, cancelled sessions, and access permissions.

### What went wrong

- The original dashboard implementation did not fully cover the submission trends required by LMS-7. I investigated the database structure and discovered that submission records do not preserve a complete history of every upload attempt. Instead of presenting an unreliable attempt history, we expanded the dashboard with assignment level file receipt tables using the server recorded receipt time.
- I had to clarify the difference between files received by now and files received on time. The dashboard measures whether the server has received and stored a file, even when it arrives after the due date. It is not an on time submission rate.
- I also approved additional rules for file receipt calculations. Only learners who are active now are included, and a learner is expected to submit a file only when their enrollment started on or before the assignment due date. Future assignments and assignments without due dates are excluded from the rate.
- During the final quality checks, the production build detected a missing `receivedAt` value in a stored file test fixture. The test fixture was corrected, and the production build passed afterward.
- Before committing, a staged diff check also detected an extra blank line at the end of `lib/lms/dashboard-metrics.ts`. I removed it and repeated the check successfully.
- I manually checked the dashboard calculations instead of relying only on the automated tests.

### What I learned

- I learned how to calculate academic trajectories without inventing false precision. A learner needs enough settled grade marks before the dashboard can reasonably identify a direction of progress.
- I learned that missing grades, unresolved conflicts, and cancelled sessions must be handled carefully so they do not distort performance calculations.
- I learned the difference between attendance confirmation and attendance recording coverage. A session can be included in the eligible total without having an attendance mark yet.
- I learned that submission trends and academic trajectories are separate measurements. Receiving a homework file does not automatically mean that the learner has received a grade.
- I learned that dashboard metrics must match what the database can reliably measure. When the database does not preserve historical upload attempts, the dashboard should not pretend that it can show them.
- I also learned that a dashboard is not just about displaying percentages and tables. Its calculations must be understandable, tested, and protected by server side permissions.

### Testing and results

**Automated checks**
- Focused dashboard tests passed: 22 tests across two test files.
- TypeScript check passed using `npx tsc --noEmit`.
- ESLint passed.
- Production build passed using `npm run build`.
- `git diff --check` passed after the final correction.

**Manual browser tests**
- Hand calculated Demo Learner 01's attendance. The dashboard showed 8 Present out of 17 eligible sessions, giving 47.1% confirmed attendance. Recording coverage was 76.5%, matching the 13 recorded attendance statuses out of 17 sessions.
- Confirmed that one cancelled class was excluded from the eligible attendance total.
- Checked Demo Learner 03, who had three settled marks. The dashboard correctly displayed Insufficient data because at least four settled marks are required for an academic trajectory.
- Confirmed that the open grade conflict was excluded from the settled grade average. The learner's displayed grade average of 71.0% matched the three settled marks.
- Tested the section file receipt table for Morning Group. It showed 15 expected files and 3 received files, giving a received by now rate of 20.0%.
- Checked individual file receipt records for two learners. Demo Learner 01 showed one received file out of one expected file, while Demo Learner 04 showed zero received files out of one expected file.
- Confirmed that Paper assignments were not included in the file receipt calculations.
- Signed in as Teacher Two and attempted to access the Morning Group performance page. Access was denied.
- Signed in as Director and confirmed that the Center Performance page displayed both sections.

## Day 12 of 20 · 2026-11-12

### What I built
- Built Progress Notes for learners with structured skill-gap tags, including reading, writing, speaking, and number sense.
- Added centre-defined custom skill tags so directors can manage the tags available to teachers.
- Integrated Progress Notes with the existing IndexedDB storage and Day 8 synchronization engine, allowing offline view events to be stored and synchronized.
- Reused the Day 9 version-vector conflict system so concurrent edits by different teachers can be preserved and flagged for review instead of silently overwriting one another.
- Enforced server-side authorization so only teachers currently assigned to a learner's section and the director of that learner's centre can view notes. Directors have read-only access.
- Added audit logging for note views and changes without copying private note text, learner names, or sensitive free-text information into the audit log.
- Added protection for offline note-view events so they are associated with the correct signed-in user and cannot be submitted by another person using the same shared device.
- Added automated tests covering permissions, note access, offline view recording, synchronization, skill tags, and audit-related behavior.

### What went wrong
- The first offline note-view implementation had a flaw: opening the teacher records page could trigger audit events for every note in the page's data, including notes the teacher had not actually opened.
- I investigated the problem and corrected the implementation. The system now records a view when an individual note is selected. If the server becomes unavailable, it can queue a view event only for a note that was already opened during that page visit. The queued event contains metadata only, never the note text.
- I also had to regenerate the compiled kiosk shell because it still contained an outdated IndexedDB version.
- Some existing database tests counted manually created test records alongside seeded demo records. I corrected the tests to identify the original seeded records without deleting or resetting any existing testing data.
- The database temporarily became unavailable during testing, so I restarted the local Prisma development database and verified that its migrations were still up to date.
- The final production build completed successfully, and the TypeScript, lint, and whitespace checks passed.

### What I learned
- I learned how to securely log actions, including who viewed a private note and when, without recording the actual content.
- I learned that audit logging must represent genuine user actions. Simply loading a page should not be treated as opening every record displayed on it.
- I learned how to reuse existing infrastructure, such as the Day 8 synchronization engine and Day 9 version-vector conflict resolution, instead of creating an entirely separate system.
- I learned the importance of structured skill tags instead of unrestricted free-text labels when recording information about vulnerable learners.
- I learned that shared-device offline systems need to protect not only saved changes but also the identity and ownership of queued activity.

### Scope adjustment
- The optional lesson-completion checklist was deferred. Its offline synchronization and conflict-handling behavior needed a separate safe design, so I did not introduce an incomplete implementation just to meet the original checklist.

## Day 13 of 20 · 2026-11-12

### What I built

- Built the Student Transition Profile (Handoff Report) system.
- When an Admin deactivates a teacher or an existing section assignment is ended, the system automatically prepares a section handoff report and an individual transition profile for every learner affected by the change.
- Each learner profile includes available attendance trends, grade trends, lesson completion information, skill gaps, and progress notes.
- Added snapshot protection so that the handoff preserves the relevant information from the time of the transition. Later changes to a progress note do not silently change the historical handoff.
- Added clear handling for incomplete historical data. For example, older handoff reports created before the new snapshot fields were introduced display a notice when detailed historical information is unavailable.
- Added recipient assignment. Reports go to the incoming teacher or to the Director when a single incoming teacher cannot be determined.

  Later review, November 2026: 'incoming teacher' here means the only other current teacher, or a teacher named during reassignment, not a newly arriving volunteer.
- Added the ability to print or save handoff reports as PDFs using the browser's print function.
- Built an Audit Log screen for Directors and Admins. It records important actions, including viewing grades, opening progress notes, opening handoff reports, and requesting a handoff report printout.
- Protected the audit trail by recording action details and limited metadata without copying private progress note text, passwords, tokens, or unnecessary personal information.
- Ensured that deactivated teachers cannot sign in while their historical records remain preserved.
- Added safeguards against duplicate handoff generation. Deactivating an already inactive account or ending an already ended assignment does not generate another handoff.
- Added role-based access controls so that incoming teachers can view their assigned handoff reports, outgoing teachers cannot access reports intended for their replacements, and Directors can access reports and audit records for their center.

  Later review, November 2026: 'incoming teacher' here means the only other current teacher, or a teacher named during reassignment, not a newly arriving volunteer.

### What went wrong

- The full test suite initially encountered local database connection failures. I restarted the local Prisma development database without resetting or reseeding it, preserving the existing demo data.
- An issue initially prevented an assignment created on the same day from being ended. This was corrected so that an assignment can end on the same UTC day while the outgoing teacher retains access to the section until that UTC day is over.
- Older handoff reports did not contain all the detailed snapshot information introduced by the new migration. The system now clearly identifies unavailable historical information instead of pretending that the data exists.
- The browser's Print and Save as PDF feature records that a print request was made, but the application cannot confirm whether the user actually saved a PDF.
- I did not perform a separate manual login attempt using a deactivated teacher account. The deactivation and access restrictions were covered by automated tests.
- No new libraries were required for PDF generation because the implementation uses the browser's built-in print functionality.

### What I learned

- I learned how to coordinate several related database operations inside a transaction so that a handoff is either generated completely or not generated at all.
- I learned how unique source keys and database constraints can prevent duplicate operations when users repeat an action.
- I learned how to preserve historical snapshots so that important transition information remains accurate even when records are edited later.
- I learned that an audit trail must balance accountability and privacy. It should record who performed an action, what happened, and when, without storing the private contents of the information being viewed.
- I learned how role-based access control protects transition reports when responsibilities move from one teacher to another.
- I learned that browser printing can provide a practical PDF export feature without requiring a separate PDF generation library.

### Testing and verification

- The final full automated test suite passed: **37 test files and 377 tests, with zero failures and zero skipped tests**.
- Focused handoff tests passed, including handoff generation, duplicate-trigger protection, assignment handling, metrics, and role-based access.
- Related authentication, progress note, grade, audit, and handoff tests also passed.
- TypeScript checks, ESLint, and the production build passed.
- Confirmed that all six database migrations were applied and the database schema was up to date.
- Manually checked the handoff report, incoming and outgoing teacher permissions, print page, and Audit Log.
- Confirmed that the Git commit was created and pushed successfully. The final working tree was clean.

## Day 14 of 20 · 2026-11-12

### What I built

- Built a standalone Python FastAPI risk-scoring service under `services/risk_engine/`, completely separate from the Next.js application and Prisma database.
- Installed Python 3.14.6 and created an isolated Python virtual environment with the required dependencies, including FastAPI, Pydantic, Uvicorn, pytest, and Ruff.
- Established strict privacy rules. At the time I described the identifier as an anonymous learner code, plus the minimum numeric information needed for scoring. It does not accept learner names, nicknames, contact details, progress-note text, or raw family narratives.

  Later review, November 2026: calling that code anonymous was too strong, and it is not the current description. The service receives the centre's real learner code, which the centre can match to the learner. See `docs/PRIVACY.md`.
- Implemented the three weighted risk indicators:
  - Absence pattern: five consecutive unexcused absences produce an indicator of 1.0. Ordinary excused absences contribute at 25% of the unexcused weight. Cancelled sessions are excluded, while blank sessions end an absence run without being counted as absences.
  - Missing assignments: calculated as missing assignments divided by expected assignments, with explicit handling for zero expected assignments.
  - Grade trend: implemented the approved eight-week calculation. It requires at least six valid, resolved grade observations spanning at least 28 days. It compares the median of the three earliest grades with the median of the three latest grades.
- Added grade-trend safeguards: grades are normalized to percentages, genuine zero grades are included, missing and unresolved grades are excluded, academic assessment dates determine chronological order, and deterministic identifiers resolve same-date ordering.
- Implemented the weighted risk formula:

  `Risk Score = 100 × (0.5 × absence + 0.3 × missing assignments + 0.2 × grade trend)`

- Added configuration validation for weights and thresholds. The starting levels are Watch at 40 or above and High at 70 or above. Invalid configurations are rejected.
- Implemented insufficient-data handling. A learner with fewer than three usable data points, or no calculable indicators, receives "Insufficient data" rather than a fabricated numerical score.
- Ensured that "Family circumstances (details not recorded)" absences do not increase the numerical score but produce a supportive "Check-in suggested" reason. These absences also end the current absence run.
- Ensured unavailable indicators do not cause the remaining weights to be redistributed. The service explains when information is insufficient instead of treating missing evidence as a good result.
- Created `docs/RISK_MODEL.md` to explain the calculations, data requirements, missing-value rules, thresholds, limitations, and privacy safeguards. Clearly documented that the default weights are starting estimates requiring calibration with real learning centers.
- Built the FastAPI endpoints, including `GET /health` and `POST /score`, with validated request and response models and automatically generated interactive API documentation at `/docs`.
- Added a README, dependency file, configuration file, and synthetic example requests. The Python virtual environment and generated caches are excluded through `.gitignore`.

### What went wrong

- During dependency installation, two setup processes accidentally ran simultaneously. Windows encountered a file-lock collision while one process was writing a package file. The other setup process completed successfully, and that completed environment was used for the final testing.
- A separate type checker was not installed. Ruff reported no issues, and the pytest suite passed.
- The risk-scoring service was deliberately kept disconnected from the Next.js application and database. Integration, saved RiskFlag records, scheduled scoring, and the Director's Check-in Suggestions screen were reserved for Day 15.
- No existing LMS records were reset, reseeded, or modified.

### What I learned

- I learned how to build a standalone Python microservice using FastAPI and how its automatic interactive documentation makes API testing easier.
- I learned how to separate a service from the main application so it can be tested independently before integration.
- I learned why privacy-conscious APIs should receive only the minimum information necessary rather than personal details.
- I learned how weighted indicators combine into a risk score and why missing or unavailable information must not automatically be interpreted as good performance.
- I learned how median comparisons can reduce the effect of an isolated low grade when evaluating academic trends.
- I learned the importance of chronological dates, minimum observation requirements, and deterministic calculations when working with offline data and delayed synchronization.
- I learned that a risk score should support human decisions rather than automatically label or penalize learners.
- I learned how to test mathematical edge cases with pytest and verify actual API responses through Swagger UI.

### Testing and verification

- All **55 automated pytest tests passed**.
- Ruff reported no issues.
- Confirmed that the FastAPI service started successfully and `GET /health` returned `{"status":"ok"}`.
- Opened `/docs` and manually submitted six synthetic test cases:
  1. Five unexcused absences produced a score of 50 and Watch level.
  2. Five excused illness absences produced a score of 12.5 with no risk level.
  3. Family-circumstances absences produced a supportive check-in suggestion without increasing the numerical score.
  4. Cancelled sessions between five unexcused absences were excluded without breaking the absence sequence. The score remained 50.
  5. An isolated low grade did not dominate the approved median calculation. Six grades spanning 28 days produced an early median of 81, a recent median of 78, a grade indicator of 0.3, and a total score of 36.
  6. Zero expected assignments produced an unavailable assignment indicator without a division-by-zero error. Five unexcused absences still produced a score of 50.
- Verified that the service returned HTTP 200 for all six manual requests.
- Confirmed that the existing Next.js application, Prisma schema, and local database remained unchanged.
- Committed and pushed the completed implementation successfully to GitHub.

## Day 15 of 20 · 2026-11-12 (End of Week 3)

### What I built

- Connected the Next.js application to the standalone Python FastAPI risk-scoring service through a protected server-to-server request. The browser never communicates directly with the scoring service.
- Implemented shared-key authentication between the two services. The key is stored in the local `.env` file and is not exposed through frontend environment variables or committed to Git. The Python service rejects scoring requests with a missing or incorrect key.
- Enforced privacy by sending what I then called anonymous learner codes, plus approved numerical indicators, to the risk service. Names, nicknames, database identifiers, contact details, progress notes, and private family narratives remain inside the main LMS.

  Later review, November 2026: calling that code anonymous was too strong, and it is not the current description. The service receives the centre's real learner code, which the centre can match to the learner. See `docs/PRIVACY.md`.
- Added a scoring-run system using `RiskScoringRun` records. Each run stores its calculation version, weights, thresholds, and scoring metadata. Results are saved against the existing `RiskFlag` records.
- Implemented safeguards against duplicate scoring results. A run cannot create multiple flags for the same learner, retries do not overwrite completed human decisions, and later scoring runs preserve older results.
- Built the Director's Check-in Suggestions page at `/director/check-ins`. It displays learners who may benefit from additional support, their risk level, score, and plain-language reasons.
- Added Director actions to mark a check-in as completed with an optional short operational note or dismiss a suggestion using an approved reason.
- Allowed Directors to adjust their centre's Watch and High thresholds. Validation ensures both values are whole numbers between 0 and 100 and that Watch is lower than High.
- Preserved the Day 14 risk calculation rules and recorded the calculation version, indicator availability, applied weights, and thresholds with each saved result.
- Added audit logging for viewing risk information, starting and finishing scoring runs, changing thresholds, completing check-ins, and dismissing suggestions. Audit records do not contain private operational notes, dismissal reasons, nicknames, or the service authentication key.
- Implemented graceful failure handling. When the Python service is unavailable, times out, or returns an invalid response, the Director receives a friendly message and no new results are saved. Existing suggestions and the rest of the LMS remain available.
- Kept automatic daily scoring out of scope because the production hosting environment has not yet been selected. The Director can manually trigger scoring without depending on a scheduler.

### What went wrong

- The first full automated test runs encountered local Prisma database connection failures. The database stopped accepting connections during testing. I restarted the local Prisma development database without resetting or reseeding it, preserving the existing demo data. The full test suite then passed.
- An older version of the Python risk service was still running on port 8000. It did not recognize the new authentication key and returned an unauthorized response. I stopped the old process and started the updated service.
- A stale Prisma Client initially caused an error involving the new `scoringDate` field. I regenerated Prisma Client using the project's Prisma configuration and restarted the Next.js development server. The page then loaded successfully without requiring another migration or changes to the database.
- The automated browser testing could not get past the shared-phone verification screen, which remained on "Checking this phone…". Therefore, I could not rely on automated browser interaction to complete the Director's workflow. I performed the required checks manually in the browser instead.
- I deliberately did not add scheduled daily scoring. The deployment host has not been selected, so implementing a production scheduler before confirming reliable scheduling support would have been premature.
- The Python service was briefly stopped during the resilience test. After confirming that the LMS handled the outage correctly, I restarted FastAPI successfully.

### What I learned

- I learned how to connect two separate applications securely using authenticated server-to-server requests.
- I learned why a private service should never receive more personal information than it needs. Anonymous learner codes and numerical indicators are sufficient for the risk calculation.
- I learned how scoring-run identifiers and database constraints help prevent duplicate results and protect existing human decisions when an operation is retried.
- I learned that historical risk results need to retain the calculation version, weights, and thresholds used when they were produced. Otherwise, an older score could become difficult to interpret after the model configuration changes.
- I learned how to design a system that fails safely. A separate risk-scoring service should not prevent teachers and learners from continuing to use the main LMS when that service is unavailable.
- I learned that a risk score should support a human decision rather than automatically penalize or label a learner. The purpose of the Check-in Suggestions page is to help Directors identify learners who may benefit from supportive attention.
- I also learned that automated tests and browser automation are not substitutes for manually verifying important real-world workflows, especially when authentication and shared-device protections are involved.

### Testing and verification

**Automated checks**
- Python risk-engine tests: **64 passed**.
- Ruff reported no issues.
- Next.js automated tests: **40 test files, 389 tests passed, 0 failed, and 0 skipped**.
- TypeScript checks passed using `npx tsc --noEmit`.
- ESLint passed.
- Production build passed, including the Next.js build and service-worker build.

**Manual browser tests**
- Signed in as the Director and opened the Check-in Suggestions page.
- Triggered risk scoring successfully. The application checked all 30 demo learners and saved 30 results.
- Tested invalid threshold values by attempting to set Watch to 80 and High to 70. The application rejected the values with a validation message, and the existing Watch 40 and High 70 settings remained unchanged.
- Checked Demo Learner 01. The learner appeared with Watch status and a score of 50. I marked the check-in as completed and added an operational note. The status and note remained saved after refreshing the page.
- Checked Demo Learner 02. The learner had a score of 0 and remained below the Watch threshold. The family-circumstances information produced a supportive check-in suggestion without increasing the numerical score. I dismissed the suggestion using the reason "Not needed", and the decision remained saved after refreshing.
- Confirmed that Teacher One could not access `/director/check-ins` and was redirected to the teacher homepage.
- Performed the service-down resilience test by stopping the Python FastAPI service while leaving Next.js and the local database running.
- Triggered scoring while the Python service was offline. The application displayed: "The risk check could not be completed. Saved suggestions are unchanged. You can try again when the scoring service is available."
- Confirmed that the existing check-in decisions and saved data remained intact and that other LMS pages continued to work normally during the outage.
- Restarted the Python service successfully after completing the resilience test.

The final manual browser verification was completed on **2026-11-13**.

The Day 15 implementation was committed and pushed successfully to GitHub as `82c1d4f`, with the message `feat(risk): connect director check-in suggestions to risk engine`. The working tree was clean after the push.

---

### Week 3 Review: 3 Decisions That Shaped the Project

1. **Decision:** Prioritize trustworthy measurements over impressive-looking dashboard numbers.
**Why:** A dashboard can display percentages and trends, but those numbers are only useful when their calculations are reliable. During Days 11–14, I made decisions to exclude cancelled sessions, missing grades, and unresolved grade conflicts from calculations where they should not contribute. I also used median comparisons for academic trajectories and grade trends to reduce the influence of isolated results. Minimum observation requirements prevent the system from presenting a confident trend when there is not enough evidence.
This approach means that the application can report insufficient data instead of inventing a conclusion. I learned that an honest measurement is more valuable than a complete-looking dashboard built on unreliable assumptions.

2. **Decision:** Make privacy and learner dignity part of the system architecture, not just the interface.
**Why:** The LMS handles information about vulnerable learners, so privacy cannot depend only on hiding sensitive details from the screen. During the development of Progress Notes, Handoff Reports, audit logging, and the risk-scoring service, I consistently limited what information each feature could access and store.
For example, I wrote here that the risk service receives anonymous learner codes and approved numerical indicators rather than names, private notes, or family narratives. Audit logs record that an action happened without copying the contents of private notes. Risk suggestions also remain supportive recommendations for human review rather than automatic decisions about a learner.

Later review, November 2026: calling that code anonymous was too strong, and it is not the current description. The service receives the centre's real learner code, which the centre can match to the learner. See `docs/PRIVACY.md`.
This decision shaped how I designed the database, APIs, permissions, and user interfaces. I learned that protecting learners requires privacy safeguards throughout the application, not only at the point where information is displayed.

3. **Decision:** Design for reliability, shared devices, and imperfect connectivity rather than assuming everything will always work.
**Why:** The intended users may work with limited connectivity and shared devices. During Days 12–13, I reused the existing IndexedDB synchronization system, version-vector conflict handling, and historical snapshots instead of introducing separate systems that could lose changes or overwrite records. I also ensured that handoff reports and important actions have appropriate safeguards against duplication.
Day 15 extended this decision to the application architecture. Keeping the Python risk engine separate means that a failure in risk scoring does not interrupt the main LMS. The service-down test demonstrated that the Director could receive a clear error message while existing suggestions and other application pages remained usable.
I also decided not to implement scheduled scoring until a reliable production hosting environment is selected. I learned that reliability is not achieved by adding more features. It comes from making deliberate decisions about failure handling, data preservation, retries, and the limitations of the environment.

### Overall reflection

Week 3 was an important stage in the project because the LMS developed beyond basic classroom management into a system that can help educators understand learner progress, preserve important information during teacher transitions, and identify learners who may benefit from additional support.

The three decisions above shaped the project around accuracy, privacy, and reliability. They also reinforced an important principle: technology should support educators in making better decisions without replacing their judgement or compromising the dignity and privacy of learners.

## Day 16 of 20 · 2026-11-13 to 2026-11-15

### What I built
- Built a server only donor export module (`lib/export`) for generating controlled reports using synthetic learner data.
- Implemented HMAC-SHA-256 pseudonymization using a high entropy `EXPORT_SECRET` environment variable. Pseudonyms are report scoped by default, meaning the same learner can be linked within one report but receives a different pseudonym in another report.
- Implemented aggregate statistics for retention, attendance, assignment completion and approved demographic breakdowns.
- Added adjustable small group suppression, with groups below the minimum threshold displayed as `<5`, and complementary suppression to reduce the risk of identifying small groups through other reported figures.
- Enforced a strict server side field whitelist so names, contact details, addresses, exact birth dates, free text notes, learner codes and internal identifiers cannot be included in exports.
- Restricted exports to active Center Directors and Admins, added saved funder requirements for pseudonymized learner level exports, and recorded successful exports in the audit log.
- Added CSV formula protection to reduce spreadsheet formula injection risks.
- Added enrollment completion dates and updated the attendance calculations used by the performance dashboard and teacher handoff reports. Unmarked sessions are excluded from the attendance rate rather than being treated as absences.
- Created a separate native PostgreSQL 18.7 test environment because the existing PGLite test environment repeatedly encountered connection limits, connection errors and transaction timeouts.
- Added a separate test database configuration, environment variables, database identity checks, safety guards and protected cleanup operations. The original Prisma development configuration and PGLite database were kept separate and unchanged.
- Applied all nine Prisma migrations and seeded the new test database with synthetic demo data.
- Successfully ran the complete Vitest suite against native PostgreSQL: 421 tests passed across 43 test files.

### What went wrong
- The donor export implementation and its database tests initially exposed reliability problems in the existing PGLite testing environment. Repeated test runs encountered connection resets, maximum connection errors and Prisma transaction timeouts.
- I spent additional time investigating Prisma connection pooling, Vitest worker cleanup and test fixture setup. Changes to the connection cleanup alone did not resolve the underlying testing instability.
- Instead of deleting or resetting the existing development database, I established a separate native PostgreSQL 18.7 database specifically for automated testing. I added safeguards to prevent test commands from accidentally connecting to the development database.
- The migration and seed process worked successfully on the new test database, and the full test suite subsequently passed.
- The Day 16 automated tests passed, but the four manual export checks could not yet be completed because the application does not have an Export screen or download endpoint. Those checks will be completed after the Day 17 interface is implemented.
- I have not yet visually inspected an exported CSV through the application. I will not mark that manual check as completed until I can generate a file through the finished interface.

### What I learned
- I learned that HMAC-SHA-256 uses a secret key to make pseudonyms harder to guess than ordinary unsalted hashes. However, pseudonymized data is not anonymous, and protecting the secret key is essential.
- I learned that report scoped pseudonyms allow records to be linked within one report without automatically allowing the same learner to be tracked across different reports.
- I learned that small group suppression needs more than simply hiding numbers below five. Complementary suppression and repeated queries also matter because other published figures can reveal hidden values.
- I learned that attendance rate and attendance coverage measure different things. Unmarked sessions should not be treated as absences, and the two figures need clearly defined denominators.
- I learned that automated tests passing is not the same as completing manual acceptance checks. The server side export module can work correctly even when the user interface needed to operate it has not yet been built.
- I learned that separating automated tests from the development database is important for protecting existing data and making tests more reliable. Native PostgreSQL provided a much more stable environment for this project's database backed tests.

## Day 17 of 20 · 2026-11-15

### What I built
- Built the visual Grant Export screen for Directors and Admins, with Aggregate report as the default option.
- Added the option for pseudonymized learner-level exports when an active funder requirement exists, with a warning that pseudonymized data is still sensitive and is not anonymous.
- Implemented server-side CSV and PDF report generation, including the center name, reporting period, headline statistics, and chart support where the data can be presented accurately.
- Enforced the same strict server-side field whitelist, small-group suppression, and complementary suppression rules across both CSV and PDF exports.
- Added automated privacy leakage tests that scan generated CSV and PDF content and metadata for prohibited synthetic learner information.
- Fixed an additional attendance privacy issue. The report previously showed a 33.3% attendance coverage figure even when the marked-session count was suppressed. Coverage is now hidden whenever the related attendance rate is suppressed.
- Completed the previously pending Day 16 database migrations for funder requirements and enrollment completion dates.

### What went wrong
- The Day 16 manual checklist could not be completed when originally scheduled because the Export screen and download endpoint had not yet been implemented. These checks were carried forward and completed after the Day 17 interface became available.
- The development database initially encountered connection problems. These were investigated and resolved, allowing the pending migrations and original DEMO data to be verified.
- The first attempt at the deliberate privacy leakage experiment used `Demo Learner 01`, but that name was not present in the disposable export-test fixture. The experiment was redesigned to use an existing synthetic display name already stored in the test fixture and collected by the leakage scanner.
- The final Git review identified trailing whitespace in `docs/future-improvements.md`. Correcting it also exposed an unintended UTF-8 BOM change. The original file encoding was restored, the whitespace was removed, and the amended commit eventually passed the Git whitespace check.
- The pseudonymized warning could not be manually verified through the normal demo interface because the DEMO center did not have an active funder requirement. This limitation was documented rather than modifying the original demo data to force the option to appear.

### What I learned
- I learned how to generate PDF reports on the server and keep their contents consistent with CSV exports.
- I learned that privacy protection must apply to every output format, including report content and metadata.
- I learned that complementary suppression is important because publishing one count can reveal another hidden count through subtraction.
- I learned that percentages can also reveal suppressed information when they are calculated from hidden totals. Related counts and percentages must therefore be suppressed together when necessary.
- I learned how to verify that an automated privacy test actually works by deliberately introducing a synthetic data leak, observing the test fail, and then restoring the original code and confirming that it passes.
- I learned the importance of backing up and verifying a local development database before carrying out database-related work.
- I learned that automated tests, manual acceptance checks, deliberate negative-control experiments, and production builds provide different kinds of confidence. All are important when validating a feature that handles sensitive learner information.

### Tests performed and confirmed

**Day 16 carry-over checklist**
- **Database migrations:** Verified that the two previously pending Day 16 migrations, `20261113160000_funder_requirements` and `20261113190000_enrollment_completed_on`, were applied. Prisma confirmed that all 9 migrations were present and the development database schema was up to date.
- **Development data preservation:** Confirmed that the original DEMO center and its data remained intact, including 30 learner profiles and 30 enrollments.
- **Director export test:** Signed in as the Director and generated an Aggregate CSV report. Opened the file and confirmed that it contained aggregate statistics without visible learner names or direct identifiers.
- **Small-group suppression test:** Verified that demographic groups below the minimum threshold of 5 were displayed as `<5`, with complementary suppression applied where necessary to prevent disclosure by subtraction.
- **Permission test:** Signed in as Teacher One and confirmed that the Grant Export link was unavailable, direct access to `/export` was denied, and no CSV or PDF download was generated.
- **Audit log test:** Checked the Director's Audit Log and confirmed that export events recorded the actor, date, report period, format, and relevant export details.

**Day 17 functional and privacy checklist**
- **Visual export test:** Signed in as the Director and generated both Aggregate CSV and PDF reports. Opened both files and confirmed that their statistics, suppression results, center name, and reporting period matched.
- **Manual privacy leak test:** Used Ctrl + F to search for `Demo Learner 01` in both the generated CSV and PDF. Neither file returned a match.
- **Attendance privacy test:** Confirmed that attendance coverage was suppressed whenever the related attendance rate was suppressed, preventing the coverage figure from revealing a withheld count.
- **Admin authorization test:** Signed in as Demo Admin and confirmed that the Grant Export page displayed a center selector.
- **Admin export test:** Generated Aggregate CSV and PDF reports as Demo Admin and confirmed that both downloads contained the correct center and reporting period.
- **Admin audit log test:** Confirmed that separate CSV and PDF export records were created, correctly attributed to Demo Admin and the DEMO center.
- **Deliberate privacy leakage experiment:** Temporarily inserted an existing synthetic learner display name from the disposable export-test fixture into the actual CSV output. The existing privacy test detected the prohibited value and failed with the expected generic leakage-detection message. Restored the original CSV writer and reran the same test successfully. The prohibited value was not printed in the test output.
- **Experiment cleanup:** Confirmed that the temporary experiment branch was deleted, no experiment changes remained, and `main` was clean at the original Day 17 commit.

**Automated validation and final Git checks**
- Focused export test suite: 29 passed.
- Full native PostgreSQL test suite: 429 passed, 0 failed, 0 skipped.
- Production build: passed.
- Final Git review: passed. No environment files, credentials, secrets, private data, generated reports, database files, Prisma schema changes, or migrations were included in the Day 17 commit.
- Successfully pushed the completed work to GitHub on `main`. Confirmed that the local branch and `origin/main` were synchronized and the working tree was clean.

**Outstanding manual verification**
- The pseudonymized learner-level warning was not visually verified in the normal demo interface because the DEMO center did not have an active funder requirement. The automated tests cover the eligibility and warning logic, but the visual check remains outstanding until a suitable test setup is available.

## Day 18 of 20 · 2026-11-17

### What I built

- Created `docs/architecture.md`, containing five Mermaid diagrams that visually explain the implemented architecture of Open LMS Refuge.
- Created diagrams covering the database structure, local storage, offline synchronization, conflict resolution, and the privacy and data export pipeline.
- Reviewed the diagrams against the actual code and implementation developed throughout the project, ensuring that they described how the application currently works rather than simply reproducing the original design plans.
- Created `docs/DECISIONS.md`, documenting 14 major technical decisions, including why each decision was made and the trade-offs considered.
- Reviewed the relationship between important architectural components, including authentication, local browser storage, attendance synchronization, conflict resolution, database relationships, and privacy protections.
- Traced the HMAC-based pseudonymization process used in donor exports to understand how learner identifiers are transformed and how the export process protects learner identities.
- Reviewed the five diagrams and technical decisions to improve my understanding of how the different parts of the application work together.
- Practised explaining the architecture diagrams in plain language so that I could understand and communicate the system without relying entirely on the technical descriptions.
- Committed and pushed the architecture documentation and technical decision log to GitHub.

### What went wrong

- The main challenge was ensuring that the diagrams accurately represented the application's actual implementation. The architecture had grown through several development phases, so it was important not to document features or system behaviour based only on the original plans.
- Mermaid diagrams did not always render reliably in Cursor's preview. The documentation therefore needed to be checked in GitHub or another Markdown preview to inspect the rendered diagrams properly.
- Another challenge was understanding how to represent different parts of the system without making the diagrams unnecessarily complicated. The diagrams needed to explain important relationships and processes while remaining understandable to someone reviewing the repository.
- The technical decision log also required more than simply listing technologies. Each decision needed to explain the reason behind the choice and the trade-offs involved.

### What I learned

- I learned how to use Mermaid, a text-based diagramming tool that allows architecture diagrams and flowcharts to be maintained directly in Markdown and rendered on GitHub.
- I learned that architecture documentation should describe the actual implementation, not just the intended design. As an application develops, its documentation must evolve alongside its code.
- I learned that a technical Decision Log is important for future developers and for myself. It records why a particular approach was chosen, what alternatives were considered, and what trade-offs were accepted.
- I developed a better understanding of how local browser storage, offline synchronization, server communication, and conflict resolution work together to support the application's offline-first features.
- I gained a clearer understanding of the database structure and how information moves between different parts of the system.
- Tracing the HMAC pseudonymization pipeline helped me understand how donor reporting can reduce direct exposure of learner identities while still producing sensitive data that must be protected.
- I learned that explaining architecture in plain language is a useful way to test whether I genuinely understand a system rather than simply recognizing technical terms or reading AI-generated explanations.

### Verification

- Reviewed the five architecture diagrams and checked their relationship to the implemented application.
- Reviewed the 14 documented technical decisions and their reasoning.
- Used the architecture walkthrough to practise explaining the system in plain language.
- Committed and pushed the documentation changes to GitHub.

## Day 19 of 20 · 2026-11-20 to 2026-11-21

### What I built

- Wrote the core project narrative for the README, including why Open LMS Refuge exists and how my real outreach experience and understanding of refugee education shaped its design.
- Used AI under my direction to format the README, create a CHANGELOG based on Git history, and add an honest project status table explaining what is implemented, what is incomplete, and what has not yet been deployed.
- Created `CONTRIBUTING.md` to explain how others can contribute to the project.
- Created and refined `docs/PRIVACY.md` to explain the information the application stores, where it is kept, what information may be sent to external services, and the privacy limitations of the current implementation.
- Created `docs/USER_FEEDBACK.md` with sections for actual interviews and pilot feedback. I kept these sections empty rather than inventing feedback that I had not received.
- Built the `docs/pilot/` documentation kit, including a plain-English teacher quick guide, an information and consent template for participating centres to adapt, and a five-question feedback form.
- Expanded the pilot consent template to explain learner account creation, local browser storage, the information used by the risk-scoring service, hosting arrangements, optional services, participant withdrawal, access responsibilities, and data retention. I left placeholders for centres to complete rather than inventing arrangements that have not been agreed.
- Reviewed and corrected existing project documentation, including the PRD, database documentation, risk model documentation, development log, and risk engine README, so they better reflect the application's actual behaviour instead of making unsupported claims.
- Manually reviewed the teacher quick guide against the application and corrected its instructions about absence reasons, sensitive information, offline attendance, shared phones, and practice records.

### What went wrong

- During the teacher guide verification, I discovered that Chrome refused the browser's persistent storage request. The application incorrectly treated this as meaning that IndexedDB could not save attendance, even though sufficient storage space was available.
- Investigated the problem with Cursor and corrected the attendance storage logic. Attendance can now be saved when the browser refuses the persistence request, provided there is sufficient measured storage space and the IndexedDB transaction and separate read-back verification both succeed. The application also displays a different message to explain that the browser has not promised to protect the records from automatic removal.
- The first offline attendance investigation became confusing because the browser redirected me to sign-in after opening the kiosk shell. I initially inspected a different teacher's class and account in IndexedDB. Comparing the account, section, and class session IDs helped me identify the mismatch, and I repeated the tests using Teacher One and the correct Morning Group class.
- During synchronization testing, the Attendance sync panel remained stuck on "Checking the server and sending attendance." The health check succeeded, but no attendance upload request appeared in the browser's Network panel.
- Further investigation revealed that Chrome was not completing the `CompressionStream` writer operation. Because the upload depended on compression finishing first, the application never reached the attendance submission request.
- Corrected the compression implementation to use a Blob stream, added a five-second timeout, and included a plain JSON fallback when compression fails or takes too long. This allowed synchronization to proceed without weakening attendance validation or acknowledgement checks.
- The first attempt to start another development server also revealed that the original Next.js server was already running on port 3000. I continued using the existing server instead of creating unnecessary additional instances.
- Updated the teacher quick guide to distinguish between attendance successfully saved locally but not guaranteed to be retained by the browser, and attendance that genuinely failed to save.

### What I learned

- I learned that writing project documentation is just as important as writing code. A functioning application is not enough if teachers, participating centres, and potential contributors cannot understand how to use it.
- I learned that documentation must describe the actual implementation. A privacy or consent document should not promise protections, hosting arrangements, or features that the application does not yet provide.
- I learned that privacy documentation for this project needs to explain the limitations of local browser storage, shared devices, external services, pseudonymized exports, and data retention. A pseudonymized report is still sensitive and must not be described as anonymous.
- I learned the difference between browser storage persistence and the ability to write to IndexedDB. A browser can refuse to promise that it will retain local data while still allowing the application to save and retrieve records successfully.
- I learned that a successful local attendance save and a successful server synchronization are two separate operations. The application must preserve pending records until the server confirms them.
- I learned that testing in an actual browser environment can reveal problems that automated tests alone may not catch. The Chrome compression issue was not obvious until the synchronization process was observed through the Network panel.
- I learned the importance of checking account IDs, section IDs, and class session IDs when investigating offline records. Without matching them, it is easy to mistake data belonging to another account or class for missing data.
- I also learned that AI assistance is most useful when I review its work, question inaccurate explanations, test the actual application, and make sure the final documentation reflects what has really been built.

### Verification

- Ran the complete Vitest suite: **434 tests passed across 43 test files**.
- Ran `npx tsc --noEmit` successfully.
- ESLint checks on the changed files passed.
- Manually verified attendance saving in Chrome while online and offline.
- Confirmed that locally saved attendance survived a page reload.
- Confirmed that pending attendance records were successfully synchronized with the server and that the waiting count returned to zero.
- Committed and pushed all 11 changed files to GitHub on November 21, 2026.

Later review, 30 November 2026: the Chrome save, reload, and sync above are a basic check. They are not the full attendance acceptance list. Still outstanding: 30 synthetic learners in under two minutes, a PostgreSQL row check that the event appears once, an interrupted upload and retry, and a shared-device account switch while a mark is unsent.

## Day 20 of 20 · 2026-11-22 to 2026-11-23

This is the last day of the original 20-day schedule. The commits below were made on branch `fix/day20-nextjs-security`. That branch was merged to `main` on 27 November 2026 in pull request #2 (`673f1e1`). The merge also contained later commits. Those later commits are not part of Day 20. They stay in the follow-up section.

### What I built

- Reviewed the application for security and privacy before any public demonstration. The review found changes worth making, and it also found requirements that were still open. It did not clear the project for real learner records.
- Upgraded Next.js from 16.4.2 to 16.4.6 in commit `ce99436`, timestamped 2026-11-22 06:39:38 +0800. That instant is 2026-11-21 22:39:38 UTC, so a GitHub comparison set to UTC can show 21 November. In this log it is 22 November, and it is the first commit of this security branch. The commit changes `package.json` and `package-lock.json` only. The commit message does not name an advisory, and this log does not add one. The upgrade followed two production-build failures under 16.4.2, described under Verification. A later reported build under 16.4.6 is also recorded there. That report was not rerun for this log entry.
- Added `npm run db:migrate:deploy` in commit `2cbba1b` (22 November 2026, 14:14 +0800). It runs `prisma migrate deploy` with the production Prisma config. `docs/DATABASE.md` says to run that command by hand against a direct database address, and not to run the development migrate command or the demo seed against a hosted database. I did not run it against a hosted database on this day.
- Rejected the published example values for `SESSION_SECRET` and `RISK_SERVICE_API_KEY` in commit `4a3fff2` (22 November 2026, 14:39 +0800). The Next.js app and the Python risk service both refuse those example strings. Tests cover that refusal.
- Changed the production PostgreSQL pool default to one connection in commit `7bb7dea` (22 November 2026, 14:54 +0800). If `DATABASE_POOL_MAX` is unset in production, the app uses 1 rather than the driver default of 10. The pool-size tests use their own Vitest config and do not open a database.
- Turned off the risk service's `/docs`, `/redoc`, and `/openapi.json` pages in commit `f0333a0` (22 November 2026, 15:28 +0800). The same commit states that a learner code sent to the service is not anonymous, and that a synthetic public demonstration must use HTTPS and must not receive real learner records. No Render service was created.
- Stopped shared caches from storing `/export`, `/audit`, and `/handoff` in commit `8a0002e` (22 November 2026, 15:47 +0800). The proxy sends `Cache-Control: no-store` for those protected pages. The cookie check is still not the permission check.
- Limited DEMO seed cleanup to known synthetic DEMO sign-in lockouts in commit `c0bdf78` (23 November 2026, 01:50 +0800). Reseeding the DEMO centre no longer deletes every lockout row. Lockouts for other centres, unknown accounts, and a shared network address stay. Those checks also use a Vitest config that does not open a database.
- Strengthened learner PIN checks in commit `89cc577` (23 November 2026, 03:19 +0800). A PIN that is not four digits cannot open a session, including when the request skips the form, and that attempt still counts toward the lock. A new test records that resetting a PIN revokes that learner's existing session and that the audit row stores the field name `pinHash` only, not the old PIN or the new PIN. Signing the learner out on a PIN reset was already in the account code from 5 November 2026 (`29a483e`). Day 20 checked that behaviour and said so on the reset screen. The PIN is still four digits.
- Corrected deployment, privacy, and setup notes in the same stretch of commits, including `README.md`, `docs/DATABASE.md`, `docs/DECISIONS.md`, `docs/PRIVACY.md`, `docs/RISK_MODEL.md`, and `services/risk_engine/README.md`. Commit `7f18465` (23 November 2026, 03:42 +0800) removed named organisations from the earlier outreach notes in this log and corrected the older description of the risk-service identifier. Calling that code anonymous was too strong. The service receives the centre's learner code.
- Closed a teacher's current class access immediately when the account is switched off, in commit `bc0021e` (23 November 2026, 07:39 +0800). A date-only end still includes the whole UTC day, so a row that started that day would have stayed open until midnight. The commit adds `accessClosed` on `section_teachers` and sets it during the switch-off. Switching the account back on does not clear that flag. The audit row records whether an incoming teacher was named. It does not store that teacher's id. The handoff reports from that switch-off are part of this commit.

### What went wrong

- The initial security review's production build failed twice while Next.js was still 16.4.2. Both failures were `SecurityFatalError`, and both stopped before the service-worker build. Those failures are not a passing build. The recorded response is the upgrade in `ce99436`. A later reported build under 16.4.6 passed. That report is under Verification. It was not rerun for this log entry, and it was made at `7f18465`, before the class-access commit `bc0021e`.
- `npm audit` reported vulnerabilities in the dependency tree. The counts are under Verification. The later report still had an unresolved Effect and Prisma advisory. Day 20 did not clear it.
- Gitleaks and pip-audit were not run. Those tools were not installed. Ruff was not part of the initial review. A later reported check did run Ruff, under Verification. A manual review of the tracked files in the review found no live secret. That manual look is not a complete automated secret scan.
- Local checks during this work were also described as hitting an unavailable Prisma database and a server/client module-boundary failure. I could not find a commit from 22 or 23 November that records either failure or a fix for it. The separate Vitest configs for the pool-size tests and the DEMO lockout tests say those checks must not use the database setup, because that setup connects. That avoids needing a database for those two files. It does not show that an unavailable database was repaired, and it is not a passing run of the full database suite. This entry does not treat either local failure as a successful test.
- The original Day 20 goal included a deployment and a release. No Vercel application, hosted PostgreSQL database, or Render risk service was created. No production migration and no demo seed were run against a hosted database.

### What I learned

- A passing test suite is not the same as a passing production build. The initial review had both, and the build failed.
- An example secret printed in `.env.example` can be copied into a real deployment. Rejecting that exact published value is a small check. It does not prove that the real secret is strong.
- One hosted copy of the site with the driver's default of 10 database connections can use up a small PostgreSQL allowance. The production default is now one connection per copy. The site still has to be pointed at a pooled address on purpose, and that hosted database did not exist on this day.
- Ending a class with a date can leave access open for the rest of that UTC day. Immediate switch-off needs its own flag.
- Finishing the 20 scheduled days is not the same as meeting every Phase 1 success criterion.

### Verification

These counts were reported during the Day 20 work. They were not rerun while this log entry was written. Automated checks and manual acceptance are separate. A passing automated run is not a completed attendance drill, a live cache check, a browser walkthrough, a hosted restore, or a deployment.

**Initial security review.** Reported before the fixes, while Next.js was 16.4.2.

- Vitest: 434 tests passed across 43 files.
- Python risk-service pytest: 64 passed.
- ESLint and TypeScript passed.
- `npm run build` failed twice with `SecurityFatalError`, before the service-worker build.
- `npm audit` reported unresolved dependency vulnerabilities: no critical findings, 8 high and 9 moderate across the full tree, and 3 high and 1 moderate in the production tree.
- Gitleaks and pip-audit were not run because those tools were not installed.
- A manual review of the tracked files found no live secret. That review was not a complete automated secret scan.

**Intermediate verification.** Reported while the fixes were still in progress, including after the pool-size change and again after the risk-service documentation change. This is an intermediate result, not the final result.

- Vitest: 443 tests passed across 45 files.
- ESLint and TypeScript passed.

**Later Day 20 verification.** Reported on 23 November 2026 at commit `7f18465`, before `bc0021e` closed class access. It is the latest automated report from that day's work. It does not include tests added in `bc0021e`, and it does not mean every security finding was fixed.

- Vitest: 461 tests passed across 47 files. The suite used the isolated test database. It did not migrate or seed.
- Python risk-service pytest: 67 passed.
- ESLint and TypeScript passed.
- `npm run build` passed under Next.js 16.4.6. It generated 50 pages, and the service-worker build wrote `public/sw.js` and precached 50 URLs.
- Ruff passed for the risk-service `app` and `tests` folders.
- `npm audit` reported 16 findings: 8 high and 8 moderate. These figures are from this later report. They are not the initial review's 8 high and 9 moderate.
- `npm audit --omit=dev` reported 3 high findings. Those three findings were the same Effect chain through `prisma` and `@prisma/config`.
- The production-relevant advisory was GHSA-7589-6fvf-x4pw, involving Effect 3.20.0 through `@prisma/config` 7.10.1. It was still unresolved. This report does not say that every vulnerability was fixed.
- `pip-audit` was not installed and was not run.

These automated results do not include the following as separate completed checks:

- A timed attendance submission for 30 synthetic learners.
- A live check of cache behaviour.
- A browser walkthrough of all roles.
- A hosted backup and restore drill.
- A production deployment.

### Final Day 20 result and Phase 1 decision

The scheduled 20-day development cycle was completed on 23 November 2026. The full original Day 20 deployment and release goal was not achieved. The application was not deployed as a live public demonstration.

The security review identified important improvements, and those improvements were committed on this branch. It also left unresolved requirements. No qualified external security or privacy review had been completed. A hosted backup and restore procedure had not been demonstrated. Phone storage remained unencrypted. The learner PIN remained four digits. The dependency findings from `npm audit`, and the privacy limits already recorded in the project, remained for later review. I do not claim that all security risks were fixed.

The project was not considered production-ready, and it was not approved for real learner records. Rather than marking every Phase 1 success criterion complete, I closed the original 20-day schedule with deployment, external review, and operational readiness still outstanding. Further work would continue as post-plan development, based on further verification and on actual educator feedback. This decision describes the end of 23 November 2026. It does not describe later events.

By the end of Day 20, all of the following were still true:

- No Vercel application had been deployed.
- No hosted PostgreSQL database had been provisioned.
- No Render risk-service deployment had been created.
- No production migration or demo seed had been run against a hosted database.
- No qualified external security or privacy review had been completed.
- A hosted backup and restore procedure had not been demonstrated.
- Phone storage remained unencrypted.
- The learner PIN remained four digits.
- Dependency and privacy findings remained for later review.

Day 20 closes the original 20-day development schedule. It does not mean that every Phase 1 success criterion was met or that the application was production-ready.

## Follow-up development after the original 20-day schedule · recorded 30 November 2026

This section was added from the Git history on `main` at `e1cf2f65c325b407d5aa4995e37fa7294e5fe700`. It records work after the original 20-day schedule. It is not a published release. `package.json` still says 0.1.0 as the starting project number. The 22 November Next.js upgrade and the 23 November class-access closure are in Day 20. The same branch was merged on 27 November 2026 in pull request #2 (`673f1e1`) and also contained the 26 and 27 November commits listed here.

### 26 November 2026 · Section assignments

- On 26 November 2026, `8e1ad54` puts staffed and unstaffed sections in one place, Manage section assignments. A section with no current teacher can be given an active teacher from that centre. That assignment does not create another handoff report.

### 27 November 2026 · Export screen and Backblaze B2

- Commit `2e533c1` adds the Export page controls that record a learner-level requirement and turn one off. The form asks for an explanation and an optional short reference. It does not ask for a funder name. The saved explanation cannot be edited. A learner-level download still needs the requirement to be active and a separate confirmation that the file is still sensitive and is not anonymous.
- Commit `c970784` stores homework files and course PDFs and MP3s in one private Backblaze B2 bucket. Homework object names start with `submissions/`. Course files start with `course-resources/`. The application key is not in this repository.
- A course PDF upload and a learner download of that file were checked by hand. Automated storage tests still use a stand-in. That hand check does not cover every homework file type, an interrupted homework upload, or every permission case on the live bucket.

### 26–27 November 2026 · Additional handoff and course-file safeguards

- Extended the teacher handoff workflow so a Centre Director explicitly selects the incoming teacher when preparing a handoff. Different sections can be reassigned to different eligible teachers.
- Restricted incoming-teacher selection to active teachers at the same centre. Teachers cannot select or reassign another teacher themselves.
- Preserved previous assignments, handoff notes, and reports, and added protection against generating duplicate handoff reports.
- Added course-file upload safeguards for the private Backblaze B2 storage workflow. The server verifies file type, size, and checksum before saving the material record. PDF files are limited to 25 MB and MP3 files to 20 MB.
- Kept course-resource uploads separate from learner homework submissions and prevented course materials still linked to timetable sessions from being deleted.
- Focused handoff tests covered report generation, duplicate-trigger protection, assignment handling, and access rules. Seventeen targeted tests across two files and ESLint passed during the initial implementation checks. The live browser check was not completed during that initial test run because the local database could not be started at the time. This is not recorded as a completed manual browser test for those dates.

### 28 November 2026 · UX Stage 2

- Pull request #3 (`01fa9db`) adds the shared menu. A teacher's bar is **Home**, **My sections**, **Attendance**, and **Gradebook**. **Materials** is on the bar on a wider screen and inside **More** on a narrow screen.
- Pull request #4 (`d740909`) reorganises the learner home around daily learning tasks.
- Pull request #5 (`64f0c8e`) puts the teacher's offline jobs on the home page as cards. Assigned sections are opened from **My sections**, not from a list on that home page.
- Pull request #6 (`63fc6bf`) reorganises the director home around centre operations.
- Pull request #7 (`7fb2849`) reorganises the administrator home around sections and accounts.

### 28–30 November 2026 · UX Stage 3

- Package A, pull request #8 (`ca1435e`, 28 November). The signed-in attendance line says **not saved yet**, **on this phone**, or **on the server**. **Save attendance** stays under the scrolling class list. The week being viewed marks **Today**. The installed kiosk can still say **Saved:** for a mark that is only on the phone.
- Package B, pull request #9 (`694b7bb`, 28 November). A grade waiting on the phone is shown in the gradebook. **Save marks on this phone** does not send it. **Send saved edits** does. The boxes stay locked until this visit has read the phone.
- Package C, pull request #10 (`65867e6`, 29 November). Homework messages stay on the task. A file still on the learner's phone is **Waiting on this phone**, and the learner sends it with **Send pending submissions**. Removing a course material asks for confirmation first.
- Package D, pull request #11 (merged as `b9307dd` on 30 November, including `22f0620`). Performance figures are labelled lines below 1280 pixels and tables from 1280 pixels. The calculations were not changed.
- Package E, pull request #12 (`7f202ee`, merged as `e1cf2f6` on 30 November). Check-in suggestions are placed before the run and threshold forms. Switching an account off and reassigning a section each ask before the change. The **This phone** count says it includes practice records and attendance waiting to send, and not grades, notes, or homework. Audit rows are labelled in plain words. The stored codes are unchanged.

A full validation reported for `e1cf2f6` passed 596 Vitest tests in 72 files, 67 pytest tests, ESLint, and the production build. This section did not re-run those commands. No centre feedback was added to `docs/USER_FEEDBACK.md`. No private pilot exists. At the end of November, no database restore had been demonstrated. The 4 December 2026 entry below records a later isolated restore drill. That drill does not change what was true on 30 November, and it is not production disaster recovery.

## Course offering architecture · December 2026

This note was written with the implementation on branch `feat/course-offering-architecture`. It is not a numbered day of the original plan, and it does not record centre approval, a pilot, or a learner outcome. `package.json` remains 0.1.0.

The original screens treated a section as one course's class. A learner group can study more than one subject, so the group and the subject are now different records.

- Offering-based access. A teacher is allowed in through a current `OfferingTeacher` row on an active offering. A learner is allowed in through an active enrolment in the group, then only the active offerings of that group.
- Director and administrator workflows. A group can be created before it has a subject. A director adds a course offering and assigns a teacher to that offering. An administrator does not receive section-only materials.
- Teacher and learner experience. A teacher sees one workspace per assigned subject, not every subject that shares the group. A learner's group card lists every active subject. A retired offering is not shown as available. Course-wide materials stay shared. A file saved for one offering stays with that offering.
- Timetable protection. There is still one weekly table. A save locks the offering, the group, and the teacher, then refuses an overlap of the same subject, the same group, or the same teacher. A non-cancelled class on a retired offering still occupies the teacher when the assignment covers that day.
- Handoff and staffing. A transition pack is for one offering. Ending one assignment does not end another. Switching an account off closes that teacher's current offering rows and writes one pack for each. A replacement teacher is checked for a timetable clash before the new row is saved. An offering with no current teacher is listed with its subject and group. A group with no offering is not listed as a teaching post.
- Legacy compatibility. `Section.courseId` and `SectionTeacher` are still in the schema. The seed and the one-offering mirror trigger still use `SectionTeacher`. New handoff and staffing paths do not. The two tables can disagree because a new offering assignment is not copied back. Older handoff packs with an empty offering id are not rewritten. Teachers cannot open them. Directors of that centre still can.

The schema step is commit `dc4326c`. Authorization is `f19b0fa`. Director and administrator screens are `60c2dab`. Teacher workspaces are `03f00f1`. Learner subject visibility is `21b42d8`. Retired-subject timetable protection is `3900716`. The offering handoff, lesson links, and documentation follow those commits and were not given a commit in this note.

## Follow-up development, acceptance testing, and v0.1.0 release · 30 November–18 December 2026

This section records work after the original 20-day schedule. It includes the separate Day 1–Day 2 acceptance plan, continued UX work, preparation for stakeholder discussions, features requested by learning-centre stakeholders, and the first educator-feedback release. It does not imply that the application was deployed for production use or approved for real learner records.

### 30 November 2026 · Day 1 acceptance checks

This was Day 1 of a separate acceptance-testing plan, not Day 1 of the original 20-day development schedule.

- Reviewed the automated testing baseline and corrected documentation that no longer matched the implementation.
- Checked corrupt-file validation and the handling of invalid files.
- Checked attendance correction records, including their linkage and ordering.
- Reviewed timetable integrity and the related validation rules.
- Ran the focused tests for the areas covered by the Day 1 checklist.
- The maintainer later confirmed that all Day 1 manual checks passed. This is a retrospective confirmation; individual screenshots and a separate detailed test log were not retained here.

The broader baseline recorded at commit `e1cf2f6` was 596 Vitest tests across 72 files, 67 Python risk-service tests, ESLint, and a production build. These baseline results should not be confused with the individual Day 1 acceptance checks.

### 1–3 December 2026 · Further learner experience and UX refinement

- Continued reviewing the learner experience with Claude, focusing on how learners could understand their weekly timetable and identify work they needed to complete.
- Refined the learner home around a weekly timetable and a clearer work-to-do area.
- Improved learner-facing widgets, dark-mode presentation, and contrast.
- Commit `b62511f` added the learner weekly timetable and work-to-do improvements. Commit `655e03d` followed with learner-widget and visual refinements. The work was merged through pull request #19, merge commit `73f6e22`.
- The later compact learner-home and timetable polish was recorded in commit `2a29bfb` on 4 December. It is not treated as a separate course-offering architecture change.

The aim was to make the learner home more useful for everyday learning rather than simply displaying administrative information.

### 4 December 2026 · Day 2 acceptance testing

This was Day 2 of the separate acceptance-testing plan. It was not Day 2 of the original 20-day development schedule.

The Day 2 work covered the main operational risks identified for an educator-feedback release:

- **Offline attendance:** Tested attendance for 30 synthetic learners, including saving locally, reloading, synchronizing, and checking that records were not duplicated. The functional checks were reported as successful, but the strict target for completing the operation within two minutes was not established.
- **Grade and progress-note conflicts:** Tested conflicting edits from two browser sessions. The checks confirmed that the conflict was surfaced and that the competing changes could be preserved and resolved rather than silently overwriting one another.
- **Homework uploads:** Tested supported image and PDF formats, invalid or oversized files, interrupted-upload recovery, duplicate handling, private storage, and access restrictions. These checks were reported as successful.
- **Shared-device isolation:** Checked that signing out and switching accounts did not expose the previous account's information in the tested desktop workflow.
- **Android:** Checked sign-in and navigation on an Android phone using local HTTPS. Android offline attendance synchronization was not conclusively demonstrated, so successful Android navigation should not be treated as proof that the complete offline synchronization workflow worked on Android.
- **Backup and restore:** Restored a custom-format PostgreSQL backup into an isolated PostgreSQL 18.7 test instance on port 55432. The restored database contained 39 public tables, and the checked row counts matched. This was an isolated restore drill, not a production recovery test or a byte-for-byte verification of every database object.
- **Role-based workflows:** Reviewed the relevant Director, teacher, and learner demonstration workflows.

These results were reported by the maintainer as completed manual checks. The available record does not include a full set of screenshots, device logs, or a retained restore artifact. The restore result therefore demonstrates the tested isolated recovery procedure, not a production backup and disaster-recovery capability.

### 13–14 December 2026 · Preparation for the Metadarsi discussion

- Prepared a synthetic risk-scoring demonstration using the existing Python FastAPI risk service and the LMS Director's Check-in Suggestions page.
- Added an idempotent synthetic demo-data command so the demonstration cases could be prepared without replacing the existing DEMO centre data.
- Prepared examples covering High, Watch, below-threshold, and insufficient-data outcomes. The demonstration retained the existing scoring approach: absence pattern, missing work, and grade trend, with Watch beginning at 40 and High at 70.
- Kept the risk feature framed as a prompt for supportive human review. The scores do not make automatic decisions about learners.
- Refined the Director's Check-in Suggestions page with clearer summary information, filters, ordering, compact learner cards, and expandable details. The insufficient-data section was kept separate so missing evidence would not be presented as a reassuring score.
- Revised the teacher attendance interface to make learner status, absence reasons, summary counts, and saving actions easier to understand.
- Ran a responsive UX sweep at 375, 768, and 1366 pixels in light and dark themes. The reviewed pages showed no horizontal overflow at 375 pixels. Some routes were skipped because the required credentials or data were unavailable.
- Six targeted tests for the check-in interface passed. The related attendance tests also passed.

At that stage, the broader suite reported 748 passing tests and four failures. The final build result for this particular preparation stage was not retained in the available record, so this entry does not claim that its production build passed. The successful checks above are the focused tests and responsive review actually recorded.

The work was preparation for the Metadarsi discussion. No meeting outcome or agreement to adopt or pilot the system is recorded here.

### 14–15 December 2026 · Grant report readability improvement

- Reviewed the grant-report experience and identified that the existing export-oriented presentation was difficult to read as a report.
- Improved the on-screen report presentation so the main figures and reporting period were easier to identify.
- Organised the information into clearer sections, including headline figures, totals, age groups, gender breakdowns, and privacy or interpretation notes.
- Improved labels and the distinction between the readable report and its downloadable CSV and PDF outputs.
- Reviewed the download flow and removed confusing competing actions so the report experience was easier to follow.
- Kept the underlying calculations, privacy safeguards, permission rules, and suppression requirements separate from the presentation changes. The readability work was not intended to change how grant-report figures were calculated.

The report was reviewed through the application during this work. This entry does not assign a new automated test count or claim a separate merge commit for the readability changes.

### 16–17 December 2026 · MRLC feedback, Family Portal, Myanmar localization, and Spreadsheet Tools

#### Stakeholder feedback

On 16 December, the project was presented to the head and a teacher at Myanmar Refugee Learning Centre (MRLC). MRLC had not decided whether to adopt or pilot the system and asked for time to consider it.

The feedback identified three important needs:

- A parent or guardian view of a child's learning information and progress.
- A Myanmar-language option alongside English.
- Spreadsheet-compatible export, printing, and import, because centres already use spreadsheets and may find a move to a learning management system difficult.

Spreadsheet-related feedback also came from the Metadarsi and MRLC discussions.

#### Parent and guardian portal

- Implemented a separate Parent role and guardian-to-learner links. Only an active centre director can create a parent account, link a child, or revoke a link. Teachers and administrators do not have that desk. `canManageGuardians` allows the director role only.
- Added a separate parent sign-in route at `/sign-in/parent`. Parents do not publicly register themselves, and parent accounts use a separate sign-in route from staff and learners.
- Restricted parents to the children linked to their accounts.
- Provided read-only access to the linked children's attendance, settled learning results, homework submission status, and timetable.
- Kept private staff notes, risk information, handoff reports, and staff-only information outside the parent experience.
- Kept the parent interface separate from the ordinary staff dashboard, without the staff sidebar and operational interface elements.

The initial Parent Portal and Myanmar localization implementation was merged through pull request #23 on 16 December 2026, at merge commit `174a733`. The feature commit was `7211c9f`, with the message `feat: add family portal with Myanmar localization`.

#### Family Update user experience

- Reviewed the parent homepage and child overview from the perspective of parents with limited experience using digital systems, small phones, shared Android devices, and inconsistent internet access.
- Compared three different design directions. The selected approach used a **Family Update** homepage as its foundation, included a **Coming up** section, and used subject grouping as a secondary way to organise information.
- Reviewed the implementation against the proposed designs and identified areas where the hierarchy, attendance explanation, marked-work status, waiting-for-marking status, and homework information could be clearer.
- Refined the child overview to put useful information first, followed by supporting records. The design work distinguished upcoming classes, attendance so far, marked work, and homework rather than presenting them as interchangeable measures of progress.
- Kept data and privacy safeguards central to the design. An absent attendance record was not treated as proof that a class took place or that a learner was absent. Attendance denominators were not to be invented where held sessions could not be verified. Homework and results were not combined unless they referred to the same assignment. Teacher comments, recommendations, goals, and progress claims were not fabricated.
- Continued reviewing the parent homepage cards, desktop page layout, mobile controls, language and sign-out placement, and parent-friendly wording.
- The maintainer recalls manually checking the Family Update refinements. Related automated checks included 31 tests across five files, TypeScript, ESLint, and a production build that completed with 76 pages.

The initial Parent Portal merge is confirmed in the Git history. The available commit record does not establish a separate merge commit for every later Family Update layout refinement, so this entry records those refinements as implemented and checked without assigning them a separate merge.

#### Myanmar localization

- Added the English and Myanmar language choice using the `lms-locale` cookie, with `en` and `my` locale values.
- Kept the design and page structure consistent while adjusting text to fit the interface.
- Treated the Myanmar wording as draft localization. It still requires review by a native Myanmar-speaking educator before it can be described as validated or fully approved.

#### Spreadsheet Tools

- Implemented the first and second phases of Spreadsheet Tools in response to stakeholder feedback.
- Added spreadsheet-compatible workflows intended to make it easier for centres to work with existing records and gradually adopt the LMS.
- Completed the recorded manual checks for both phases, and merged the work.

These features were developed in response to stakeholder needs. They do not indicate that MRLC or Metadarsi had approved a deployment or committed to a pilot.

### 18 December 2026 · Day 2 close-out and v0.1.0 educator-feedback release

The Day 2 acceptance work from the separate testing plan was brought to its release close-out. Remaining automated test and lint failures were addressed before the first version was tagged for educator feedback.

#### Final automated verification

At commit `f0e6db4`, the final release verification reported:

- `npm test`: **829 tests across 104 test files passed**.
- `npm run test:db`: **829 tests across 104 test files passed**.
- Python risk-service pytest: **67 passed**.
- TypeScript checks passed.
- ESLint passed without warnings.
- The production build passed and generated 76 pages.
- The service-worker build completed with 68 URLs in its precache, approximately 1.84 MB.

These are the recorded final verification results for the release work. They do not replace the separate manual acceptance checks described above.

#### Release and publication

- Created the `v0.1.0` release tag at commit `324a805`, the merge of pull request #26.
- Prepared the educator-feedback release notes in `docs/releases/v0.1.0.md`.
- Completed the subsequent publication-copy updates to the README, changelog, and release notes through pull request #27. The merge commit was `63b885e` on 18 December 2026.
- The `v0.1.0` tag remains at `324a805`; the later publication-copy merge did not move or retag it.

#### Release scope and limitations

Version 0.1.0 was prepared as an **educator-feedback release**, not as a public production deployment.

At release:

- No real-centre pilot or adoption decision had been confirmed.
- No production hosting environment or production database had been established.
- The Python risk service had not been deployed as a production service.
- No qualified independent security or privacy audit had been completed.
- The isolated backup and restore drill did not establish production disaster-recovery readiness.
- Myanmar translations remained subject to native educator review.

The release marks the first version prepared for external educator feedback. It does not mean that the system was production-ready or approved for real learner records.