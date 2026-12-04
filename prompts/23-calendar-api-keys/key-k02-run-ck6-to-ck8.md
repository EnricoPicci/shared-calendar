Build steps ck6, ck7 and ck8 of `docs/CALENDAR_KEYS_PLAN.md`, in a row.

ck2 to ck5 are done and committed on the branch `calendar-api-keys`: the assistant already asks
Claude with the keys of the calendar that pays. What we want now:

- ck6: when a calendar's own key is refused or out of money, a mail goes at once to the
  calendar's Administrator and the super-users. A rate limit sends no mail.
- ck7: the assistant reads and changes only the calendars that have the assistant. A super-user
  is not limited. The instructions say so.
- ck8: the page's services know the new routes and fields, and read `assistant_off` as an
  outcome of its own. The screens are ck9.

Each step is committed on its own, with its "as done" note in the plan. Nothing is pushed and
nothing is deployed. Do not touch the screens of the page, but for the one sentence below, and
do not run the paid evaluation: its new requests are written only.

Read first: `docs/CALENDAR_KEYS_PLAN.md` (the three steps, the rhythm, ck5's note),
`docs/CALENDAR_KEYS_ARCHITECTURE.md`, `docs/EMAIL_ARCHITECTURE.md`,
`docs/CONVERSATIONAL_ARCHITECTURE.md`, `docs/FRONTEND_SERVICES.md`.

Decided with me (2026-12-04):

1. The local stack may be restarted when a step needs it (ck6 adds a function).
2. No stop between the three steps. The run stops only on a check that stays red, on the code
   proving the design or the plan wrong, or on a decision that is mine.
3. The mail's words, in English and in Italian, are written from the design's table. I read
   them at the fake mail at the end.
4. ck8 also gives the panel one plain sentence for `assistant_off`, in both languages: "The
   assistant is not available for this calendar". Nothing else of the screens changes.
5. This brief is committed with ck6.

To settle in the session:

1. ck6: one mail per key and reason in ten minutes is kept per container. Say if the code shows
   that this sends too many mails.

Ask first what is not clear. At the end, one short report: what each step built, what was found
in the code, and what I should look at (the mails at the fake mail, in both languages).
