# Shared Calendar: the assistant's page on a phone (plan)

**Version:** v7 (2026-12-03): a3 done, released with `docs/PAGE_PHONE_PLAN.md` as `v4.3.1`; the plan is finished. v6 (2026-12-02): step a2 done and seen on the iPhone; the release (a3) waits, on the Product Owner's word, for another set of changes to the page. v5 (2026-12-02): step a2 done but the look on the iPhone, its note under the step. v4 (2026-12-02): step a1 done, its note under the step. v3 (2026-12-02): step a0 done, its note under the step. v2 (2026-12-02): the Product Owner chose D1 every field, D2 yes, D3 beside (section 8), and asked for pictures of the page after the changes before anything is built: step a0. v1 (2026-12-02): the plan, for the Product Owner's review. Nothing built.
**Brief:** `prompts/21-assistant-on-phone/phone-a01-plan-the-assistant-page-on-a-phone.md`, with its
two pictures `IMG_6361.PNG` and `IMG_6362.PNG` (an iPhone 15, Safari, Italian, the keyboard open).
**Governed by:** `docs/FRONTEND_ARCHITECTURE.md` section 6.1 (the assistant's panel). On any
conflict it wins and this plan is fixed; each step writes what it changes into it.

---

## 1. The answer in short

- **The page is not too wide. Safari zooms in.** Every field of the page has 15 px text
  (`frontend/style.css`: `:root { font-size: 15px }`, fields `font: inherit`). Safari on an iPhone
  zooms into any field whose text is under 16 px when it is tapped, and stays zoomed after.
  That zoom cuts "Messaggio", "Messaggi rimasti oggi", the messages and "Invia", and makes the
  page scroll sideways. The layout itself fits a phone's width.
- **The keyboard covers the panel.** On an iPhone the keyboard does not make the window
  shorter. The panel, fixed to the bottom and 85 % of the window tall, stays under it; Safari
  pushes the page up to show the field, and the panel's top goes off the screen.
- **First, pictures** of the page as it will be, to agree on before anything is built (a0).
- **Two small steps fix both**: fields at 16 px on a phone (a1), the panel kept above the
  keyboard (a2). A third step records the change and releases the page (a3), on your word.

---

## 2. The causes, in the code

| What the pictures show | Cause | Where |
|---|---|---|
| Messages cut on the left, sideways scroll | Safari's zoom on a field with text under 16 px | `frontend/style.css`, lines 5 and 14 (`font-size: 15px`, `font: inherit`) |
| "aggio", "essaggi rimasti oggi" | The same zoom | the same |
| "Invia" cut, or seen after a sideways scroll | The same zoom | the same |
| Little of the conversation left, its top under the clock | The keyboard covers the bottom of a panel sized to the whole window | `frontend/style.css`: `.assistant { position: fixed; bottom: 0 }`, `.assistant.open { height: 85dvh }` on a phone |

What is already right, and stays:

- The panel spans the window (`left: 0; right: 0`); every part of the bar can shrink
  (`.compose`, its label and field have `min-width: 0`). At 390 px wide the field keeps about
  200 px beside "Messaggio" and "Invia", in English and in Italian.
- A message wraps a long word or name (`.message .text { overflow-wrap: anywhere }`), and is at
  most 85 % of the conversation's width.
- The conversation scrolls to its end when an answer arrives, when the panel opens, and when it
  was at its end (`frontend/src/views/assistant.view.ts`, step 3 of `mountAssistant`).

Not the fix: `maximum-scale=1` in the page's `<meta name="viewport">` stops Safari's zoom, but on
Android it also stops a person from enlarging the page with two fingers, which a person with
poor sight needs. Rejected.

---

## 3. Where the brief is wrong

- "The page is wider than the screen": it is not; Safari shows it enlarged. The fix is the
  fields' text size, not the layout.
- Point 1, long names wrapped, and point 3, the latest message in view: the code already does
  both. They fail on the iPhone only because of the zoom and of the keyboard. Nothing is added
  for them but what a1 and a2 do.

---

## 4. Other screens with the same fault

The cause of the zoom is shared: every field of the page is 15 px. On an iPhone each of these
zooms when tapped:

- the sign-in, "Choose your password", "Forgot your password?";
- "My details", "Your details", "Password";
- the week's dialogs: book (the note), change, the appointment's note, "E-mail…";
- the Administrator's settings, users (the invitation), availability (types, patterns, a date);
- the super-user's "All calendars" (a new calendar, "Delete" with the name typed);
- the dialogs that ask for a calendar's privacy notice.

The keyboard's fault is the panel's own: the other screens scroll in the page, which Safari
handles itself.

All fixed in step a1 (decision D1).

---

## 5. The changes, file by file

**a0. Pictures of the page after the changes**

No file of the repository changes. A script in the session's scratch folder opens the page of
the local stack in the walk's browser (Playwright's Chromium, already installed), at an iPhone
15's size (393 × 852 points, three pixels a point), signed in as `alice@example.com`, in Italian,
the panel open with a conversation of the fake Claude that holds a long answer and the names
`cal-user1` and `enri-admin`. It adds to the page, for the picture only, the style that a1 and a2
will write. Three pictures:

