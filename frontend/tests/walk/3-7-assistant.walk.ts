import { assistantTexts } from '@shared-calendar/shared';
import { appointmentsScreen } from './page/appointments';
import { assistantPanel } from './page/assistant';
import { calendarsScreen } from './page/calendars';
import { addressOf, frame } from './page/frame';
import { loginScreen } from './page/login';
import { weekScreen } from './page/week';
import { addWindow, apiAs, createType, makePerson, type Person } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, TAG, TODAY, addDays, useOneDay } from './support/days';
import { cancelAt, showWeekOf } from './support/flows';
import { press, rememberKeyboard, tabTo, typeIn, whereKeyboardIs } from './support/keyboard';
import { PHONE, barAtSide, covered, inRed, inside, keyboardInside, leftOf, scrollsUpAndDown, shareOfHeight, unseen } from './support/layout';
import { MODE } from './support/mode';
import { becomes, gone, holds, keyboardOn, outOfUse, says, shown, usable } from './support/see';
import { signIn, signOut, windowOf } from './support/session';
import { useReset } from './support/stack';
import { hold, inWords, mark, since, useBrowser, type Sent, type Window } from './support/window';
import { words } from './support/words';

// "The assistant's panel" of docs/FRONTEND_WALK.md section 3.7, checks 60 to 81, against the
// fake Claude: as the User `walk-<tag>-a` of "Studio Ada", who sends the ten messages of a day,
// then as `alice`, over her two calendars. Before them the stack is given what the fake's
// sentences read and book: a type `walk-<tag> early` in each calendar, open from 05:00 to 07:00
// on the three early days in "Studio Ada" and on the thirteenth day in "Studio Bruno".
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe("3.7 The assistant's panel", () => {
  useReset();
  useBrowser();
  useOneDay();

  const EARLY = `walk-${TAG} early`;
  const [firstEarly, secondEarly, thirdEarly] = [25, 26, 27].map((days) => addDays(TODAY, days)) as [string, string, string];
  const thirteenth = addDays(TODAY, 13);
  // What the server words in the conversation's language: a proposal, a notice, why it cannot answer.
  const said = assistantTexts(MODE.language);
  const HELLO = 'Hello, can you hear me?';
  const HELLO_BACK = 'Hello. I am the assistant of the shared calendar.';
  const bookingOf = (calendar: string, date: string): string =>
    said.inCalendar(calendar, said.changes.bookAppointment({ date, start: '05:00', end: '06:00', type: EARLY, note: null, secondTime: false, person: null }));

  let window: Window;
  let user: Person;
  beforeAll(async () => {
    const admin = await apiAs('admin');
    const typeOfAda = await createType(admin, ADA, EARLY);
    for (const date of [firstEarly, secondEarly, thirdEarly]) await addWindow(admin, ADA, { date, start: '05:00', end: '07:00', typeId: typeOfAda });
    const bruno = await apiAs('bruno');
    await addWindow(bruno, BRUNO, { date: thirteenth, start: '05:00', end: '07:00', typeId: await createType(bruno, BRUNO, EARLY) });
    user = await makePerson('a', ADA);
    window = await windowOf('alice');
    await calendarsScreen(window.page).row('Studio Ada').open.click();
    await weekScreen(window.page).loaded();
  }, 120_000);

  // The requests to the assistant since a moment, and the body of the last message sent.
  const asked = (from: number): Sent[] => since(window, from).filter((request) => request.path.startsWith('/api/assistant'));
  const askedInWords = (from: number): string[] => asked(from).map(inWords);
  const bodyOfMessage = (from: number): Record<string, unknown> => JSON.parse(asked(from).find((request) => request.path === '/api/assistant/messages')?.body ?? '{}') as Record<string, unknown>;
  const left = (count: number): string => words.assistant.remaining(count);
  // Sends a message by the pointer and waits for the count of the day to become `then`: the
  // server has taken the message. What the answer is, the check looks at.
  const send = async (text: string, then: number): Promise<void> => {
    const panel = assistantPanel(window.page);
    await panel.field.fill(text);
    await panel.send.click();
    await says(panel.remaining, left(then));
    await says(panel.progress, '');
  };
  // The same by keyboard: the field reached with Tab, the text typed, Enter.
  const type = async (text: string, then: number): Promise<void> => {
    const panel = assistantPanel(window.page);
    await typeIn(window.page, panel.field, text);
    await window.page.keyboard.press('Enter');
    await says(panel.remaining, left(then));
    await says(panel.progress, '');
  };

  check(60, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    await signOut(window);
    // The sign-in screen has no panel.
    await gone(panel.root);
    await gone(panel.heading);
    await gone(panel.field);
    const from = mark(window);
    await signIn(window, user);
    // One calendar and no invitation: inside it at once.
    await weekScreen(page).loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await says(app.calendarName, 'Studio Ada');
    const isTheBar = async (): Promise<void> => {
      await says(panel.heading, words.html.assistant.toggle);
      await says(panel.fieldLabel, words.html.assistant.message);
      await says(panel.send, words.html.assistant.send);
      await gone(panel.newConversation);
      await gone(panel.close);
      await gone(panel.talk);
    };
    await isTheBar();
    await app.link(words.frame.nav.appointments).click();
    await shown(appointmentsScreen(page).root);
    await isTheBar();
    await app.link(words.frame.nav.week).click();
    await weekScreen(page).loaded();
    await isTheBar();
    expect(askedInWords(from)).toEqual([]);
  });

  check(61, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const from = mark(window);
    await tabTo(page, panel.field);
    await shown(panel.talk);
    await says(panel.heading, words.html.assistant.toggle);
    await shown(panel.newConversation);
    await outOfUse(panel.newConversation);
    await shown(panel.close);
    await says(panel.processed, words.html.assistant.processed);
    await becomes(() => panel.messages.count(), 0);
    await says(panel.remaining, left(10));
    // About half of the window at a desktop's width, most of it at a phone's.
    const share = await shareOfHeight(panel.root);
    if (PHONE) expect(share).toBeGreaterThan(0.75);
    else expect(Math.abs(share - 0.5)).toBeLessThan(0.05);
    await becomes(() => askedInWords(from), ['GET /api/assistant/conversation 200']);
  });

  check(62, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const from = mark(window);
    await type(HELLO, 9);
    await becomes(() => panel.authors.allInnerTexts(), [words.assistant.who.person, words.assistant.who.assistant]);
    await becomes(() => panel.texts.allInnerTexts(), [HELLO, HELLO_BACK]);
    // Hers on the right, the answer on the left.
    expect(await leftOf(panel.messages.nth(1), panel.messages.nth(0))).toBe(true);
    await holds(panel.field, '');
    await keyboardOn(panel.field);
    await usable(panel.newConversation);
    expect(bodyOfMessage(from)).toEqual({ text: HELLO, language: MODE.language, calendarId: ADA });
  });

  check(63, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const from = mark(window);
    // The second request is held, so that the panel is looked at while the assistant works.
    const release = await hold(window, '**/api/assistant/continue');
    await panel.field.fill('fake: what is open on the day of the journey?');
    await panel.send.click();
    await says(panel.progress, said.reading.calendar);
    await outOfUse(panel.send);
    await panel.field.fill('typed meanwhile');
    await release();
    await says(panel.progress, '');
    // The first early day as the fake gives it: a text with "05:00" in it.
    await becomes(async () => (await panel.lastText.innerText()).includes('"05:00"'), true);
    await says(panel.lastAuthor, words.assistant.who.assistant);
    await holds(panel.field, 'typed meanwhile');
    await usable(panel.send);
    await says(panel.remaining, left(8));
    await becomes(() => askedInWords(from), ['POST /api/assistant/messages 200', 'POST /api/assistant/continue 200']);
    await panel.field.fill('');
  });

  check(64, async () => {
    const panel = assistantPanel(window.page);
    const markup = `<b>walk-${TAG}</b> <i>markup</i>`;
    await send(markup, 7);
    // Shown as typed: the letters of `<b>` and `<i>` are there to read.
    await becomes(async () => (await panel.texts.allInnerTexts()).slice(-2), [markup, 'Fake Claude: no answer is scripted for this message.']);
  });

  check(65, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    const from = mark(window);
    const isOpenWithItsText = async (): Promise<void> => {
      await shown(panel.talk);
      await becomes(() => panel.messages.count(), 6);
      await holds(panel.field, 'half a text');
    };
    await panel.field.fill('half a text');
    await app.link(words.frame.nav.appointments).click();
    await shown(appointmentsScreen(page).root);
    await isOpenWithItsText();
    await app.link(words.frame.nav.week).click();
    await weekScreen(page).loaded();
    await isOpenWithItsText();
    await panel.close.click();
    await gone(panel.talk);
    await holds(panel.field, 'half a text');
    await app.link(words.frame.nav.appointments).click();
    await shown(appointmentsScreen(page).root);
    await gone(panel.talk);
    await panel.heading.click();
    await isOpenWithItsText();
    await app.link(words.frame.nav.week).click();
    await weekScreen(page).loaded();
    expect(askedInWords(from)).toEqual([]);
    await panel.field.fill('');
  });

  check(66, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const stops = { heading: panel.heading, newConversation: panel.newConversation, close: panel.close, conversation: panel.conversation, field: panel.field, send: panel.send };
    const tabAndSay = async (): Promise<string> => {
      await page.keyboard.press('Tab');
      return whereKeyboardIs(stops);
    };
    // With the panel open: the heading, "New conversation", "Close", the conversation when it is
    // long enough to scroll, the field, "Send".
    await tabTo(page, panel.heading);
    const expected = ['newConversation', 'close', ...((await scrollsUpAndDown(panel.conversation)) ? ['conversation'] : []), 'field', 'send'];
    const order: string[] = [];
    for (let presses = 0; presses < expected.length; presses += 1) order.push(await tabAndSay());
    expect(order).toEqual(expected);
    // Into the panel from the last thing of the screen above, as far as the field; Escape
    // collapses it and gives the keyboard back to that thing.
    await tabTo(page, panel.heading);
    await page.keyboard.press('Shift+Tab');
    const isBackInTheScreen = await rememberKeyboard(page);
    expect(await keyboardInside(panel.root)).toBe(false);
    await tabTo(page, panel.field);
    await page.keyboard.press('Escape');
    await gone(panel.talk);
    await becomes(isBackInTheScreen, true);
    await page.keyboard.press('Tab');
    await keyboardOn(panel.heading);
    await page.keyboard.press('Enter');
    await shown(panel.talk);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await keyboardOn(panel.close);
    await page.keyboard.press('Enter');
    await gone(panel.talk);
    await becomes(isBackInTheScreen, true);
    // In the bar: the heading, the field, "Send"; the field taking the keyboard opens the panel.
    expect(await tabAndSay()).toBe('heading');
    expect(await tabAndSay()).toBe('field');
    await shown(panel.talk);
    expect(await tabAndSay()).toBe('send');
  });

  check(67, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    await page.reload();
    await shown(loginScreen(page).form);
    const from = mark(window);
    await signIn(window, user);
    await weekScreen(page).loaded();
    await shown(panel.heading);
    await gone(panel.talk);
    expect(askedInWords(from)).toEqual([]);
    await panel.heading.click();
    await shown(panel.talk);
    await becomes(() => panel.messages.count(), 6);
    await says(panel.remaining, left(7));
    await becomes(() => askedInWords(from), ['GET /api/assistant/conversation 200']);
  });

  check(68, async () => {
    const panel = assistantPanel(window.page);
    const week = weekScreen(window.page);
    await showWeekOf(window, secondEarly);
    await send('fake: book me the slot of the booking journey', 6);
    await shown(panel.proposal.block);
    await says(panel.proposal.asks, said.proposalQuestion(1));
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [bookingOf('Studio Ada', secondEarly)]);
    await says(panel.proposal.confirm, said.confirmLabel);
    await says(panel.proposal.decline, said.declineLabel);
    // Under the last message, which stays in sight.
    expect(await inside(panel.messages.last(), panel.conversation)).toBe(true);
    // Behind the panel nothing is booked yet.
    await shown(week.slot(secondEarly, '05:00'));
    await becomes(() => week.appointment(secondEarly, '05:00').count(), 0);
  });

  check(69, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const week = weekScreen(page);
    await panel.close.click();
    await gone(panel.talk);
    await week.slot(secondEarly, '06:00').click();
    await shown(week.book.dialog);
    // Under the dialog the bar cannot be pressed, and Tab does not reach it.
    expect(await covered(panel.root)).toBe(true);
    for (let presses = 0; presses < 12; presses += 1) {
      await page.keyboard.press('Tab');
      expect(await keyboardInside(panel.root)).toBe(false);
    }
    await page.keyboard.press('Escape');
    await gone(week.book.dialog);
    await gone(panel.talk);
    await shown(panel.heading);
    await panel.heading.click();
    await shown(panel.proposal.block);
    await usable(panel.proposal.confirm);
    await usable(panel.proposal.decline);
  });

  check(70, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const week = weekScreen(page);
    const messages = await panel.messages.count();
    const from = mark(window);
    await tabTo(page, panel.field);
    await page.keyboard.press('Shift+Tab');
    await keyboardOn(panel.proposal.decline);
    await page.keyboard.press('Shift+Tab');
    await keyboardOn(panel.proposal.confirm);
    // The confirmation is held, so that the two buttons are looked at while it works.
    const release = await hold(window, '**/api/assistant/proposals/*/confirm');
    await page.keyboard.press('Enter');
    await outOfUse(panel.proposal.confirm);
    await outOfUse(panel.proposal.decline);
    await release();
    await gone(panel.proposal.confirm);
    await gone(panel.proposal.decline);
    await becomes(() => panel.proposal.outcomes.allInnerTexts(), [words.assistant.done]);
    // A closing answer of the assistant follows.
    await becomes(() => panel.messages.count(), messages + 1);
    await says(panel.lastAuthor, words.assistant.who.assistant);
    await keyboardOn(panel.field);
    // Behind the panel, with nothing pressed, the week shows the appointment.
    await says(week.appointment(secondEarly, '05:00').who, words.appointment.you);
    await becomes(async () => asked(from).map((request) => `${request.method} ${request.path.replace(/proposals\/[^/]+/, 'proposals/<id>')} ${request.status}`), ['POST /api/assistant/proposals/<id>/confirm 200']);
    const afterTheConfirmation = since(window, from).slice(since(window, from).findIndex((request) => request.path.endsWith('/confirm')) + 1);
    expect(afterTheConfirmation.map((request) => `${request.method} ${request.path.split('?')[0]}`)).toContain(`GET /api/calendars/${ADA}/view`);
    // Confirming is no message.
    await says(panel.remaining, left(6));
  });

  check(71, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const week = weekScreen(page);
    await type('fake: book me the slot of the declining journey', 5);
    await shown(panel.proposal.decline);
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [bookingOf('Studio Ada', thirdEarly)]);
    await press(page, panel.proposal.decline);
    await gone(panel.proposal.block);
    await says(panel.lastAuthor, words.assistant.who.notice);
    await says(panel.lastText, said.nothingChanged);
    // The notice stands in the middle: not at the left as an answer, not at the right as hers.
    expect(await leftOf(panel.messages.nth(1), panel.messages.last())).toBe(true);
    expect(await leftOf(panel.messages.last(), panel.messages.nth(0))).toBe(true);
    await keyboardOn(panel.field);
    await says(panel.remaining, left(5));
    await showWeekOf(window, thirdEarly, 'keyboard');
    await shown(week.slot(thirdEarly, '05:00'));
    await becomes(() => week.appointment(thirdEarly, '05:00').count(), 0);
  });

  check(72, async () => {
    const panel = assistantPanel(window.page);
    const notices = async (): Promise<number> => (await panel.authors.allInnerTexts()).filter((author) => author === words.assistant.who.notice).length;
    await send('fake: book me the slot of the declining journey', 4);
    await shown(panel.proposal.confirm);
    const before = await notices();
    const messages = await panel.messages.count();
    // "yes" is typed, not pressed: it books nothing, and the same change is proposed again.
    await send('yes', 3);
    await shown(panel.proposal.confirm);
    await shown(panel.proposal.decline);
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [bookingOf('Studio Ada', thirdEarly)]);
    await becomes(async () => (await panel.texts.allInnerTexts()).slice(messages)[0], 'yes');
    expect(await notices()).toBe(before);
    await becomes(() => weekScreen(window.page).appointment(thirdEarly, '05:00').count(), 0);
    await panel.proposal.decline.click();
    await gone(panel.proposal.block);
  });

  check(73, async () => {
    const panel = assistantPanel(window.page);
    const from = mark(window);
    await panel.field.fill('fake: overloaded');
    await panel.send.click();
    await says(panel.failure, said.cannotAnswer.assistant_unavailable);
    // Marked by a bar at its side, and not written in red.
    expect(await barAtSide(panel.failure)).toBe(true);
    expect(await inRed(panel.failure)).toBe(false);
    await holds(panel.field, 'fake: overloaded');
    // The conversation shows the message, which the server kept.
    await says(panel.lastText, 'fake: overloaded');
    await says(panel.lastAuthor, words.assistant.who.person);
    await says(panel.remaining, left(2));
    await usable(panel.newConversation);
    await usable(panel.send);
    await becomes(() => askedInWords(from), ['POST /api/assistant/messages 503', 'GET /api/assistant/conversation 200']);
  });

  check(74, async () => {
    const panel = assistantPanel(window.page);
    const name = words.html.assistant.toggle;
    const tree = await panel.root.ariaSnapshot();
    // A region named "Assistant"; its heading a button of that name, with no arrow in it, said
    // to be expanded.
    expect(tree).toContain(`region "${name}"`);
    expect(tree).toContain(`button "${name}" [expanded]`);
    // A status that is not on show and holds the last notice; an alert that holds the failure.
    await says(panel.news, said.nothingChanged);
    expect(await panel.news.getAttribute('role')).toBe('status');
    expect(await unseen(panel.news)).toBe(true);
    expect(await panel.failure.getAttribute('role')).toBe('alert');
    await says(panel.failure, said.cannotAnswer.assistant_unavailable);
  });

  check(75, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    await press(page, panel.newConversation);
    await becomes(() => panel.messages.count(), 0);
    await says(panel.failure, '');
    await shown(panel.talk);
    await keyboardOn(panel.field);
    await says(panel.remaining, left(2));
    await outOfUse(panel.newConversation);
    const from = mark(window);
    await typeIn(page, panel.field, 'fake: a spending limit of our own');
    await page.keyboard.press('Enter');
    await says(panel.failure, said.cannotAnswer.assistant_budget_reached);
    await holds(panel.field, 'fake: a spending limit of our own');
    await says(panel.lastText, 'fake: a spending limit of our own');
    await says(panel.remaining, left(1));
    await becomes(() => askedInWords(from), ['POST /api/assistant/messages 503', 'GET /api/assistant/conversation 200']);
    await press(page, panel.newConversation);
    await becomes(() => panel.messages.count(), 0);
  });

  check(76, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    await panel.field.fill(HELLO);
    await panel.send.click();
    await says(panel.lastText, HELLO_BACK);
    await says(panel.remaining, left(0));
    await says(panel.failure, said.cannotAnswer.assistant_limit_reached);
    await outOfUse(panel.send);
    await usable(panel.newConversation);
    // Enter in the field sends nothing.
    const from = mark(window);
    await panel.field.fill('one more');
    await panel.field.press('Enter');
    await holds(panel.field, 'one more');
    await becomes(() => panel.messages.count(), 2);
    expect(since(window, from)).toEqual([]);
  });

  check(77, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    await signOut(window);
    await signIn(window, 'alice');
    // The address was kept: inside "Studio Ada", with the bar at its bottom and nothing of the
    // first person in the page.
    await says(app.calendarName, 'Studio Ada');
    await shown(panel.heading);
    await gone(panel.talk);
    await becomes(() => panel.messages.count(), 0);
    await holds(panel.field, '');
    await app.toCalendars.click();
    await shown(calendarsScreen(page).root);
    await shown(panel.heading);
    await gone(panel.talk);
    await panel.heading.click();
    await shown(panel.talk);
    await says(panel.remaining, left(10));
    await becomes(() => panel.messages.count(), 0);
    await gone(panel.proposal.block);
    await holds(panel.field, '');
  });

  check(78, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    const from = mark(window);
    await type(HELLO, 9);
    await becomes(() => panel.texts.allInnerTexts(), [HELLO, HELLO_BACK]);
    // Outside a calendar the message names none.
    expect(bodyOfMessage(from)).toEqual({ text: HELLO, language: MODE.language });
    await press(page, app.link(words.frame.nav.me));
    await becomes(() => addressOf(page), '#/me');
    await shown(panel.heading);
    await press(page, app.link(words.frame.nav.password));
    await becomes(() => addressOf(page), '#/password');
    await shown(panel.heading);
  });

  check(79, async () => {
    const panel = assistantPanel(window.page);
    const from = mark(window);
    const release = await hold(window, '**/api/assistant/continue');
    // The panel stayed open from one screen to the next.
    await shown(panel.talk);
    await panel.field.fill('fake: which calendars do I have?');
    await panel.send.click();
    await says(panel.progress, said.reading.calendars);
    await release();
    await says(panel.progress, '');
    await says(panel.remaining, left(8));
    const answer = await panel.lastText.innerText();
    expect(answer).toContain('Studio Ada');
    expect(answer).toContain('Studio Bruno');
    await becomes(() => askedInWords(from).slice(-2), ['POST /api/assistant/messages 200', 'POST /api/assistant/continue 200']);
  });

  check(80, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    const calendars = calendarsScreen(page);
    const week = weekScreen(page);
    await press(page, app.link(words.frame.nav.calendars));
    await shown(calendars.root);
    await type('fake: book me a slot of the second calendar', 7);
    await says(panel.proposal.asks, said.proposalQuestion(1));
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [bookingOf('Studio Bruno', thirteenth)]);
    const messages = await panel.messages.count();
    const from = mark(window);
    await press(page, panel.proposal.confirm);
    await becomes(() => panel.proposal.outcomes.allInnerTexts(), [words.assistant.done]);
    await becomes(() => panel.messages.count(), messages + 1);
    await says(panel.lastAuthor, words.assistant.who.assistant);
    // "Calendars" behind the panel is read again.
    await becomes(() => since(window, from).filter((request) => request.path === '/api/me').map(inWords), ['GET /api/me 200']);
    await press(page, calendars.row('Studio Bruno').open);
    await week.loaded();
    await showWeekOf(window, thirteenth, 'keyboard');
    await says(week.appointment(thirteenth, '05:00').who, words.appointment.you);
    // In "Studio Ada" the same week shows nothing at that hour: no window is open there.
    await press(page, app.link(words.frame.nav.week));
    await press(page, app.toCalendars);
    await press(page, calendars.row('Studio Ada').open);
    await week.loaded();
    await showWeekOf(window, thirteenth, 'keyboard');
    await becomes(async () => [await week.slot(thirteenth, '05:00').count(), await week.appointment(thirteenth, '05:00').count()], [0, 0]);
  });

  check(81, async () => {
    const { page } = window;
    const panel = assistantPanel(page);
    const app = frame(page);
    await app.toCalendars.click();
    await calendarsScreen(page).row('Studio Bruno').open.click();
    await weekScreen(page).loaded();
    // The panel of this place starts collapsed, with nothing typed.
    await gone(panel.talk);
    await holds(panel.field, '');
    let from = mark(window);
    await panel.heading.click();
    await shown(panel.talk);
    // The same conversation, with its settled proposal.
    await becomes(() => panel.proposal.outcomes.allInnerTexts(), [words.assistant.done]);
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [bookingOf('Studio Bruno', thirteenth)]);
    await becomes(() => askedInWords(from), ['GET /api/assistant/conversation 200']);
    from = mark(window);
    await send(HELLO, 6);
    expect(bodyOfMessage(from)).toEqual({ text: HELLO, language: MODE.language, calendarId: BRUNO });
    await panel.newConversation.click();
    await becomes(() => panel.messages.count(), 0);
    await panel.close.click();
    await gone(panel.talk);
    await cancelAt(window, thirteenth, '05:00');
  });

  // The browser's own lines for the two messages the assistant could not answer.
  consoleIsClean(() => [window], [{ line: /status of 503/, times: 2 }]);
});
