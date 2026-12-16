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

## Parent and family wording

The family portal strings are an AI-assisted Myanmar draft written for parents. They have **not** been reviewed by a native Myanmar-speaking educator. Do not describe them as checked, approved, or ready for a centre to rely on.

The language switch was already saving `my` in the `lms-locale` cookie. Sign out changed because `common.signOut` already had a Myanmar sentence. The other family labels stayed English because the `parent.*` entries in `messages-my.ts` were still the English sentences copied in place. Those entries are now a Burmese draft.

Words a native educator should review:

- သင့်ကလေးများ for “Your children” (the glossary also has ကျွန်ုပ်၏ကလေးများ for “My children”).
- အိမ်စာ for homework, အလုပ်စာ for a piece of work, and ရလဒ် for results.
- အမှတ်စောင့်နေသည် for work waiting to be marked, and အပ်ပြီး / မအပ်ရသေးပါ for handed in.
- တက်ရောက်၊ ပျက်ကွက်၊ နောက်ကျ၊ ခွင့်, kept the same as the rest of the app.
- Weekday names on family dates (တနင်္လာ … တနင်္ဂနွေ) and time-of-day words မနက်၊ မွန်းတည့်၊ နေ့လယ်၊ ညနေ၊ ည. Digits stay in the existing Arabic numerals.
- The product name “Learning Space” is left in English on purpose. It is the app name, not a sentence.

Public entrance labels and the parent sign-in page already used the earlier Myanmar draft (`home.*` and `auth.parent*`). Parent sign-in errors now use `auth.loginMismatch`, `auth.loginLocked`, and `auth.loginDeactivated`. Those three are also an unreviewed draft.
