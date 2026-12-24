# Open LMS Refugee – Future Improvements Backlog

These are potential improvements, confirmed issues, and outstanding verification tasks. The list began during development and testing through Day 10. Later reviews, including the note added on 30 November 2026, correct items whose original wording no longer matches the code. A corrected item is kept when work remains.

They are not automatically approved requirements for the current development phase. Review each item against the PRD, Execution Plan V3, and real educator feedback before implementation. This page does not make the prototype production-ready or pilot-ready.

The backlog distinguishes between:

- **Confirmed issue:** A behavior or limitation identified in the current implementation.
- **Unverified acceptance:** A required behavior that has not yet been demonstrated sufficiently.
- **Usability improvement:** An opportunity to make an existing feature easier to understand or use.
- **Pre-pilot requirement:** A security, reliability, or integration check that must be completed before the relevant feature is used with real learner data.

---

## 1. Timetable and Scheduling Improvements (Identified During Day 5)

### 1. Past-Date Session Creation Warning

**Observation:** The timetable currently allows teachers to create sessions for dates that have already passed.

**Possible improvement:** Consider adding a warning when a teacher schedules a session in the past. The system could still allow it when necessary for correcting or entering historical timetable information, but should make the selected past date clear.

**Priority:** Low  
**Status:** Not implemented

### 2. Display the Full Date in the Session Creation Form

**Observation:** The timetable displays both the weekday and exact date on its day cards. However, the session creation form displays only the weekday.

**Possible improvement:** Display the full date in the session creation form, for example, "Monday, 9 November 2026". This would help teachers confirm the exact date before creating a session and reduce scheduling mistakes.

**Priority:** Low  
**Status:** Not implemented

### 3. Consolidated Weekly Timetable for Learners

**Observation:** This item asked for the learner's week in one place. The learner home now loads that week through `listLearnerWeek` in `app/(signed)/student/page.tsx`. A subject page still opens that subject's own timetable.

**Status:** Implemented for the learner home week board. A further redesign of that board is not required by this item.

*Note: This combines the previous Consolidated Timetable and Direct Weekly Timetable Access items. The "not implemented" status was the status when the item was written. The December learner-home work superseded it.*

### 4. Detect Scheduling Conflicts Between Sections

**Observation:** The timetable save refuses an overlap of the same subject, the same learner group, or the same teacher. A non-cancelled class on a retired subject still occupies that teacher when the assignment covers the day. The check is in `lib/data/timetable.ts`.

**What remains:** The timetable has no room column, so it cannot refuse two classes in the same room. A room check would be new work if a centre later stores rooms.

**Priority:** Room check only, if rooms are added
**Status:** Teacher double-booking protection is implemented. A room clash check is not implemented.

### 5. Review Timetable Overlap Protection Against Simultaneous Submissions

**Observation:** The timetable save already refuses an overlap of the same subject, the same group, or the same teacher, and the transaction is written to lock those rows. A separate check of two people saving an overlapping class at the same moment has not been recorded.

**Possible improvement:** Review whether simultaneous timetable submissions could bypass the existing overlap checks. Ensure that the system reliably prevents conflicting sessions, even when multiple users create sessions at the same time.

**Priority:** High before a real pilot  
**Status:** Not verified

---

## 2. Attendance History and Synchronization Improvements (Identified During Days 6–8)

### 6. Improve Session History Ordering for Bulk Attendance Saves

**Observation:** When a teacher saves attendance for several learners at once, the resulting events appear in an unpredictable order in Session History. However, when the teacher subsequently corrects an individual learner's attendance, the correction correctly appears as the latest event.

**Technical finding:** The current history ordering uses server receipt time, database creation time, and finally the randomly generated database record ID. Events created together in one transaction can share the same timestamps, leaving the random ID to determine their display order.

**Possible improvement:** Introduce a reliable server-side ordering mechanism for attendance events. Preserve the intended order of events within a bulk save while ensuring later corrections appear after the original events.

Do not use phone timestamps to determine the order because device clocks may be incorrect.

**Priority:** High  
**Status:** Confirmed ordering issue; solution not implemented