1. the keyboard closed;
2. the keyboard open: the page drawn at the height left above an iPhone's keyboard (about 336
   points), with a grey area in the keyboard's place;
3. the sign-in screen with its fields at 16 px (decision D1).

They go into `prompts/21-assistant-on-phone/`, as `after-1-keyboard-closed.png`,
`after-2-keyboard-open.png` and `after-3-sign-in.png`, beside the brief's two pictures, and are
committed with the brief on your word.

What a picture cannot show: Chromium never zooms into a field and has no keyboard, so the
pictures show the layout, not Safari's behaviour. Only the iPhone proves that (section 7).

**a1. Fields at 16 px on a phone**

- `frontend/style.css`: in the phone's `@media (max-width: 40rem)`, `font-size: 16px` for
  `input, select, textarea` (decision D1: every field). The desktop page
  does not change.
- `frontend/tests/unit/views/style.test.ts` (new): reads `frontend/style.css` and fails if the
  phone's rule for the fields is gone or under 16 px, so the zoom cannot come back unseen.
- `docs/FRONTEND_ARCHITECTURE.md` section 3: one sentence, why the fields are 16 px on a phone.

**a2. The panel above the keyboard**

- `frontend/src/views/assistant.view.ts`: while the panel is open, it follows
  `window.visualViewport` (the part of the window the person sees, which the keyboard does
  shorten) and sets two values on `#assistant`: how far the panel's bottom stands above the
  window's bottom, and how tall it may be. When the conversation was at its end, it stays at its
  end. Where a browser has no `visualViewport`, nothing changes. The listeners are removed when
  the panel closes and at the end of the session.
- `frontend/style.css`: `.assistant.open` on a phone takes its bottom and height from those two
  values, 85 % of the window when they are not set.
- `frontend/tests/unit/views/assistant.view.test.ts`: a fake `visualViewport` that shrinks and
  scrolls; the values set, the end of the conversation kept, the listeners gone after closing.
- `docs/FRONTEND_ARCHITECTURE.md` section 6.1: the panel above the keyboard, in two sentences.
- `docs/FRONTEND_WALK.md` section 7 (what only a person sees): the panel on a real iPhone, with
  the keyboard open.

**a3. The record and the release**

- `docs/RUNBOOK.md`: the release's record; `README.md`: the release's row. Released through the
  page's fast lane, on your word.

---

## 6. The steps

Each step stops for your review; commit only when asked. A step pays off alone: after a1
nothing is cut or scrolls sideways; after a2 the panel's head, the conversation's last message
and the field are all in view with the keyboard open.

- **a0. Pictures of the page after the changes.** Section 5, a0. It needs the local stack
  running (`local:up`, `local:api`), started by you. You look at the pictures and say whether
  a1 goes ahead as planned or what changes.

  *As done (2026-12-02):* the three pictures in `prompts/21-assistant-on-phone/`, made by a
  script in the session's scratch folder against the local stack, signed in as `alice`. The
  conversation is the one of the brief's pictures, drawn into the list with the page's own
  template, not asked of the fake Claude. The keyboard is a grey area of 336 points, the panel
  set above it as a2 will. The page was 393 points wide at its widest, as the window: nothing
  scrolls sideways. The browser had to be told to ignore the page's Content-Security-Policy to
  take the added style; the page itself is unchanged.
