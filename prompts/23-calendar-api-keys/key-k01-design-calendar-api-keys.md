Design an Anthropic API key per calendar.

Today the assistant has one key, set by the operator (`npm run assistant-key`). Every calendar
uses it. What we want:

- The global key stays.
- Each calendar has a switch: may it use the global key?
- Each calendar may have its own key. Only its Administrator or a super-user can set it.
- If the calendar's own key fails and the switch is on, the global key is used instead.
- With no own key and the switch off, the assistant is hidden for that calendar and its routes
  say no.

Design only, in a new file `docs/CALENDAR_KEYS_ARCHITECTURE.md`. No code, and no change to the
existing documents: the design lists what it will change in them.

Read first: `docs/CONVERSATIONAL_ARCHITECTURE.md`, `docs/MULTI_CALENDAR_ARCHITECTURE.md`,
`backend/src/lib/anthropic.ts` and the hard rules in the root CLAUDE.md.

Decided with me (2026-12-03):

1. Who pays: the calendar on the screen. `continue` and `confirm` use the key of the message
   they follow.
2. Where a key is kept: Parameter Store, one per calendar under one path, with a written
   exception to the no-wildcard rule.
3. A saved key is never shown again: only "set, ends in …abcd", Replace, Remove.
4. The switch: only a super-user changes it. On for today's calendars, off for new ones.
5. Move to the global key only when the calendar's key fails (refused, its spending or rate
   limit), not when Anthropic is down.
6. The list of calendars the page loads says, per calendar, whether the assistant is there;
   the routes refuse with a new error. With no calendar on the screen, a person uses the first
   calendar they joined that has the assistant, or none. A super-user always uses the global
   key. A person with no accepted calendar has no assistant. The assistant never touches a
   calendar without the assistant.
7. The screen: an "Assistant" part in the calendar's Settings (the key; the switch, which the
   Administrator sees but cannot change); the super-user's list shows own key, global or off.
   Pictures before code.
8. Privacy: saving a key, the Administrator ticks a box taking responsibility for their
   Anthropic account. People are told in the panel and the privacy notice.
   `docs/GDPR_REGISTER.md` gets the case; the lawyer checks it.

Ask what is not clear before starting. First the design for my review, the plan after.