### 7. Persist Attendance Correction Relationships in the Server Database

**Observation:** The local attendance records preserve correction references and sequence information. The synchronization payload also sends the correction references, and the server validates them. However, the server database does not currently store an explicit relationship between the original attendance event and its correction.

**Possible improvement:** Introduce an additive database change to preserve the correction relationship after synchronization.

Future synchronization should:
- Include the original server record ID when correcting an already synchronized attendance event.
- Resolve the server record ID when correcting an event that was originally created offline.
- Store the relationship in the new attendance record.
- Preserve the original attendance event without updating or deleting it.
- Retain the append-only correction history.

**Reason:** This would allow the database to preserve the actual correction chain instead of relying on reconstructed relationships in the history display.

**Priority:** High before a real pilot  
**Status:** Confirmed server-side persistence gap; future sync enhancement required

### 8. Verify the Complete Real-Browser Offline Attendance and Synchronization Path

**Observation:** On Days 7 and 8, Chrome and Edge refused persistent storage, and the app blocked the attendance save. That rule changed on 21 November 2026 (Day 19). A refused persistence promise does not by itself stop a local attendance write when the measured free space covers the rows and a separate read-back succeeds. The screen must not then claim that the browser will keep the data. The stronger "Saved on this phone" sentence still requires the promise.

Day 19 checked a basic Chrome save while online and offline, a reload that kept the marks, and a send that brought the waiting count to zero. That check is not the full acceptance list.

**Possible improvement / verification:**

1. Repeat the timed attendance test with 30 synthetic learners in under two minutes. This is also item 9. Day 6 timed 15 learners. Day 19 did not repeat the 30-learner timing.
2. Inspect PostgreSQL and confirm that the synced event appears once and has the correct offline-created indicator. Day 19 watched the waiting count return to zero. It did not record a row lookup.
3. Interrupt synchronization and verify a safe retry without a duplicate record.
4. Switch accounts on a shared device while a mark is still unsent, and confirm the next account cannot open that mark.

Do not treat a refused persistence promise as a reason to block every save when space and the read-back are enough. Do not describe that save as a promise that the browser will retain the data.

**Priority:** High before claiming complete Phase 1 offline attendance acceptance  
**Status:** Basic Chrome save, reload, and sync checked on Day 19. The four checks above are still outstanding

### 9. Complete the 30-Learner Attendance Performance Test

**Observation:** During Day 6, I manually tested attendance for 15 learners and completed the process in approximately 24 seconds.

However, Execution Plan V3 specifies a performance test involving 30 synthetic learners in under two minutes.

**Possible improvement / verification:** Repeat the timed attendance test with 30 synthetic learners. Record the actual result and confirm that speed does not compromise accuracy, readability, or accessibility.

**Priority:** Medium  
**Status:** Not yet verified against the full 30-learner benchmark

---

## 3. Shared-Device and Handover Usability Improvements (Identified During Days 6–7)

### 10. Improve Sign-Out and Waiting-Record Message Wording

**Observation:** The lock screen now follows the counted queue. When that count is above zero it says how many records are still waiting. When the count is zero it says "No unsent records are blocking the next sign-in." The home box **This phone** says its count is practice records and attendance marks waiting to send, and that grades, notes, and homework are not included. If those records cannot be checked, the sign-out decision text says they were not deleted and not to hand the phone over yet.

The sign-out result still says "Marks waiting to send are still here" after a successful lock, including when the counted queue is zero. That sentence does not follow the count.

**Possible improvement:** Make the sign-out result use the same count as the lock screen.

Examples:
- When records are pending: "3 records are still waiting to send. They remain on this phone."
- When no records are pending: "No unsent records are waiting on this phone."
- When the queue cannot be checked: keep the current warning that the records could not be checked and that the phone must remain locked.

Preserve the existing locking and unsynchronized-data protection. Sign-out must still lock the application without encrypting or erasing unsent records.

**Priority:** Low  
**Status:** Partly improved on 30 November 2026. The lock screen and the home count follow the queue. The sign-out result sentence does not. Authorization and locking behavior must remain unchanged

