import { NO_ACTIVITY } from '../../src/logic/assistant.model';
import { assistantTexts } from '@shared-calendar/shared';
import { assistantPanel } from './page/assistant';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { DATES, TODAY, addDays, useOneDay } from './support/days';
import { press, tabTo, typeIn } from './support/keyboard';
import { inside, pageScrollsSideways, withinWidth } from './support/layout';
import { calendarSubject, mailsTo, mailWords, sheetOf } from './support/mail';
import { MODE } from './support/mode';
import { becomes, gone, holds, says, saysLike, shown } from './support/see';
import { windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { hold, inWords, mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The mail, from the week and through the assistant" of docs/FRONTEND_WALK.md section 4.8,
// checks 193 to 198, as `admin`, against the fake Claude and the fake mail.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.8 The mail, from the week and through the assistant', () => {
  useReset();
  useBrowser();
  useOneDay();

  const ASK = 'fake: e-mail me my appointments of the mail journey';
  const MASKED = 'a•••@example.com';
  // What the server words in the conversation's language.
  const said = assistantTexts(MODE.language);
  // The dates the fake Claude asks for: from 7 days ahead to 13 days ahead.
  const [from, to] = [addDays(TODAY, 7), addDays(TODAY, 13)] as [string, string];
  const proposed = said.inCalendar('Studio Ada', said.changes.sendCalendarMail({ from, to, kind: 'calendar', address: MASKED }));

  let admin: Window;
  // The two dates of the dialog, and how many appointments next week shows: the seed's five of
  // `alice` are there whatever the day of the walk.
  let week: { from: string; to: string; appointments: number };
  beforeAll(async () => {
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });

  const mails = () => mailsTo(mailOf('admin'));
  // The sentence typed in the panel's field and sent with Enter, the proposal awaited.
  const ask = async (): Promise<void> => {
    const panel = assistantPanel(admin.page);
    await typeIn(admin.page, panel.field, ASK);
    await admin.page.keyboard.press('Enter');
    await shown(panel.proposal.confirm);
  };

  check(193, async () => {
    const { page } = admin;
    const screen = weekScreen(page);
    const { mail } = screen;
    await press(page, screen.next);
    await screen.shows(DATES.nextMonday);
    await press(page, screen.mailOpen);
    await shown(mail.dialog);
    await says(mail.what, words.mail.what.admin);
    await holds(mail.from, DATES.nextMonday);
    await holds(mail.to, DATES.nextSunday);
    week = { from: await mail.from.inputValue(), to: await mail.to.inputValue(), appointments: await screen.appointments.count() };
    await press(page, mail.send);
    await says(mail.sent, words.mail.sentTo(MASKED));
    await press(page, mail.close);
    await gone(mail.dialog);
  });

  check(194, async () => {
    await becomes(async () => (await mails()).length, 1);
    const [mail] = await mails();
    expect(mail!.subject).toBe(calendarSubject('Studio Ada', week.from, week.to));
    expect(mail!.to).toEqual([mailOf('admin')]);
    const fileName = mailWords.files.calendar(week.from, week.to);
    expect(mail!.attachments.map((file) => file.fileName)).toEqual([fileName]);
    const [headings, ...rows] = (await sheetOf(mail!, fileName)).rows;
    const { date, start, end, type, email, givenName, familyName, status, cancelReason, note, bookedAt } = mailWords.headings;
    // The three columns of a person stand after the type.
    expect(headings).toEqual([date, start, end, type, email, givenName, familyName, status, cancelReason, note, bookedAt]);
    // Every person's appointments of the week in this calendar, each with its address and names:
    // among them the seed's of `alice`, by their notes.
    expect(rows).toHaveLength(week.appointments);
    const notes = rows.map((row) => row[headings!.indexOf(note)]);
    for (const seeded of ['Bring the forms', 'Second lesson', 'First lesson']) expect(notes).toContain(seeded);
    for (const row of rows) {
      expect(row[4]).toMatch(/^[a-z]+@example\.com$/);
      expect(row[5]).not.toBe('');
      expect(row[6]).not.toBe('');
      expect(row[3]).not.toBe('Sala');
    }
  });

  check(195, async () => {
    const { page } = admin;
    const panel = assistantPanel(page);
    await tabTo(page, panel.field);
    await shown(panel.talk);
    // The panel has read the conversation: none yet, and the ten messages of the day.
    await says(panel.remaining, words.assistant.remaining(10));
    // The call is held, so that the line of progress is looked at while it is under way.
    const release = await hold(admin, '**/api/assistant/messages');
    await typeIn(page, panel.field, ASK);
    await page.keyboard.press('Enter');
    await says(panel.progress, NO_ACTIVITY);
    await release();
    await shown(panel.proposal.confirm);
    await says(panel.proposal.asks, said.proposalQuestion(1));
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [proposed]);
    // The dates with the weekday in full.
    for (const day of [from, to]) expect(proposed).toContain(words.dates.fullDate(day).split(' ')[0]);
    await shown(panel.proposal.decline);
    // The whole address is nowhere in the panel, and no mail has gone.
    expect(await panel.root.innerText()).not.toContain(mailOf('admin'));
    expect(await mails()).toHaveLength(1);
  });

  check(196, async () => {
    const { page } = admin;
    const panel = assistantPanel(page);
    const before = mark(admin);
    await press(page, panel.proposal.confirm);
    await becomes(() => panel.proposal.outcomes.allInnerTexts(), [words.assistant.done]);
    const confirms = since(admin, before).filter((request) => request.path.endsWith('/confirm')).map(inWords);
    expect(confirms).toHaveLength(1);
    expect(confirms[0]).toMatch(/^POST \/api\/assistant\/proposals\/[^/]+\/confirm 200$/);
    // The fake Claude's closing words, in its own English: the mail is on its way, to no address.
    await saysLike(panel.lastText, /on its way/);
    expect(await panel.lastText.innerText()).not.toContain('@');
    await becomes(async () => (await mails()).length, 2);
    const mail = (await mails()).find((one) => one.attachments.some((file) => file.fileName === mailWords.files.calendar(from, to)));
    expect(mail?.subject).toBe(calendarSubject('Studio Ada', from, to));
    expect(mail?.to).toEqual([mailOf('admin')]);
  });

  check(197, async () => {
    const { page } = admin;
    const panel = assistantPanel(page);
    await ask();
    await press(page, panel.proposal.decline);
    await says(panel.lastText, said.nothingChanged);
    await gone(panel.proposal.confirm);
    expect(await mails()).toHaveLength(2);
  });

  check(198, async () => {
    const { page } = admin;
    const panel = assistantPanel(page);
    // A proposal on show again: its line stays inside the panel, the calendar's name and the
    // masked address with it.
    await ask();
    const line = panel.proposal.summaries.first();
    await says(line, proposed);
    expect(proposed).toContain('Studio Ada');
    expect(proposed).toContain(MASKED);
    expect(await inside(line, panel.root)).toBe(true);
    expect(await withinWidth(line)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
    await panel.proposal.decline.click();
    await says(panel.lastText, said.nothingChanged);
    expect(await mails()).toHaveLength(2);
  });

  consoleIsClean(() => [admin], []);
});