- **a1. Fields at 16 px on a phone.** Section 5, a1.

  *As done (2026-12-02):* `frontend/style.css` gives `input, select, textarea` 16 px in the
  phone's block. Found in the code: a field sat inside its `<label>`, at 0.85rem, so it was under
  13 px on a phone, not 15. `frontend/tests/unit/views/style.test.ts` holds the rule and refuses
  a later size on a field. `docs/FRONTEND_ARCHITECTURE.md` v43, section 3, rule 13. **Found by
  the walk** (check 271 at 390 in the three languages): the week's "E-mail…" dialog scrolled
  sideways, its two date fields at 16 px wider than half the dialog; `dialog .times, dialog
  .dates` take `minmax(0, 1fr)` columns, which the book dialog's times share. After it
  `6-7-every-screen` green in its six modes; the step's level by `npm run check` green (the whole
  English walk, 512 yes). Seen on the Product Owner's iPhone against the local stack: it works.
- **a2. The panel above the keyboard.** Section 5, a2.

  *As done (2026-12-02):* `frontend/src/views/assistant.view.ts` follows `visualViewport` while
  the panel is open; when what is seen is shorter than the page's window and not zoomed, the
  panel gets the class `above-keyboard` and the lengths `--seen-top` and `--seen-height`, which
  `frontend/style.css` reads at a phone's width: the panel stands at the top of what is seen,
  as tall as it. Placed from the top rather than from the bottom: the window's bottom under an
  iPhone's keyboard is not something the page can measure the same way in every browser. Eight
  tests in `frontend/tests/unit/views/assistant.view.test.ts`. `docs/FRONTEND_ARCHITECTURE.md`
  v44 (section 6.1), `docs/FRONTEND_WALK.md` v35 (section 7). The step's level by
  `npm run check` green (the whole English walk with the walk of "assistant", 512 yes). Seen on
  the Product Owner's iPhone against the local stack: all good.
- **a3. The record and the release.** Section 5, a3; on your word. Held back by the Product
  Owner until another set of changes to the page is ready, to be released with it.
  *Done (2026-12-03):* released with the four changes of `docs/PAGE_PHONE_PLAN.md`, by the full
  lane (that plan's section 5), as `v4.3.1`; seen on the iPhone at the deployed page. The record:
  `docs/RUNBOOK.md` section 5.16, `README.md` "Versions".

---

## 7. What only a person can see: the iPhone

The walk's browser at 390 × 844 never zooms into a field and has no keyboard: neither fault
shows there. Only the iPhone shows them.

How, after each step, before any deploy:

1. On the computer: the local stack (`DYNAMODB_PORT=8002 npm run local:up -w backend`,
   `npm run local:api -w backend`), then `npm run dev -w frontend -- --lan`
   (`docs/COMMANDS.md` section 5). It prints the address to open.
2. On the iPhone, on the same Wi-Fi, in Safari: that address; sign in as `alice@example.com`.
   Close the tab first if it was open before, so that no old zoom is left.
3. Open the assistant, tap the field, and look:
   - nothing zooms; nothing is cut; the page does not move sideways when swiped;
   - "Messaggio", the field and "Invia" are whole, side by side;
   - (after a2) with the keyboard open: the panel's head, the last message and the field are in
     view; send "Che appuntamenti ho la prossima settimana?" and the answer shows, its end in view;
   - a long name in an answer wraps.
4. The same in English ("My details", "Language"), and with the keyboard closed.
5. The sign-in and one dialog of the week: no zoom.

---

## 8. The decisions

Chosen by the Product Owner on 2026-12-02:

- **D1. Every field at 16 px on a phone.** One rule ends the zoom on every screen of section 4.
  The fields' text is a little larger on a phone; the change touches every screen, so the walk
  of every screen at the phone's width runs before the release.
- **D2. The panel above the keyboard: yes** (step a2). A few lines of script in the view, with
  their tests; only the iPhone proves how it looks.
- **D3. "Messaggio" beside the field**, as today; the field keeps about 200 px on a 390 px phone.