### 11. Explain Handover Permissions More Clearly

**Observation:** The handover screen says that a teacher, director, or admin can write a handover note, but does not explain the restrictions on teacher permissions.

**Possible improvement:** Clarify the role permissions on the screen:

- Teachers can release a locked learner account only when the learner is enrolled in at least one section currently assigned to that teacher.
- Directors can release accounts within their center.
- Admins have the broader administrative permission.

The screen should explain why a teacher might not be authorized to release a particular learner's shared-device lock.

Do not weaken or change the existing server-side permission rules merely to simplify the interface.

**Priority:** Low  
**Status:** Confirmed usability gap; existing authorization rules remain in place

---

## 4. Digital Homework File Improvements (Identified During Day 10)

### 12. Reject Corrupt and Incomplete Uploaded Files

**Observation:** During manual testing, a 4-byte file named `sheet.jpg` was accepted into the local queue because it had a JPEG-like opening signature.

The existing file validation checks file signatures, but a valid-looking opening signature does not prove that the complete image or document can actually be opened.

**Possible improvement:** Strengthen file validation so that malformed, truncated, or corrupt images and PDFs are rejected.

Test:
- Valid JPEG, PNG, WebP, and PDF files.
- Files containing only a valid opening signature.
- Truncated JPEG, PNG, and WebP files.
- Corrupt PDFs.
- Files whose extensions or browser MIME labels do not match their actual content.

The server must independently validate files before marking a Submission as stored. It must not rely only on the browser's validation.

**Reason:** Learners and teachers should not receive a Submitted status for a file that cannot actually be opened or reviewed.

**Priority:** High before a real pilot  
**Status:** Additional validation gap identified during source review

### 13. Finish the remaining live-bucket homework checks

**Observation:** Day 10 selected Cloudflare R2 and tested uploads with a stand-in, because no real bucket existed then. The current provider is the private Backblaze B2 bucket named in [STORAGE.md](STORAGE.md). Choosing or creating another provider is not the remaining work. Homework objects use `submissions/`. Course PDFs and MP3s use `course-resources/` in the same bucket. Automated tests use a fake storage client and do not call Backblaze. A course PDF upload and a learner download of that file were checked by hand. That does not cover every homework file type or a cross-learner attempt on the live bucket.

**Possible improvement / verification:** Using the existing private bucket, finish the homework checks that have not been repeated by hand. Do not create another bucket or make this one public.

Test:
1. Start a digital homework submission from a real browser.
2. Upload an actual JPEG, PNG, WebP, or PDF within the 1 MB homework limit.
3. Verify that the server reads the stored object and independently calculates its SHA-256.
4. Confirm that the Submission becomes STORED only after successful verification.
5. Test authorized teacher and learner downloads.
6. Attempt cross-learner and cross-section access using another submission ID.
7. Confirm that the phone removes its queued file only after server finalization is acknowledged.

No public file URLs should be introduced. An interrupted upload is covered separately in item 15.

**Priority:** High before real digital submissions or a real pilot  
**Status:** Course PDF upload and learner download checked by hand. Homework live-bucket checks still outstanding

### 14. Verify Photo Compression Quality Using a Synthetic Worksheet

**Observation:** A 1.4 MB PNG image was successfully prepared to 532 KB. The application correctly warned that the 500 KB target had not been reached while retaining the file below the 1 MB maximum.

However, the manually tested image was an anime wallpaper rather than a worksheet. Therefore, the readability of printed text and handwriting after compression has not been demonstrated.

**Possible improvement / verification:** Test with a synthetic worksheet containing small printed text and handwritten answers.

Compare:
- The original image.
- The prepared compressed image.
- File sizes before and after preparation.
- Readability at normal viewing size.

Only pursue further compression when legibility can be preserved.

**Priority:** Medium  
**Status:** Compression demonstrated; worksheet legibility acceptance test outstanding

### 15. Verify File-Upload Retry Behavior After Reconnection

**Observation:** The learner file queue uses a foreground action called "Send pending submissions". It does not perform background uploads through the Service Worker.

