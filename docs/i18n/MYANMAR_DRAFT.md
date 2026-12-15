# Myanmar interface — draft, not validated

The Myanmar strings in `lib/i18n/messages-my.ts` are an initial draft.

They have **not** been reviewed by a native Myanmar-speaking educator. Do not describe this language as production-ready, formally validated, or checked by a native speaker.

Before a centre uses Myanmar as its main language, a reviewer should check:

- Terminology in `docs/i18n/GLOSSARY.md`, especially the rows marked for educator review.
- Whether sentences sound natural to teachers, learners, and parents.
- Attendance words: တက်ရောက်၊ ပျက်ကွက်၊ နောက်ကျ၊ ခွင့်.
- Short navigation labels on a narrow phone.

## What the language switch does

The choice is a display preference only. It is stored in the `lms-locale` cookie (`en` or `my`). It does not change the account, permissions, or any learner, attendance, grade, or note record.

An unknown cookie value is shown as English.

## What stays in the language it was entered in

Learner names and codes, teacher names and emails, centre names, notes, assignment titles, uploaded materials, and custom skill tags are not translated.

Spreadsheet files still use the existing English status words such as Present and Absent. The on-screen buttons can say တက်ရောက် while the file stays Present.

Calendar dates on the week board still use the existing numeric date format. Weekday chips are translated.

Some sentences that are built in the offline and sync libraries, server error text, and audit history lines are still English. Those are listed as follow-up work, not as approved Myanmar.