**Possible improvement / verification:** With the private Backblaze bucket already configured, interrupt a homework upload, reconnect, and confirm that the learner can resume the queued submission through the foreground send action without losing the file or creating a duplicate record.

Document that the learner initiates the send process. Do not describe the current implementation as automatic background synchronization.

**Priority:** High before real digital submissions  
**Status:** Automated retry tests passed; a live Backblaze interruption and recovery test is still outstanding

---

## 5. Pre-Pilot Readiness Requirements

These are broader readiness requirements rather than requests to add unrelated features.

Before real learner information is introduced:

- Complete a specialist privacy and security review of local IndexedDB data, shared-device isolation, session expiry, logout and handover behavior.
- IndexedDB is not encrypted by default, and browser storage can still be evicted. [PRIVACY.md](PRIVACY.md) says so. The specialist review of that storage is still outstanding.
- Confirm the retention and recovery policy for unsynchronized attendance, grades, notes, and homework files. The application does not implement real learner erasure or a retention procedure. On 4 December 2026 the maintainer reported an isolated PostgreSQL 18.7 restore drill: 39 public tables and matching checked row counts. The backup file is not in this repository. That drill did not establish production disaster recovery.
- Finish the remaining live-bucket homework upload and download checks, including a cross-learner authorization attempt and a live interrupted upload. A course PDF upload and a learner download have already been checked by hand. The provider is the existing private Backblaze bucket, not a new Cloudflare R2 bucket.
- Finish the attendance checks that are still not recorded as their own evidence: a 30-learner send completed in under two minutes, a direct PostgreSQL row check of one attendance save, an interrupted attendance upload and retry, and an account switch that leaves an unsent mark. On 4 December 2026 the maintainer reported a functional 30-learner save, reload, and send, and reported that the two-minute target was not established. Android sign-in and navigation were checked. Android offline attendance synchronization was not conclusively demonstrated. Those reports have no screenshots or device logs in this repository. A refused persistence promise is not, by itself, a failed save.
- No private pilot deployment exists. Use the public demonstration and this repository with synthetic learner data only.

Do not claim production or real-pilot readiness merely because the automated tests and production build pass.

---

## 6. Grant export

### 21. Funder-requirement management screen

**Observation:** Day 17 could download a pseudonymized file only when an active `FunderRequirement` row already existed. The Export page now records a requirement and turns one off. It asks for an explanation and an optional short reference. It does not collect a funder name. The explanation cannot be edited after it is saved. The demo seed still does not invent a requirement.

**Possible improvement:** Allow a director to correct the explanation without creating a second row.

**Priority:** Later
**Status:** The record and turn-off screen is implemented. Editing the saved explanation is not.

---

## Priority Summary

| Improvement | Priority | Status |
|---|---|---|
| Past-date session warning | Low | Not implemented |
| Full date in session form | Low | Not implemented |
| Consolidated learner timetable and homepage shortcut | Medium | Implemented on the learner home |
| Cross-section scheduling conflicts | High before pilot | Teacher double-booking is implemented. A room check is not |
| Simultaneous scheduling conflict protection | High before pilot | Not verified |
| Session History ordering | High | Confirmed issue |
| Server-side attendance correction links | High before pilot | Confirmed gap |
| Real-browser attendance save and sync | High | Day 19 checked a basic Chrome save, reload, and sync. PostgreSQL row check, interrupted retry, and shared-device switch remain |
| 30-learner attendance benchmark | Medium | Not verified |
| Sign-out message wording | Low | Lock screen and home count updated. Sign-out result sentence still ignores the count |
| Handover permission explanation | Low | Improvement identified |
| Corrupt/truncated file validation | High before pilot | Additional gap identified |
| Worksheet compression readability | Medium | Outstanding verification |
| Real upload interruption and retry | High before digital pilot | Outstanding on the live Backblaze bucket |
| Funder-requirement management screen | Later | Record and turn-off are on the Export page. Editing the saved explanation is not. |

**Important:** These improvements are not automatically added to the current development schedule. Review them against the PRD, Execution Plan V3, real educator feedback, and the project's remaining priorities before implementation.