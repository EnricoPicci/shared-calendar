import { addDays, localDateOf, localTimeOf, MAIL_LIMITS, toInstant } from '@shared-calendar/shared';
import readXlsxFile from 'read-excel-file/node';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  BRUNO,
  BRUNO_PASSWORD,
  CARLA,
  DARIO,
  DARIO_PASSWORD,
  FIRST_CALENDAR,
  SECOND_CALENDAR,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  addressOf,
  api,
  calendarPath,
  clearLanguageOf,
  createPerson,
  deleteCalendarItem,
  deleteMailItem,
  detailsOf,
  forgetDailyUse,
  forgetKeyAlerts,
  forgetMailsTo,
  forgetStoredKey,
  getMailItem,
  keyAlertMarks,
  mailsTo,
  putCalendarItem,
  putLink,
  putMailItem,
  queryCalendarPartition,
  removePersonIfPresent,
  runDailyStarter,
  runKeyAlert,
  runMailer,
  setLanguageOf,
  signIn,
  subOf,
  waitForMails,
  type FakeMail,
} from './setup';

// The e-mail journeys (docs/EMAIL_ARCHITECTURE.md sections 6 and 9.1), end to end through sam
// local: the mailer started through `npm run local:lambda`, by hand or by POST /calendars/{calendarId}/mail, and
// each mail read back from the fake mail of the Docker stack (docs/EMAIL_ARCHITECTURE.md section
// 14.2).
//
// The calendar table is never emptied here, and nothing another file left in it is relied on. The
// file opens, as the Administrator, one extra window of its own on a day of its own (45 days after
// today, inside the booking horizon, far from the 12 to 28 days of the assistant's journeys), late
// in the evening, under a type of its own, and books three appointments in it through the API; each
// carries a note with a mark of this run. A file's rows are compared with those three, found by the
// mark, never counted on the whole table: an earlier run of the same day left its own, cancelled.
// At the end the appointments still booked are cancelled and the window and the type deleted;
// before it starts, what an interrupted run left is removed the same way. The calendar settings
// are saved first, a horizon that reaches the journey's day, no notice and no limit, since another
// file may leave a shorter horizon or a limit; the settings found are written back at the end.
//
// The daily mail is run through `npm run local:lambda`: the mailer, with an event that names one
// calendar and carries a fixed "now", which the local mailer honours (MAIL_ALLOW_NOW). One run is
// one calendar's daily mail and answers for that calendar alone, so a test runs the mailer once
// for each calendar it speaks of. A block that runs it first saves the daily settings of both
// seeded calendars, each at an hour of the block's choice, and writes back what it found at its
// end. The runs are on dates far ahead: the eight dates before the journey's day in the daily
// mail's block, the journey's day and the three after it in the two calendars' block, each test on
// dates of its own, so that a calendar's day mark never meets one of another test or of a run by
// hand today. The marks of those dates are removed straight in DynamoDB Local before and after.
// One test starts the starter of the daily mail instead (DailyStarterFunction), as the hourly
// timer does: it starts the mailer in the background for every active calendar of the local table,
// so its counts are compared with the calendars the table holds at that moment, and the mails are
// waited for after its answer.
//
// The counts of the mails on demand outlive a run, five a day for each person. The route's block
// asks as a throw-away User made for it, whose identifier is new at every run, and as two seeded
// people, the Administrator and the super-user, whose count of the day it deletes first, straight
// in DynamoDB Local: so a run repeated the same day still has its five. Only the mails of the
// addresses a block uses are read and forgotten, never the others the fake holds.
//
// Secrets: tokens and passwords stay in variables; no assertion prints one.

// The throw-away User of the file: its short name, its address and its details.
const BOB = 'mail-bob';
const BOB_ADDRESS = addressOf(BOB);
const BOB_DETAILS = detailsOf(BOB);
const TYPE = 'mail journey';
const DAYS_AHEAD = 45;
// The calendar settings the journey books under: the horizon reaches DAYS_AHEAD, no notice, no limit.
const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
// The mark of this run in each appointment's note.
const MARK = `mail journey ${Date.now()}`;
// What env.local.json gives the mailer (scripts/local-seed.sh, scripts/local-api.sh): the sender at
// the template's default domain, and the Reply-To that is the local stack's AlertEmail.
const FROM = '"Shared calendar" <noreply@example.com>';
const REPLY_TO = ['local@example.invalid'];

// An appointment as its own User is answered it: such an answer names nobody.
type Booked = { appointmentId: string; start: string; end: string; status: string; note: string | null; typeName: string };
// The three columns of the Administrator's file that say whose an appointment is.
type Whose = { 'E-mail': string | null; 'First name': string | null; 'Last name': string | null };
const OF_ALICE: Whose = { 'E-mail': ALICE, 'First name': 'Alice', 'Last name': 'Liddell' };
// The same three columns for an appointment whose person is no accepted User of the calendar: all empty.
const NOBODY: Whose = { 'E-mail': null, 'First name': null, 'Last name': null };

let adminToken: string;
let aliceToken: string;
let zone: string;
let day: string;
// The calendar settings found before the journey, written back at its end.
let leftover: Record<string, unknown> | undefined;
// The journey's type.
let typeId: string;
// The journey's three appointments: alice's booked one, the throw-away User's, alice's cancelled one.
let booked: Booked[];
// The identifier of the throw-away User who booked the second one: the account as it was then.
// The route's journeys make that User again, under another identifier.
let bookerOfSecond: string;

// The three columns of the second appointment in a file made at this moment: the accepted User of
// the calendar who has the identifier it was booked under, as the Administrator's list of the
// calendar's Users names them, or nobody once that account is gone.
async function whoseSecond(): Promise<Whose> {
  const list = await api('GET', calendarPath('/users'), adminToken);
  expect(list.status).toBe(200);
  const users = list.body?.users as { userId: string; email: string; status: string; givenName?: string; familyName?: string }[];
  const user = users.find((u) => u.userId === bookerOfSecond && u.status === 'accepted');
  return user ? { 'E-mail': user.email, 'First name': user.givenName ?? null, 'Last name': user.familyName ?? null } : NOBODY;
}

// Removes what the journey made in a calendar, when it is there: the appointments of its type
// still booked are cancelled, then its extra windows and its type deleted. It looks from today to
// the end of the booking horizon, so that what a run interrupted on an earlier date left goes too.
// The first calendar, as its Administrator, and the file's type, unless another calendar is given
// with its Administrator's token and the name of the type made in it.
async function removeFromCalendar(calendar: { id: string } = FIRST_CALENDAR, token = adminToken, typeName = TYPE): Promise<void> {
  const from = localDateOf(new Date().toISOString(), zone);
  const to = addDays(from, 56);
  const list = await api('GET', calendarPath(`/appointments?from=${from}&to=${to}`, calendar), token);
  expect(list.status).toBe(200);
  for (const a of (list.body?.appointments as Booked[]).filter((a) => a.typeName === typeName)) {
    expect((await api('POST', calendarPath(`/appointments/${a.appointmentId}/cancel`, calendar), token, {})).status).toBe(200);
  }
  // The view gives at most 31 days at a time: the horizon is read in two parts.
  const windows: { typeName: string; source?: string; sourceId?: string }[] = [];
  for (const [start, end] of [[from, addDays(from, 28)], [addDays(from, 29), to]] as const) {
    const view = await api('GET', calendarPath(`/view?from=${start}&to=${end}`, calendar), token);
    expect(view.status).toBe(200);
    windows.push(...(view.body?.days as { windows: typeof windows }[]).flatMap((d) => d.windows));
  }
  for (const w of windows.filter((w) => w.typeName === typeName && w.source === 'one_off')) {
    expect((await api('DELETE', calendarPath(`/windows/${w.sourceId}`, calendar), token)).status).toBe(204);
  }
  const types = (await api('GET', calendarPath('/types', calendar), token)).body?.types as { typeId: string; name: string }[];
  for (const t of types.filter((t) => t.name === typeName)) {
    expect((await api('DELETE', calendarPath(`/types/${t.typeId}`, calendar), token)).status).toBe(204);
  }
}

// Makes a throw-away User of the calendar again (an earlier, interrupted run may have left it),
// straight in the local stack, and signs in.
async function newUser(name: string): Promise<string> {
  await removePersonIfPresent(name);
  const made = await createPerson(name);
  return signIn(made.email, made.password);
}

// Books, as the person, the free slot of the journey's type at a place of the day (0 is the first).
async function bookSlot(token: string, place: number): Promise<Booked> {
  const days = (await api('GET', calendarPath(`/view?from=${day}&to=${day}`), token)).body?.days as { slots: { start: string; typeId: string }[] }[];
  const slot = days[0]!.slots.filter((s) => s.typeId === typeId)[place]!;
  const res = await api('POST', calendarPath('/appointments'), token, { start: slot.start, note: MARK });
  expect(res.status).toBe(201);
  return res.body as unknown as Booked;
}

// One file of a mail, by its place among the mail's files, read back as rows of text: the headings first.
async function sheetOf(mail: FakeMail, file: number): Promise<(string | null)[][]> {
  const sheets = await readXlsxFile(Buffer.from(mail.attachments[file]!.content, 'base64'));
  return sheets[0]!.data as (string | null)[][];
}

// A mail's one file, read back as rows of text: the headings first.
async function rowsOf(mail: FakeMail): Promise<(string | null)[][]> {
  expect(mail.attachments).toHaveLength(1);
  return sheetOf(mail, 0);
}

// The instant of a local date and whole hour, in the calendar's zone, as the timer's "now".
const at = (date: string, hour: number, minutes = 0) =>
  new Date(Date.parse(toInstant(date, `${String(hour).padStart(2, '0')}:00`, zone)) + minutes * 60_000).toISOString();

// One run of the mailer for one calendar's daily mail, as if it were that local date and hour.
const runDaily = (calendar: { id: string }, date: string, hour: number) => runMailer({ kind: 'daily', calendarId: calendar.id, now: at(date, hour) });

// What the run of a calendar's daily mail answers when it sent the mail: the calendar, the local
// date and hour of the run, one mail, and the rows of its two files.
const sentDaily = (calendar: { id: string }, date: string, hour: number) => ({
  calendarId: calendar.id,
  date,
  hour,
  outcome: 'sent',
  mailCount: 1,
  appointmentCount: expect.any(Number) as number,
  backupCount: expect.any(Number) as number,
});

// What the run of a calendar's daily mail answers when it sent none: the calendar, the local date
// and hour of the run, and the outcome.
const passedOver = (calendar: { id: string }, date: string, hour: number, outcome: string) => ({ calendarId: calendar.id, date, hour, outcome });

// The partition of a calendar's daily marks, and the key of its daily settings, in the table `mail`.
const marksOf = (calendar: { id: string }) => `CAL#${calendar.id}#DAILY`;
const settingsOf = (calendar: { id: string }) => `CAL#${calendar.id}#SETTINGS`;

// The rows of a file that are this run's appointments, as objects by heading.
function journeyRows(rows: (string | null)[][]): Record<string, string | null>[] {
  const [headings, ...rest] = rows;
  return rest.map((row) => Object.fromEntries(headings!.map((h, i) => [h as string, row[i] ?? null]))).filter((r) => r.Note === MARK);
}

// One appointment as a row of the file expects it: of a User's own file, which has no column
// about the person, or, with `whose`, of the Administrator's.
function rowOf(a: Booked, whose: Partial<Whose> = {}): Record<string, string | null> {
  return {
    Date: day,
    Start: localTimeOf(a.start, zone),
    End: localTimeOf(a.end, zone),
    Type: TYPE,
    Status: a.status,
    'Cancelled because': a.status === 'cancelled' ? 'cancelled' : null,
    Note: MARK,
    'Booked at': expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/) as unknown as string,
    ...whose,
  };
}

beforeAll(async () => {
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  aliceToken = await signIn(ALICE, ALICE_PASSWORD);
  const found = (await api('GET', calendarPath('/settings'), adminToken)).body!;
  zone = found.timeZone as string;
  const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = found;
  leftover = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
  expect((await api('PUT', calendarPath('/settings'), adminToken, SETTINGS)).status).toBe(200);
  day = addDays(localDateOf(new Date().toISOString(), zone), DAYS_AHEAD);
  await removeFromCalendar();

  const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE });
  expect(type.status).toBe(201);
  typeId = type.body?.typeId as string;
  const window = await api('POST', calendarPath('/windows'), adminToken, { date: day, start: '20:00', end: '23:00', typeId });
  expect(window.status).toBe(201);

  const bobToken = await newUser(BOB);
  bookerOfSecond = subOf(bobToken);
  const aliceBooked = await bookSlot(aliceToken, 0);
  const bobBooked = await bookSlot(bobToken, 0);
  const aliceCancelled = await bookSlot(aliceToken, 0);
  const cancel = await api('POST', calendarPath(`/appointments/${aliceCancelled.appointmentId}/cancel`), aliceToken, {});
  expect(cancel.status).toBe(200);
  booked = [aliceBooked, bobBooked, cancel.body as unknown as Booked];
});

afterAll(async () => {
  await removeFromCalendar();
  await removePersonIfPresent(BOB);
  if (leftover) expect((await api('PUT', calendarPath('/settings'), adminToken, leftover)).status).toBe(200);
});

// Explained in simple words in docs/journeys/backend/mail-mailer.md.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('the mailer run by hand (6.1, 6.3)', () => {
  const event = (kind: 'calendar' | 'mine', sub: string) => ({
    kind,
    calendarId: FIRST_CALENDAR.id,
    sub,
    role: kind === 'calendar' ? 'admin' : 'user',
    from: day,
    to: day,
    requestId: `journey-${Date.now()}`,
  });

  beforeEach(async () => {
    await forgetMailsTo(ADMIN);
    await forgetMailsTo(ALICE);
  });

  it("calendar: one mail to the Administrator's own address, From and Reply-To of the stack, the file with every appointment of the day and the names", async () => {
    const result = await runMailer(event('calendar', subOf(adminToken)));
    expect(result).toMatchObject({ outcome: 'sent' });

    const mails = await waitForMails(ADMIN, 1);
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    expect(mail.to).toEqual([ADMIN]);
    expect(mail.from).toBe(FROM);
    expect(mail.replyTo).toEqual(REPLY_TO);
    // The Administrator's subject names the calendar: a person may administer several.
    expect(mail.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}", `));
    expect(mail.attachments[0]!.fileName).toBe(`calendar-${day}-to-${day}.xlsx`);

    const rows = await rowsOf(mail);
    // A person is told by e-mail address, first and last name.
    expect(rows[0]).toEqual(['Date', 'Start', 'End', 'Type', 'E-mail', 'First name', 'Last name', 'Status', 'Cancelled because', 'Note', 'Booked at']);
    expect(journeyRows(rows)).toEqual([
      rowOf(booked[0]!, OF_ALICE),
      rowOf(booked[1]!, { 'E-mail': BOB_ADDRESS, 'First name': BOB_DETAILS.givenName, 'Last name': BOB_DETAILS.familyName }),
      rowOf(booked[2]!, OF_ALICE),
    ].sort((a, b) => (a.Start! < b.Start! ? -1 : 1)));
    expect(await waitForMails(ALICE, 0)).toEqual([]);
  });

  it("mine: one mail to the User's own address, their appointments listed and in the file, nobody else's and no name", async () => {
    const result = await runMailer(event('mine', subOf(aliceToken)));
    expect(result).toMatchObject({ outcome: 'sent' });

    const [mail, ...more] = await waitForMails(ALICE, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ALICE]);
    // A User's subject names no calendar.
    expect(mail!.subject).toMatch(/^Your appointments, /);
    expect(mail!.subject).not.toContain(FIRST_CALENDAR.name);
    expect(mail!.attachments[0]!.fileName).toBe(`my-appointments-${day}-to-${day}.xlsx`);
    // The list names no person; that it holds nobody else's is seen in the file below.
    for (const a of [booked[0]!, booked[2]!]) {
      expect(mail!.text).toContain(`${localTimeOf(a.start, zone)}–${localTimeOf(a.end, zone)}, ${TYPE}, ${a.status}`);
    }

    const rows = await rowsOf(mail!);
    // No column says whose a row is, and no cell holds an address or a name.
    expect(rows[0]).toEqual(['Date', 'Start', 'End', 'Type', 'Status', 'Cancelled because', 'Note', 'Booked at']);
    const cells = JSON.stringify(rows);
    for (const word of ['alice', 'Liddell', BOB, BOB_DETAILS.familyName]) expect(cells).not.toContain(word);
    expect(journeyRows(rows)).toEqual([rowOf(booked[0]!), rowOf(booked[2]!)].sort((a, b) => (a.Start! < b.Start! ? -1 : 1)));
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
  });

  // The recipient's language (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).
  it("mine in Italian: a User whose language is Italian gets the mail, its list, its file and the file's name in Italian", async () => {
    await forgetMailsTo(BOB_ADDRESS);
    await setLanguageOf(bookerOfSecond, 'it');
    const result = await runMailer(event('mine', bookerOfSecond));
    expect(result).toMatchObject({ outcome: 'sent' });

    const [mail, ...more] = await waitForMails(BOB_ADDRESS, 1);
    expect(more).toEqual([]);
    expect(mail!.subject).toMatch(/^I suoi appuntamenti, dal /);
    expect(mail!.text).toContain(`${localTimeOf(booked[1]!.start, zone)}–${localTimeOf(booked[1]!.end, zone)}, ${TYPE}, prenotato`);
    expect(mail!.text).toContain("Questa è un'e-mail automatica.");
    expect(mail!.attachments[0]!.fileName).toBe(`miei-appuntamenti-dal-${day}-al-${day}.xlsx`);
    const rows = await rowsOf(mail!);
    expect(rows[0]).toEqual(['Data', 'Inizio', 'Fine', 'Tipo', 'Stato', "Motivo dell'annullamento", 'Nota', 'Prenotato il']);
    expect(rows.slice(1).filter((row) => row[6] === MARK).map((row) => [row[0], row[1], row[4]])).toEqual([[day, localTimeOf(booked[1]!.start, zone), 'prenotato']]);
    await forgetMailsTo(BOB_ADDRESS);
  });

  it('an event carrying an address or a name of the account, or a kind not of the role, sends nothing', async () => {
    const mine = event('mine', subOf(aliceToken));
    expect(await runMailer({ ...mine, email: ADMIN })).toEqual({ outcome: 'invalid_event' });
    expect(await runMailer({ ...mine, username: 'alice' })).toEqual({ outcome: 'invalid_event' });
    expect(await runMailer({ ...mine, kind: 'calendar' })).toEqual({ outcome: 'invalid_event' });
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await waitForMails(ALICE, 0)).toEqual([]);
  });

  it('an identifier no account has is user_not_found, and sends nothing', async () => {
    expect(await runMailer(event('mine', '00000000-0000-4000-8000-000000000000'))).toEqual({ outcome: 'user_not_found' });
    expect(await waitForMails(ALICE, 0)).toEqual([]);
  });

  it('a calendar that does not exist, or is being deleted, is no_calendar, and sends nothing', async () => {
    // Two identifiers of the test's own: no calendar has the first; the second is written straight
    // in the table in the state `deleting`, which a journey reaches through no route.
    const NO_CALENDAR = '00000000000000000000000008';
    const CLOSING = { id: '00000000000000000000000009', name: 'Studio Chiuso' };
    const administrator = subOf(adminToken);
    const removeClosing = () => deleteCalendarItem('CALENDARS', CLOSING.id);
    await removeClosing();
    expect(await runMailer({ ...event('calendar', administrator), calendarId: NO_CALENDAR })).toEqual({ outcome: 'no_calendar' });
    await putCalendarItem({
      PK: 'CALENDARS',
      SK: CLOSING.id,
      name: CLOSING.name,
      nameKey: CLOSING.name.toLowerCase(),
      state: 'deleting',
      administratorId: administrator,
      createdAt: new Date().toISOString(),
      createdBy: { id: administrator, role: 'superuser' },
    });
    try {
      expect(await runMailer({ ...event('calendar', administrator), calendarId: CLOSING.id })).toEqual({ outcome: 'no_calendar' });
      expect(await runMailer({ ...event('mine', subOf(aliceToken)), calendarId: CLOSING.id })).toEqual({ outcome: 'no_calendar' });
    } finally {
      await removeClosing();
    }
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await waitForMails(ALICE, 0)).toEqual([]);
  });
});

// Explained in simple words in docs/journeys/backend/mail-route.md.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('POST /calendars/{calendarId}/mail (6.5, 9.1)', () => {
  let bobToken: string;
  let superuserToken: string;
  const ask = (token: string, body: unknown = { from: day, to: day }) => api('POST', calendarPath('/mail'), token, body);
  // Deletes the count of today's mails on demand of a seeded person, straight in DynamoDB Local:
  // their identifier is the same at every run, so the five of the day would run out.
  const forgetCountOf = (sub: string) => deleteMailItem(`QUOTA#${sub}`, localDateOf(new Date().toISOString(), zone));

  beforeAll(async () => {
    // A new mail-bob, so a new identifier with all of today's five; the journey's appointment of
    // the old one stays in the calendar under the old identifier, and is not the new one's.
    bobToken = await newUser(BOB);
    superuserToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    await forgetCountOf(subOf(adminToken));
    await forgetCountOf(subOf(superuserToken));
    for (const address of [BOB_ADDRESS, ADMIN, SUPERUSER, DARIO]) await forgetMailsTo(address);
  });

  afterAll(async () => {
    await forgetCountOf(subOf(adminToken));
    await forgetCountOf(subOf(superuserToken));
    for (const address of [BOB_ADDRESS, ADMIN, SUPERUSER, DARIO]) await forgetMailsTo(address);
  });

  it('the Administrator: 202 queued, then the whole calendar of the dates in a mail to their own address', async () => {
    const res = await ask(adminToken);
    expect(res).toEqual({ status: 202, body: { status: 'queued' } });

    const [mail, ...more] = await waitForMails(ADMIN, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ADMIN]);
    expect(mail!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}", `));
    expect(journeyRows(await rowsOf(mail!))).toHaveLength(3);
  });

  it('the super-user: 202 queued, then the whole calendar too, in a mail to their own address', async () => {
    expect(await ask(superuserToken)).toEqual({ status: 202, body: { status: 'queued' } });

    const [mail, ...more] = await waitForMails(SUPERUSER, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([SUPERUSER]);
    expect(mail!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}", `));
    expect(journeyRows(await rowsOf(mail!))).toHaveLength(3);
  });

  it('a User: 202 queued, then their own appointments only, here none: the new account booked nothing', async () => {
    expect(await ask(bobToken)).toEqual({ status: 202, body: { status: 'queued' } });

    const [mail] = await waitForMails(BOB_ADDRESS, 1);
    expect(mail!.to).toEqual([BOB_ADDRESS]);
    expect(mail!.subject).toMatch(/^Your appointments, /);
    expect(mail!.subject).not.toContain(FIRST_CALENDAR.name);
    expect(mail!.text).toContain('You have no appointments in this period.');
    expect(await rowsOf(mail!)).toHaveLength(1);
  });

  it('a range of 367 days is 400, and counts nothing', async () => {
    const res = await ask(bobToken, { from: day, to: addDays(day, MAIL_LIMITS.rangeDays) });
    expect(res).toEqual({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: to' } });
    expect((await ask(bobToken, { from: day, to: day, recipient: ADMIN })).status).toBe(400);
  });

  it('the sixth request of the day is 429 mail_limit_reached, and sends nothing', async () => {
    // One asked above; four more reach the five.
    for (let i = 2; i <= MAIL_LIMITS.mailsPerDay; i += 1) expect((await ask(bobToken)).status).toBe(202);
    const sixth = await ask(bobToken);
    expect(sixth).toEqual({ status: 429, body: { error: 'mail_limit_reached', message: 'No more e-mails can be asked for today' } });

    const mails = await waitForMails(BOB_ADDRESS, MAIL_LIMITS.mailsPerDay);
    // A moment more, to see that no sixth mail comes.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await waitForMails(BOB_ADDRESS, 0)).toHaveLength(MAIL_LIMITS.mailsPerDay);
    expect(mails.every((m) => m.to[0] === BOB_ADDRESS)).toBe(true);
  });

  it('a person with no link to the calendar is 404 calendar_not_found, and gets no mail', async () => {
    // dario is a User of the second calendar only.
    const darioToken = await signIn(DARIO, DARIO_PASSWORD);
    expect(await ask(darioToken)).toEqual({ status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } });
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await waitForMails(DARIO, 0)).toEqual([]);
  });
});

// Explained in simple words in docs/journeys/backend/mail-daily.md.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('the daily mail (6.2, 6.3, 9.1)', () => {
  const HOUR = 7;
  // The hour of the second calendar's daily mail while this block runs: one that no run of the
  // block reaches, so a run for that calendar sends nothing.
  const SECOND_HOUR = 15;
  // The partition of the first calendar's daily marks in the table `mail`.
  const MARKS = marksOf(FIRST_CALENDAR);
  // The dates of this block: the eight before the journey's day, one or two per test.
  const dates = () => Array.from({ length: 8 }, (_, i) => addDays(day, i - 8));
  let brunoToken: string;
  let found: { dailyEnabled: boolean; dailyHour: number };
  // The second calendar's daily settings found before the block, written back at its end.
  let foundSecond: { dailyEnabled: boolean; dailyHour: number };
  // One run of the first calendar's daily mail.
  const runFirst = (date: string, hour: number) => runDaily(FIRST_CALENDAR, date, hour);
  const removeMarks = async () => {
    for (const date of dates()) for (const calendar of [FIRST_CALENDAR, SECOND_CALENDAR]) await deleteMailItem(marksOf(calendar), date);
  };
  const putSettings = (body: unknown) => api('PUT', calendarPath('/mail/settings'), adminToken, body);
  const putSecondSettings = (body: unknown) => api('PUT', calendarPath('/mail/settings', SECOND_CALENDAR), brunoToken, body);
  // A file of a mail, read back as this run's rows: the date, the start, the person's e-mail
  // address and first name, the status.
  const fileRows = async (mail: FakeMail, file: number) =>
    journeyRows(await sheetOf(mail, file)).map((r) => [r.Date, r.Start, r['E-mail'], r['First name'], r.Status]);
  // The three appointments as rows. The second is of the throw-away User who booked it: when the
  // route's journeys ran before, that account is gone and its row names nobody.
  const expectedRows = async () => {
    const second = await whoseSecond();
    return booked.map((a, i) => {
      const whose = i === 1 ? second : OF_ALICE;
      return [day, localTimeOf(a.start, zone), whose['E-mail'], whose['First name'], a.status];
    });
  };
  const byStart = (rows: unknown[][]) => [...rows].sort((a, b) => ((a[1] as string) < (b[1] as string) ? -1 : 1));

  beforeAll(async () => {
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
    const res = await api('GET', calendarPath('/mail/settings'), adminToken);
    expect(res.status).toBe(200);
    found = res.body as typeof found;
    const second = await api('GET', calendarPath('/mail/settings', SECOND_CALENDAR), brunoToken);
    expect(second.status).toBe(200);
    foundSecond = second.body as typeof foundSecond;
    expect((await putSettings({ dailyEnabled: true, dailyHour: HOUR })).status).toBe(200);
    expect((await putSecondSettings({ dailyEnabled: true, dailyHour: SECOND_HOUR })).status).toBe(200);
    await removeMarks();
  });

  beforeEach(async () => {
    await forgetMailsTo(ADMIN);
    await forgetMailsTo(BRUNO);
  });

  afterAll(async () => {
    await removeMarks();
    expect((await putSettings(found)).status).toBe(200);
    if (foundSecond) expect((await putSecondSettings(foundSecond)).status).toBe(200);
    await forgetMailsTo(ADMIN);
    await forgetMailsTo(BRUNO);
  });

  it('GET and PUT /calendars/{calendarId}/mail/settings: the Administrator and the super-user read and save, a User is refused, a person with no link finds no calendar, an hour out of range is 400', async () => {
    const saved = { status: 200, body: { dailyEnabled: true, dailyHour: HOUR } };
    expect(await api('GET', calendarPath('/mail/settings'), adminToken)).toEqual(saved);
    const superuserToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    expect(await api('GET', calendarPath('/mail/settings'), superuserToken)).toEqual(saved);
    expect(await api('PUT', calendarPath('/mail/settings'), superuserToken, saved.body)).toEqual(saved);
    expect((await api('GET', calendarPath('/mail/settings'), aliceToken)).status).toBe(403);
    expect((await api('PUT', calendarPath('/mail/settings'), aliceToken, { dailyEnabled: false, dailyHour: HOUR })).status).toBe(403);
    // dario is a User of the second calendar only: nothing on this one, whatever the body.
    const darioToken = await signIn(DARIO, DARIO_PASSWORD);
    const notFound = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
    expect(await api('GET', calendarPath('/mail/settings'), darioToken)).toEqual(notFound);
    expect(await api('PUT', calendarPath('/mail/settings'), darioToken, { dailyEnabled: false, dailyHour: 24 })).toEqual(notFound);
    expect(await putSettings({ dailyEnabled: true, dailyHour: 24 })).toEqual({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: dailyHour' } });
    expect(await api('GET', calendarPath('/mail/settings'), adminToken)).toEqual({ status: 200, body: { dailyEnabled: true, dailyHour: HOUR } });
  });

  it("at the chosen hour: one mail to the Administrator's address with two files, the booked of the next 7 days and the backup of every status", async () => {
    // The journey's day is the last of the next 7 days.
    const date = addDays(day, -6);
    // Each calendar's mail is a run of its own: the first gets its mail, the second, whose hour is later, none.
    expect(await runFirst(date, HOUR)).toEqual(sentDaily(FIRST_CALENDAR, date, HOUR));
    expect(await runDaily(SECOND_CALENDAR, date, HOUR)).toEqual(passedOver(SECOND_CALENDAR, date, HOUR, 'not_the_hour'));

    const [mail, ...more] = await waitForMails(ADMIN, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ADMIN]);
    expect(mail!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}": next 7 days and backup, `));
    expect(mail!.attachments.map((a) => a.fileName)).toEqual([`calendar-next-7-days-${date}.xlsx`, expect.stringMatching(/^calendar-backup-from-\d{4}-\d{2}-01\.xlsx$/)]);
    const expected = await expectedRows();
    expect(await fileRows(mail!, 0)).toEqual(byStart([expected[0]!, expected[1]!]));
    expect(await fileRows(mail!, 1)).toEqual(byStart(expected));
    expect(await waitForMails(BRUNO, 0)).toEqual([]);
    expect(await getMailItem(MARKS, date)).toMatchObject({ state: 'sent', startedAt: at(date, HOUR) });
    expect(await getMailItem(marksOf(SECOND_CALENDAR), date)).toBeUndefined();
  });

  it("a day whose next 7 days end before the journey's day: its rows only in the backup", async () => {
    const date = addDays(day, -7);
    expect(await runFirst(date, HOUR)).toMatchObject({ outcome: 'sent' });
    const [mail] = await waitForMails(ADMIN, 1);
    expect(await fileRows(mail!, 0)).toEqual([]);
    expect(await fileRows(mail!, 1)).toEqual(byStart(await expectedRows()));
  });

  it('the same hour twice sends once', async () => {
    const date = addDays(day, -5);
    expect(await runFirst(date, HOUR)).toMatchObject({ outcome: 'sent' });
    expect(await runFirst(date, HOUR)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR, 'already_sent'));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await waitForMails(ADMIN, 0)).toHaveLength(1);
  });

  it('an earlier hour, a later hour with no mark, or the mail switched off, send none', async () => {
    const date = addDays(day, -4);
    expect(await runFirst(date, HOUR - 1)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR - 1, 'not_the_hour'));
    expect(await runFirst(date, HOUR + 1)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR + 1, 'not_the_hour'));
    expect((await putSettings({ dailyEnabled: false, dailyHour: HOUR })).status).toBe(200);
    try {
      expect(await runFirst(date, HOUR)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR, 'switched_off'));
    } finally {
      expect((await putSettings({ dailyEnabled: true, dailyHour: HOUR })).status).toBe(200);
    }
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await getMailItem(MARKS, date)).toBeUndefined();
  });

  it('a mark left failed is taken again and sends, at the chosen hour and at a later hour of the same day', async () => {
    const [first, second] = [addDays(day, -3), addDays(day, -2)];
    for (const date of [first, second]) {
      await putMailItem({ PK: MARKS, SK: date, state: 'failed', startedAt: at(date, HOUR), finishedAt: at(date, HOUR) });
    }
    expect(await runFirst(first, HOUR)).toEqual(sentDaily(FIRST_CALENDAR, first, HOUR));
    expect(await runFirst(second, HOUR + 2)).toEqual(sentDaily(FIRST_CALENDAR, second, HOUR + 2));
    expect(await waitForMails(ADMIN, 2)).toHaveLength(2);
    expect(await getMailItem(MARKS, second)).toMatchObject({ state: 'sent', startedAt: at(second, HOUR + 2) });
  });

  it('a mark sending younger than 10 minutes is not taken; older, at a later hour, it is', async () => {
    const date = addDays(day, -1);
    await putMailItem({ PK: MARKS, SK: date, state: 'sending', startedAt: at(date, HOUR, -5) });
    expect(await runFirst(date, HOUR)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR, 'in_progress'));
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await runFirst(date, HOUR + 1)).toEqual(sentDaily(FIRST_CALENDAR, date, HOUR + 1));
    expect(await waitForMails(ADMIN, 1)).toHaveLength(1);
  });

  it("while the Administrator's link is not accepted: no_recipient, no mail, and the day's mark finished, so a later run sends none either", async () => {
    const date = addDays(day, -8);
    const administrator = subOf(adminToken);
    await putLink(FIRST_CALENDAR.id, administrator, { role: 'admin', state: 'pending' });
    try {
      expect(await runFirst(date, HOUR)).toEqual({ ...passedOver(FIRST_CALENDAR, date, HOUR, 'no_recipient'), mailCount: 0 });
    } finally {
      // The link as the seed wrote it.
      await putLink(FIRST_CALENDAR.id, administrator, { role: 'admin' });
    }
    expect(await getMailItem(MARKS, date)).toMatchObject({ state: 'sent', startedAt: at(date, HOUR), sesMessageIds: [] });
    // The Administrator is linked again, and the day is done: the mail of that day is not sent late.
    expect(await runFirst(date, HOUR + 1)).toEqual(passedOver(FIRST_CALENDAR, date, HOUR + 1, 'already_sent'));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect((await api('GET', calendarPath('/mail/settings'), adminToken)).status).toBe(200);
  });

  it('an event that names no calendar is invalid_event, and a calendar that does not exist is no_calendar: no mail and no mark', async () => {
    // The date of the test before, whose mark is finished: these runs must not reach a mark at all.
    const date = addDays(day, -8);
    // An identifier of the test's own: no calendar has it.
    const NO_CALENDAR = { id: '00000000000000000000000008' };
    await deleteMailItem(marksOf(NO_CALENDAR), date);
    expect(await runMailer({ kind: 'daily', now: at(date, HOUR) })).toEqual({ outcome: 'invalid_event' });
    expect(await runDaily(NO_CALENDAR, date, HOUR)).toEqual(passedOver(NO_CALENDAR, date, HOUR, 'no_calendar'));
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await waitForMails(BRUNO, 0)).toEqual([]);
    expect(await getMailItem(marksOf(NO_CALENDAR), date)).toBeUndefined();
  });
});

// Explained in simple words in docs/journeys/backend/mail-two-calendars.md.
describe("two calendars: a mail, the daily settings and the daily mail are each calendar's own", () => {
  // The mail routes work on the calendar their path names (docs/MULTI_CALENDAR_ARCHITECTURE.md
  // sections 9.4 and 11.2). The first calendar holds the file's three appointments, of the type
  // `mail journey`, their notes the run's mark. Here the second calendar's Administrator, the
  // seeded BRUNO, opens the same evening window on the same day under a type of the second
  // calendar, and ALICE, a User of both, books its last hour, 22:00, with a note of its own: an
  // hour at which she holds no booked appointment in the first calendar. Each mail asked for on a
  // path must then hold that calendar's appointments and not one word of the other's: neither the
  // type's name nor a note, of this run or of an earlier one. What the block made in the second
  // calendar is removed at its end, as the file removes its own in the first, and so is what an
  // interrupted run left, before it starts.
  //
  // Each calendar gets its own daily mail at its own hour, from a run of the mailer that names it
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2). Three tests save a different hour on each
  // seeded calendar and run each calendar's mail on the journey's day and the two days after,
  // dates no other block uses; the third of them writes a third calendar straight in the table,
  // whose Administrator, a throw-away person, has not accepted. The last test saves one hour on
  // both seeded calendars and, on the third day after the journey's, starts the starter of the
  // daily mail, as the hourly timer does, which starts the mailer for each calendar. The marks of
  // those dates, the third calendar and its person are removed before the block starts and at its end.
  const SECOND_TYPE = 'second calendar journey';
  const SECOND_MARK = `second calendar ${Date.now()}`;
  // The words that only the first calendar's appointments carry, and only the second's: the start
  // of each type's name and of each run's notes.
  const OF_FIRST = 'mail journey';
  const OF_SECOND = 'second calendar';
  const NOT_FOUND = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
  const QUEUED = { status: 202, body: { status: 'queued' } };
  let brunoToken: string;
  let darioToken: string;
  // The second calendar's settings found before the block, written back at its end.
  let secondLeftover: Record<string, unknown> | undefined;
  // Alice's appointment in the second calendar.
  let inSecond: Booked;

  const ask = (token: string, calendar: { id: string }) => api('POST', calendarPath('/mail', calendar), token, { from: day, to: day });
  // The seeded people keep their identifier from one run to the next: their count of today's mails
  // on demand is deleted, straight in DynamoDB Local, so that a run repeated the same day has its five.
  const forgetCounts = async () => {
    for (const token of [adminToken, aliceToken, brunoToken]) await deleteMailItem(`QUOTA#${subOf(token)}`, localDateOf(new Date().toISOString(), zone));
  };
  const forgetMails = async () => {
    for (const address of [ADMIN, ALICE, BRUNO, DARIO]) await forgetMailsTo(address);
  };
  // Everything a person reads in a mail, as one text: the subject, the two bodies, each file's
  // name and every cell of each file.
  const everyWordOf = async (mail: FakeMail) =>
    JSON.stringify([mail.subject, mail.text, mail.html, mail.attachments.map((a) => a.fileName), await Promise.all(mail.attachments.map((_, file) => sheetOf(mail, file)))]);
  // What only the first calendar has, and only the second: the words above, the calendar's name,
  // its Administrator's address, and the addresses and last names of the Users it alone has.
  const ONLY_FIRST = [OF_FIRST, FIRST_CALENDAR.name, ADMIN, CARLA, BOB_ADDRESS, BOB_DETAILS.familyName];
  const ONLY_SECOND = [OF_SECOND, SECOND_CALENDAR.name, BRUNO, DARIO];
  const holdsNone = async (mail: FakeMail, words: string[]) => {
    const all = await everyWordOf(mail);
    for (const word of words) expect(all).not.toContain(word);
  };

  // The hours of the two calendars' daily mails in the tests that run them, and one between them.
  const FIRST_HOUR = 6;
  const BETWEEN = 8;
  const SECOND_HOUR = 9;
  // The third calendar, written straight in the table, and the short name of the throw-away
  // person invited as its Administrator, who has not accepted.
  const THIRD = { id: '00000000000000000000000002', name: 'Studio Terzo' };
  const EVA = 'mail-eva';
  // The dates of the daily runs of this block: the journey's day and the three after it.
  const dailyDates = () => [day, addDays(day, 1), addDays(day, 2), addDays(day, 3)];
  const removeMarks = async () => {
    for (const date of dailyDates()) for (const calendar of [FIRST_CALENDAR, SECOND_CALENDAR, THIRD]) await deleteMailItem(marksOf(calendar), date);
  };
  // Removes the third calendar when it is there: its person with their link, the calendar, its
  // name and its daily settings.
  const removeThird = async () => {
    await removePersonIfPresent(EVA);
    await deleteCalendarItem('CALENDARS', THIRD.id);
    await deleteCalendarItem(`CALNAME#${THIRD.name.toLowerCase()}`, 'CALNAME');
    await deleteMailItem(settingsOf(THIRD), 'SETTINGS');
  };
  const dailySettings = (calendar: { id: string }, token: string) => api('GET', calendarPath('/mail/settings', calendar), token);
  const saveDaily = (calendar: { id: string }, token: string, body: unknown) => api('PUT', calendarPath('/mail/settings', calendar), token, body);
  // Runs a test's steps with the first calendar's daily mail on at FIRST_HOUR and the second's on
  // at SECOND_HOUR, or at another hour given for the second, then writes back the settings found
  // on each, whatever the steps did.
  const atTwoHours = async (steps: () => Promise<void>, secondHour = SECOND_HOUR) => {
    const foundFirst = await dailySettings(FIRST_CALENDAR, adminToken);
    const foundSecond = await dailySettings(SECOND_CALENDAR, brunoToken);
    expect(foundFirst.status).toBe(200);
    expect(foundSecond.status).toBe(200);
    try {
      expect((await saveDaily(FIRST_CALENDAR, adminToken, { dailyEnabled: true, dailyHour: FIRST_HOUR })).status).toBe(200);
      expect((await saveDaily(SECOND_CALENDAR, brunoToken, { dailyEnabled: true, dailyHour: secondHour })).status).toBe(200);
      await steps();
    } finally {
      expect((await saveDaily(FIRST_CALENDAR, adminToken, foundFirst.body)).status).toBe(200);
      expect((await saveDaily(SECOND_CALENDAR, brunoToken, foundSecond.body)).status).toBe(200);
    }
  };
  // The rows of one file of a daily mail that are this run's appointments of the first calendar,
  // and of the second.
  const firstRowsOf = async (mail: FakeMail, file: number) => journeyRows(await sheetOf(mail, file));
  const secondRowsOf = async (mail: FakeMail, file: number) => secondRows(await sheetOf(mail, file));
  // The rows of a file that are this run's appointment in the second calendar, as objects by heading.
  const secondRows = (rows: (string | null)[][]) => {
    const [headings, ...rest] = rows;
    return rest.map((row) => Object.fromEntries(headings!.map((h, i) => [h as string, row[i] ?? null]))).filter((r) => r.Note === SECOND_MARK);
  };
  // Alice's appointment in the second calendar as a row of a file.
  const secondRow = (whose: Partial<Whose> = {}) => ({ ...rowOf(inSecond, whose), Type: SECOND_TYPE, Note: SECOND_MARK });

  beforeAll(async () => {
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
    darioToken = await signIn(DARIO, DARIO_PASSWORD);
    const found = (await api('GET', calendarPath('/settings', SECOND_CALENDAR), brunoToken)).body!;
    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = found;
    secondLeftover = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    expect((await api('PUT', calendarPath('/settings', SECOND_CALENDAR), brunoToken, SETTINGS)).status).toBe(200);
    await removeFromCalendar(SECOND_CALENDAR, brunoToken, SECOND_TYPE);

    const type = await api('POST', calendarPath('/types', SECOND_CALENDAR), brunoToken, { name: SECOND_TYPE });
    expect(type.status).toBe(201);
    const window = await api('POST', calendarPath('/windows', SECOND_CALENDAR), brunoToken, { date: day, start: '20:00', end: '23:00', typeId: type.body?.typeId });
    expect(window.status).toBe(201);
    const res = await api('POST', calendarPath('/appointments', SECOND_CALENDAR), aliceToken, { start: toInstant(day, '22:00', zone), note: SECOND_MARK });
    expect(res.status).toBe(201);
    inSecond = res.body as unknown as Booked;
    await forgetCounts();
    await forgetMails();
    await removeThird();
    await removeMarks();
  });

  afterAll(async () => {
    await removeThird();
    await removeMarks();
    await removeFromCalendar(SECOND_CALENDAR, brunoToken, SECOND_TYPE);
    if (secondLeftover) expect((await api('PUT', calendarPath('/settings', SECOND_CALENDAR), brunoToken, secondLeftover)).status).toBe(200);
    await forgetCounts();
    await forgetMails();
  });

  it("the second calendar's Administrator asks on its path: the file holds the second calendar's appointment with alice's name, and no word of the first calendar", async () => {
    expect(await ask(brunoToken, SECOND_CALENDAR)).toEqual(QUEUED);

    const [mail, ...more] = await waitForMails(BRUNO, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([BRUNO]);
    expect(mail!.subject).toMatch(new RegExp(`^Calendar "${SECOND_CALENDAR.name}", `));
    expect(secondRows(await rowsOf(mail!))).toEqual([secondRow(OF_ALICE)]);
    expect(journeyRows(await rowsOf(mail!))).toEqual([]);
    expect(await everyWordOf(mail!)).not.toContain(OF_FIRST);
    // The Administrator of the first calendar and its throw-away User are nobody here.
    for (const word of [ADMIN, BOB_ADDRESS, BOB_DETAILS.familyName]) expect(await everyWordOf(mail!)).not.toContain(word);
  });

  it("the first calendar's Administrator asks on its path: the file holds the first calendar's three appointments, and no word of the second calendar", async () => {
    expect(await ask(adminToken, FIRST_CALENDAR)).toEqual(QUEUED);

    const [mail, ...more] = await waitForMails(ADMIN, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ADMIN]);
    expect(mail!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}", `));
    expect(journeyRows(await rowsOf(mail!))).toHaveLength(3);
    expect(secondRows(await rowsOf(mail!))).toEqual([]);
    expect(await everyWordOf(mail!)).not.toContain(OF_SECOND);
    expect(await everyWordOf(mail!)).not.toContain(BRUNO);
  });

  it('alice, a User of both, asks on each path: her appointments in that calendar, listed and in the file, and none of the other', async () => {
    expect(await ask(aliceToken, FIRST_CALENDAR)).toEqual(QUEUED);
    const [ofFirst, ...more] = await waitForMails(ALICE, 1);
    expect(more).toEqual([]);
    expect(ofFirst!.subject).toMatch(/^Your appointments, /);
    expect(journeyRows(await rowsOf(ofFirst!))).toEqual([rowOf(booked[0]!), rowOf(booked[2]!)].sort((a, b) => (a.Start! < b.Start! ? -1 : 1)));
    expect(await everyWordOf(ofFirst!)).not.toContain(OF_SECOND);

    expect(await ask(aliceToken, SECOND_CALENDAR)).toEqual(QUEUED);
    const mails = await waitForMails(ALICE, 2);
    expect(mails).toHaveLength(2);
    const ofSecond = mails[1]!;
    expect(ofSecond.to).toEqual([ALICE]);
    expect(ofSecond.subject).toMatch(/^Your appointments, /);
    expect(ofSecond.text).toContain(`${localTimeOf(inSecond.start, zone)}–${localTimeOf(inSecond.end, zone)}, ${SECOND_TYPE}, booked`);
    expect(secondRows(await rowsOf(ofSecond))).toEqual([secondRow()]);
    expect(await everyWordOf(ofSecond)).not.toContain(OF_FIRST);
    // A User's subject names no calendar, on either path.
    for (const mail of [ofFirst!, ofSecond]) for (const name of [FIRST_CALENDAR.name, SECOND_CALENDAR.name]) expect(mail.subject).not.toContain(name);
  });

  it("the settings of the daily mail are each calendar's own: saved on one path, read unchanged on the other", async () => {
    const stored = (calendar: { id: string }) => getMailItem(settingsOf(calendar), 'SETTINGS');
    const foundFirst = await dailySettings(FIRST_CALENDAR, adminToken);
    const foundSecond = await dailySettings(SECOND_CALENDAR, brunoToken);
    expect(foundFirst.status).toBe(200);
    expect(foundSecond.status).toBe(200);
    // Two hours that differ from each other, and each from the hour found on its calendar.
    const hourFirst = ((foundFirst.body?.dailyHour as number) + 1) % 24;
    const hourSecond = (hourFirst + 5) % 24 === foundSecond.body?.dailyHour ? (hourFirst + 6) % 24 : (hourFirst + 5) % 24;
    try {
      const second = { dailyEnabled: false, dailyHour: hourSecond };
      expect(await saveDaily(SECOND_CALENDAR, brunoToken, second)).toEqual({ status: 200, body: second });
      expect(await dailySettings(FIRST_CALENDAR, adminToken)).toEqual(foundFirst);
      const first = { dailyEnabled: false, dailyHour: hourFirst };
      expect(await saveDaily(FIRST_CALENDAR, adminToken, first)).toEqual({ status: 200, body: first });
      expect(await dailySettings(SECOND_CALENDAR, brunoToken)).toEqual({ status: 200, body: second });
      expect(await dailySettings(FIRST_CALENDAR, adminToken)).toEqual({ status: 200, body: first });
      // In the table, one item per calendar, each under its calendar's key.
      expect(await stored(FIRST_CALENDAR)).toMatchObject(first);
      expect(await stored(SECOND_CALENDAR)).toMatchObject(second);
    } finally {
      expect((await saveDaily(FIRST_CALENDAR, adminToken, foundFirst.body)).status).toBe(200);
      expect((await saveDaily(SECOND_CALENDAR, brunoToken, foundSecond.body)).status).toBe(200);
    }
  });

  it("the people of one calendar alone are 404 calendar_not_found on the other's mail routes: nothing is saved and no mail comes", async () => {
    await forgetMails();
    const settings = { dailyEnabled: true, dailyHour: 3 };
    for (const [calendar, strangers, own] of [[FIRST_CALENDAR, [brunoToken, darioToken], adminToken], [SECOND_CALENDAR, [adminToken], brunoToken]] as const) {
      const before = await api('GET', calendarPath('/mail/settings', calendar), own);
      for (const token of strangers) {
        expect(await api('GET', calendarPath('/mail/settings', calendar), token)).toEqual(NOT_FOUND);
        expect(await api('PUT', calendarPath('/mail/settings', calendar), token, settings)).toEqual(NOT_FOUND);
        expect(await ask(token, calendar)).toEqual(NOT_FOUND);
      }
      expect(await api('GET', calendarPath('/mail/settings', calendar), own)).toEqual(before);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
    for (const address of [ADMIN, BRUNO, DARIO]) expect(await waitForMails(address, 0)).toEqual([]);
  });

  it("the daily mail at two hours: at each calendar's hour one mail, to that calendar's Administrator, named after it and holding its appointments alone; between the two hours none", async () => {
    // The journey's day: its next 7 days begin with the appointments of both calendars.
    const date = day;
    await forgetMails();
    await atTwoHours(async () => {
      expect(await runDaily(FIRST_CALENDAR, date, FIRST_HOUR)).toEqual(sentDaily(FIRST_CALENDAR, date, FIRST_HOUR));
      expect(await runDaily(SECOND_CALENDAR, date, FIRST_HOUR)).toEqual(passedOver(SECOND_CALENDAR, date, FIRST_HOUR, 'not_the_hour'));
      const [ofFirst, ...more] = await waitForMails(ADMIN, 1);
      expect(more).toEqual([]);
      expect(ofFirst!.to).toEqual([ADMIN]);
      expect(ofFirst!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}": next 7 days and backup, `));
      expect(ofFirst!.attachments).toHaveLength(2);
      // The booked two of the first calendar in the next 7 days, all three in the backup, and no
      // row of the second calendar in either.
      expect(await firstRowsOf(ofFirst!, 0)).toHaveLength(2);
      expect(await firstRowsOf(ofFirst!, 1)).toHaveLength(3);
      expect(await secondRowsOf(ofFirst!, 0)).toEqual([]);
      expect(await secondRowsOf(ofFirst!, 1)).toEqual([]);
      await holdsNone(ofFirst!, ONLY_SECOND);
      expect(await waitForMails(BRUNO, 0)).toEqual([]);

      expect(await runDaily(FIRST_CALENDAR, date, BETWEEN)).toEqual(passedOver(FIRST_CALENDAR, date, BETWEEN, 'already_sent'));
      expect(await runDaily(SECOND_CALENDAR, date, BETWEEN)).toEqual(passedOver(SECOND_CALENDAR, date, BETWEEN, 'not_the_hour'));
      expect(await getMailItem(marksOf(SECOND_CALENDAR), date)).toBeUndefined();

      expect(await runDaily(FIRST_CALENDAR, date, SECOND_HOUR)).toEqual(passedOver(FIRST_CALENDAR, date, SECOND_HOUR, 'already_sent'));
      expect(await runDaily(SECOND_CALENDAR, date, SECOND_HOUR)).toEqual(sentDaily(SECOND_CALENDAR, date, SECOND_HOUR));
      const [ofSecond, ...others] = await waitForMails(BRUNO, 1);
      expect(others).toEqual([]);
      expect(ofSecond!.to).toEqual([BRUNO]);
      expect(ofSecond!.subject).toMatch(new RegExp(`^Calendar "${SECOND_CALENDAR.name}": next 7 days and backup, `));
      expect(ofSecond!.attachments).toHaveLength(2);
      // Alice's appointment of the second calendar, with her name, in both files, and no row of
      // the first calendar in either.
      expect(await secondRowsOf(ofSecond!, 0)).toEqual([secondRow(OF_ALICE)]);
      expect(await secondRowsOf(ofSecond!, 1)).toEqual([secondRow(OF_ALICE)]);
      expect(await firstRowsOf(ofSecond!, 0)).toEqual([]);
      expect(await firstRowsOf(ofSecond!, 1)).toEqual([]);
      await holdsNone(ofSecond!, ONLY_FIRST);
      // Three runs of its calendar's mail, and the first calendar's Administrator still holds one mail.
      expect(await waitForMails(ADMIN, 0)).toHaveLength(1);
    });
    // In the table, one mark per calendar, each taken at its own hour.
    expect(await getMailItem(marksOf(FIRST_CALENDAR), date)).toMatchObject({ state: 'sent', startedAt: at(date, FIRST_HOUR) });
    expect(await getMailItem(marksOf(SECOND_CALENDAR), date)).toMatchObject({ state: 'sent', startedAt: at(date, SECOND_HOUR) });
  });

  // The recipient's language (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).
  it("the daily mail in its Administrator's language: Italian for the second calendar, whose Administrator chose it, English for the first", async () => {
    const date = addDays(day, 1);
    await forgetMails();
    await setLanguageOf(BRUNO, 'it');
    try {
      await atTwoHours(async () => {
        expect(await runDaily(FIRST_CALENDAR, date, FIRST_HOUR)).toEqual(sentDaily(FIRST_CALENDAR, date, FIRST_HOUR));
        expect(await runDaily(SECOND_CALENDAR, date, SECOND_HOUR)).toEqual(sentDaily(SECOND_CALENDAR, date, SECOND_HOUR));
      });
    } finally {
      // The account as the seed made it: with no language of its own.
      await clearLanguageOf(BRUNO);
    }
    const [ofSecond, ...more] = await waitForMails(BRUNO, 1);
    expect(more).toEqual([]);
    expect(ofSecond!.subject).toMatch(new RegExp(`^Calendario «${SECOND_CALENDAR.name}»: prossimi 7 giorni e copia di sicurezza, `));
    expect(ofSecond!.text).toContain('Nei prossimi 7 giorni');
    expect(ofSecond!.text).toContain("Questa è un'e-mail automatica.");
    expect(ofSecond!.html).toContain('<div lang="it">');
    expect(ofSecond!.attachments.map((a) => a.fileName)).toEqual([`calendario-prossimi-7-giorni-${date}.xlsx`, expect.stringMatching(/^calendario-copia-dal-\d{4}-\d{2}-01\.xlsx$/)]);
    // The backup, in Italian: its headings, and alice's appointment of the second calendar.
    const backup = await sheetOf(ofSecond!, 1);
    expect(backup[0]).toEqual(['Data', 'Inizio', 'Fine', 'Tipo', 'E-mail', 'Nome', 'Cognome', 'Stato', "Motivo dell'annullamento", 'Nota', 'Prenotato il']);
    expect(backup.slice(1).filter((row) => row[9] === SECOND_MARK).map((row) => [row[0], row[1], row[4], row[5], row[7]])).toEqual([[day, localTimeOf(inSecond.start, zone), ALICE, 'Alice', 'prenotato']]);
    await holdsNone(ofSecond!, ONLY_FIRST);

    // The first calendar's mail of the same day, to an Administrator with no language of their own, is in English.
    const [ofFirst, ...others] = await waitForMails(ADMIN, 1);
    expect(others).toEqual([]);
    expect(ofFirst!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}": next 7 days and backup, `));
    expect(ofFirst!.attachments[0]!.fileName).toBe(`calendar-next-7-days-${date}.xlsx`);
    await holdsNone(ofFirst!, ONLY_SECOND);
  });

  it('a calendar whose Administrator has not accepted gets no daily mail, while the other calendars get theirs', async () => {
    const date = addDays(day, 2);
    await forgetMails();
    await removeThird();
    // The third calendar as a new one is until its Administrator accepts: active, the link pending.
    const eva = await createPerson(EVA, { calendarId: THIRD.id, link: { role: 'admin', state: 'pending' } });
    await forgetMailsTo(eva.email);
    await putCalendarItem({ PK: `CALNAME#${THIRD.name.toLowerCase()}`, SK: 'CALNAME', calendarId: THIRD.id });
    await putCalendarItem({
      PK: 'CALENDARS',
      SK: THIRD.id,
      name: THIRD.name,
      nameKey: THIRD.name.toLowerCase(),
      state: 'active',
      administratorId: eva.id,
      createdAt: new Date().toISOString(),
      createdBy: { id: eva.id, role: 'superuser' },
    });
    // Its daily mail is on, at the hour of the first calendar's.
    await putMailItem({ PK: settingsOf(THIRD), SK: 'SETTINGS', dailyEnabled: true, dailyHour: FIRST_HOUR });
    try {
      await atTwoHours(async () => {
        expect(await runDaily(FIRST_CALENDAR, date, FIRST_HOUR)).toEqual(sentDaily(FIRST_CALENDAR, date, FIRST_HOUR));
        expect(await runDaily(SECOND_CALENDAR, date, FIRST_HOUR)).toEqual(passedOver(SECOND_CALENDAR, date, FIRST_HOUR, 'not_the_hour'));
        expect(await runDaily(THIRD, date, FIRST_HOUR)).toEqual({ ...passedOver(THIRD, date, FIRST_HOUR, 'no_recipient'), mailCount: 0 });
        expect(await waitForMails(ADMIN, 1)).toHaveLength(1);

        expect(await runDaily(FIRST_CALENDAR, date, SECOND_HOUR)).toEqual(passedOver(FIRST_CALENDAR, date, SECOND_HOUR, 'already_sent'));
        expect(await runDaily(SECOND_CALENDAR, date, SECOND_HOUR)).toEqual(sentDaily(SECOND_CALENDAR, date, SECOND_HOUR));
        expect(await runDaily(THIRD, date, SECOND_HOUR)).toEqual(passedOver(THIRD, date, SECOND_HOUR, 'already_sent'));
        expect(await waitForMails(BRUNO, 1)).toHaveLength(1);
      });
      // Nobody got a mail of the third calendar: not its invited Administrator, and the two others
      // hold their own calendar's mail alone.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(await waitForMails(eva.email, 0)).toEqual([]);
      const [ofFirst, ...more] = await waitForMails(ADMIN, 0);
      expect(more).toEqual([]);
      expect(ofFirst!.subject).toContain(FIRST_CALENDAR.name);
      const [ofSecond, ...others] = await waitForMails(BRUNO, 0);
      expect(others).toEqual([]);
      expect(ofSecond!.subject).toContain(SECOND_CALENDAR.name);
      for (const mail of [ofFirst!, ofSecond!]) await holdsNone(mail, [THIRD.name, eva.email]);
      // In the table, the third calendar's day is finished with no mail.
      expect(await getMailItem(marksOf(THIRD), date)).toMatchObject({ state: 'sent', startedAt: at(date, FIRST_HOUR), sesMessageIds: [] });
    } finally {
      await removeThird();
    }
  });

  it('the starter of the daily mail, as the hourly timer starts it: it answers how many calendars it started the mailer for, then each calendar that is due gets its own mail and its own mark', async () => {
    const date = addDays(day, 3);
    await forgetMails();
    // Both seeded calendars at the same hour: both are due in the hour the starter is given.
    await atTwoHours(async () => {
      // What the table holds at this moment: the starter counts every calendar and starts the active ones.
      const all = await queryCalendarPartition('CALENDARS');
      const active = all.filter((calendar) => calendar.state === 'active');
      expect(active.map((calendar) => calendar.SK)).toEqual(expect.arrayContaining([FIRST_CALENDAR.id, SECOND_CALENDAR.id]));

      const started = Date.now();
      const answer = await runDailyStarter({ kind: 'daily', now: at(date, FIRST_HOUR) });
      const answered = Date.now() - started;
      expect(answer).toEqual({ outcome: 'started', calendarCount: all.length, startedCount: active.length, failedCount: 0 });
      // How many of the two mails the fake already holds when the starter answers: it does not
      // wait for them, so the number only tells how the local endpoint ran the two starts.
      const atTheAnswer = (await waitForMails(ADMIN, 0)).length + (await waitForMails(BRUNO, 0)).length;

      // The mailer was started in the background, once for each calendar: the mails come after.
      const [ofFirst, ...more] = await waitForMails(ADMIN, 1);
      const [ofSecond, ...others] = await waitForMails(BRUNO, 1);
      console.log(`the starter of the daily mail: ${active.length} calendars started, answered after ${answered} ms with ${atTheAnswer} of the 2 mails already in the fake mail, both there ${Date.now() - started} ms after its start`);
      expect(more).toEqual([]);
      expect(others).toEqual([]);
      expect(ofFirst!.to).toEqual([ADMIN]);
      expect(ofFirst!.subject).toMatch(new RegExp(`^Calendar "${FIRST_CALENDAR.name}": next 7 days and backup, `));
      await holdsNone(ofFirst!, ONLY_SECOND);
      expect(ofSecond!.to).toEqual([BRUNO]);
      expect(ofSecond!.subject).toMatch(new RegExp(`^Calendar "${SECOND_CALENDAR.name}": next 7 days and backup, `));
      await holdsNone(ofSecond!, ONLY_FIRST);

      // In the table, one mark per calendar, finished: a mark is `sent` a moment after its mail left.
      for (const calendar of [FIRST_CALENDAR, SECOND_CALENDAR]) {
        const until = Date.now() + 30_000;
        let mark = await getMailItem(marksOf(calendar), date);
        while (mark?.state !== 'sent' && Date.now() < until) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          mark = await getMailItem(marksOf(calendar), date);
        }
        expect(mark).toMatchObject({ state: 'sent', startedAt: at(date, FIRST_HOUR) });
      }

      // The starter again in the same hour, as a retry of the timer: every calendar is started
      // again, and their marks let no second mail leave.
      expect(await runDailyStarter({ kind: 'daily', now: at(date, FIRST_HOUR) })).toMatchObject({ outcome: 'started', failedCount: 0 });
      await new Promise((resolve) => setTimeout(resolve, 5000));
      expect(await waitForMails(ADMIN, 0)).toHaveLength(1);
      expect(await waitForMails(BRUNO, 0)).toHaveLength(1);
    }, FIRST_HOUR);
  }, 180_000);
});

// Explained in simple words in docs/journeys/backend/mail-failing-key.md.
// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('the mail of a failing key (6.4)', () => {
  // A calendar's own Anthropic API key that reaches its spending limit, runs out of credit or is
  // refused sends a mail at once to the calendar's Administrator and to every super-user; the
  // platform's key, to the super-users alone; a rate limit, to nobody. The block gives the second
  // seeded calendar keys the fake Claude fails by their last word, as the journeys of who pays do,
  // and talks to the assistant as DARIO, a User of that calendar alone. The function that asks
  // Claude starts KeyAlertFunction through `npm run local:lambda`, which starts the mailer: the
  // mails are waited for in the fake mail. BRUNO, the calendar's Administrator, reads Italian for
  // the block; the super-user reads English. One mail leaves per key, reason and local day: the
  // marks of today are deleted, straight in DynamoDB Local, before the block and whenever a test
  // needs the same mail again, and at its end; so are the mails of the four addresses it reads.
  // The local stack remembers no failure of a key, so every failing message starts the function
  // again and the mark alone stops a second mail. The calendar ends as the seed left it.
  const B = SECOND_CALENDAR.id;
  const KEY = calendarPath('/assistant/key', SECOND_CALENDAR);
  const SPENT_KEY = 'sk-ant-fake-key-of-the-mail-journey-at-its-spendlimit';
  const NO_CREDIT_KEY = 'sk-ant-fake-key-of-the-mail-journey-with-nocredit';
  const RATE_LIMITED_KEY = 'sk-ant-fake-key-of-the-mail-journey-over-its-ratelimit';
  const WORKING_KEY = 'sk-ant-fake-key-of-the-mail-journey-Mn90';
  const WHICH_KEY = 'fake: which key were you asked with?';
  const PLATFORM_AT_ITS_LIMIT = 'fake: a spending limit of our own';
  const PLATFORM_REFUSED = 'fake: the key is refused';
  const ADDRESSES = [ADMIN, BRUNO, DARIO, SUPERUSER];
  let superToken: string;
  let brunoToken: string;
  let darioToken: string;
  let today: string;

  const allow = (allowed: boolean) => api('PUT', calendarPath('/assistant/global-key', SECOND_CALENDAR), superToken, { allowed });
  const save = (key: string) => api('PUT', KEY, brunoToken, { key, responsible: true });
  // A first message of a new conversation, with a calendar on the screen: the status it is answered with.
  const say = async (token: string, text: string, calendar: { id: string }) => {
    await api('DELETE', '/assistant/conversation', token);
    await forgetDailyUse(subOf(token));
    return (await api('POST', '/assistant/messages', token, { text, calendarId: calendar.id })).status;
  };
  const forgetMails = async () => {
    for (const address of ADDRESSES) await forgetMailsTo(address);
  };
  const markOf = (calendarId: string | null, reason: string) => getMailItem(keyAlertMarks(calendarId), `${today}#${reason}`);
  const asSeeded = async () => {
    await allow(true);
    await api('DELETE', KEY, superToken);
    await forgetStoredKey(B);
    for (const token of [darioToken, aliceToken]) await api('DELETE', '/assistant/conversation', token);
    await forgetKeyAlerts([B, null]);
    await forgetMails();
  };
  // Everything a person reads in a mail of this block, as one text.
  const wordsOf = (mail: FakeMail) => `${mail.subject}\n${mail.text}\n${mail.html}`;

  beforeAll(async () => {
    [superToken, brunoToken, darioToken] = await Promise.all([signIn(SUPERUSER, SUPERUSER_PASSWORD), signIn(BRUNO, BRUNO_PASSWORD), signIn(DARIO, DARIO_PASSWORD)]);
    today = localDateOf(new Date().toISOString(), zone);
    await setLanguageOf(BRUNO, 'it');
    await clearLanguageOf(SUPERUSER);
    await asSeeded();
  });

  afterAll(async () => {
    await asSeeded();
    await clearLanguageOf(BRUNO);
  });

  it("an own key at its spending limit, the platform's key allowed: the person is answered, and one mail goes at once to the calendar's Administrator, in Italian, and to the super-user, in English; nobody else gets one", async () => {
    expect((await save(SPENT_KEY)).status).toBe(200);
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(200);

    const [toBruno, ...more] = await waitForMails(BRUNO, 1);
    const [toSuper, ...others] = await waitForMails(SUPERUSER, 1);
    expect(more).toEqual([]);
    expect(others).toEqual([]);
    expect(toBruno).toMatchObject({ to: [BRUNO], from: FROM, replyTo: REPLY_TO, attachments: [] });
    expect(toBruno!.subject).toBe(`Calendario «${SECOND_CALENDAR.name}»: la sua chiave Anthropic non ha più denaro da spendere`);
    expect(toBruno!.text).toContain("Nel frattempo l'assistente continua a rispondere in questo calendario con la chiave della piattaforma.");
    expect(toBruno!.html).toContain('<div lang="it">');
    expect(toSuper).toMatchObject({ to: [SUPERUSER], attachments: [] });
    expect(toSuper!.subject).toBe(`Calendar "${SECOND_CALENDAR.name}": its Anthropic key has no money left to spend`);
    expect(toSuper!.text).toContain("The assistant goes on answering in this calendar with the platform's key meanwhile.");
    expect(toSuper!.text).toContain('The limit is raised, or credit is bought, in the Anthropic Console of the account the key belongs to.');
    // No mail holds the key, its last characters, or the person who wrote to the assistant.
    for (const mail of [toBruno!, toSuper!]) for (const secret of [SPENT_KEY, 'spendlimit', 'sk-ant', DARIO, 'Dario']) expect(wordsOf(mail)).not.toContain(secret);
    expect(await mailsTo(ADMIN)).toEqual([]);
    expect(await mailsTo(DARIO)).toEqual([]);
    expect(await markOf(B, 'spend_limit')).toMatchObject({ state: 'sent', sentAt: expect.any(String), expiresAt: expect.any(Number) });
  });

  it('a second message the same day, and an account out of credit, which is the same reason, send nothing more: the mark of the day is there', async () => {
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(200);
    expect((await save(NO_CREDIT_KEY)).status).toBe(200);
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(200);
    // The mailer itself, run and waited for, finds the mark.
    expect(await runMailer({ kind: 'key_alert', calendarId: B, reason: 'spend_limit' })).toEqual({ outcome: 'already_sent' });
    await new Promise((resolve) => setTimeout(resolve, 5000));
    expect(await mailsTo(BRUNO)).toHaveLength(1);
    expect(await mailsTo(SUPERUSER)).toHaveLength(1);
  });

  it("with the platform's key not allowed, the person reads that the assistant reached its spending limit, and the mail says that the assistant does not answer until then", async () => {
    await forgetKeyAlerts([B]);
    await forgetMails();
    await allow(false);
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(503);

    const [toBruno] = await waitForMails(BRUNO, 1);
    const [toSuper] = await waitForMails(SUPERUSER, 1);
    expect(toBruno!.text).toContain("Fino ad allora l'assistente non risponde in questo calendario.");
    expect(toSuper!.text).toContain('The assistant does not answer in this calendar until then.');
  });

  it('a refused key has its own mail, with its own words and its own mark, the same day', async () => {
    await forgetMails();
    // A key the calendar names and Parameter Store no longer holds counts as refused.
    expect((await save(WORKING_KEY)).status).toBe(200);
    await forgetStoredKey(B);
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(503);

    const [toBruno, ...more] = await waitForMails(BRUNO, 1);
    const [toSuper] = await waitForMails(SUPERUSER, 1);
    expect(more).toEqual([]);
    expect(toBruno!.subject).toBe(`Calendario «${SECOND_CALENDAR.name}»: Anthropic rifiuta la sua chiave`);
    expect(toBruno!.text).toContain('Una nuova chiave si salva nelle Impostazioni del calendario, alla voce Assistente.');
    expect(toSuper!.subject).toBe(`Calendar "${SECOND_CALENDAR.name}": Anthropic refuses its key`);
    expect(toSuper!.text).toContain('The assistant does not answer in this calendar until then.');
    expect(await markOf(B, 'refused')).toMatchObject({ state: 'sent' });
  });

  it("a rate limit mails nobody; the platform's key at its limit, then refused, mails the super-user alone, one mail each, and names no calendar", async () => {
    await forgetMails();
    await allow(true);
    expect((await save(RATE_LIMITED_KEY)).status).toBe(200);
    expect(await say(darioToken, WHICH_KEY, SECOND_CALENDAR)).toBe(200);

    // A person of the first calendar, which has no key of its own, meets the platform's key at its limit.
    expect(await say(aliceToken, PLATFORM_AT_ITS_LIMIT, FIRST_CALENDAR)).toBe(503);
    const [atItsLimit, ...more] = await waitForMails(SUPERUSER, 1);
    expect(more).toEqual([]);
    expect(atItsLimit!.subject).toBe("The assistant is stopped: the platform's Anthropic key has no money left to spend");
    expect(atItsLimit!.text).toContain('The assistant is stopped for every calendar that uses this key.');
    for (const name of [FIRST_CALENDAR.name, SECOND_CALENDAR.name]) expect(wordsOf(atItsLimit!)).not.toContain(name);

    expect(await say(aliceToken, PLATFORM_REFUSED, FIRST_CALENDAR)).toBe(503);
    const [, refused, ...others] = await waitForMails(SUPERUSER, 2);
    expect(others).toEqual([]);
    expect(refused!.subject).toBe("The assistant is stopped: Anthropic refuses the platform's key");
    expect(await markOf(null, 'spend_limit')).toMatchObject({ state: 'sent' });
    expect(await markOf(null, 'refused')).toMatchObject({ state: 'sent' });

    // Neither Administrator got one: the rate limit of the second calendar's key sent none, and
    // the platform's key is the super-users' to mend.
    expect(await mailsTo(BRUNO)).toEqual([]);
    expect(await mailsTo(ADMIN)).toEqual([]);
    expect(await markOf(B, 'spend_limit')).toBeDefined();
  });

  it('the function in between starts the mailer for a failing key and for nothing else: the event of another kind of mail starts nothing', async () => {
    await forgetMails();
    for (const event of [
      { kind: 'closing', calendarId: B, requestId: 'mail-journey' },
      { kind: 'calendar', calendarId: B, sub: subOf(brunoToken), role: 'admin', from: day, to: day, requestId: 'mail-journey' },
      { kind: 'invitation', sub: subOf(darioToken), requestId: 'mail-journey' },
      { calendarId: B, reason: 'rate_limit' },
      { calendarId: B, reason: 'refused', sub: subOf(darioToken) },
    ]) {
      expect(await runKeyAlert(event)).toEqual({ outcome: 'invalid_event' });
    }
    // An event that is one starts the mailer, which finds today's mark: no mail either.
    expect(await runKeyAlert({ calendarId: B, reason: 'refused' })).toEqual({ outcome: 'started' });
    expect(await runMailer({ kind: 'key_alert', calendarId: B, reason: 'rate_limit' })).toEqual({ outcome: 'invalid_event' });
    expect(await runMailer({ kind: 'key_alert', calendarId: '0000000000000000000000000Z', reason: 'refused' })).toEqual({ outcome: 'no_calendar' });
    await new Promise((resolve) => setTimeout(resolve, 5000));
    for (const address of ADDRESSES) expect(await mailsTo(address)).toEqual([]);
    // The calendar is still there, with its appointments: nothing was closed.
    expect((await api('GET', calendarPath('/assistant', SECOND_CALENDAR), brunoToken)).status).toBe(200);
  });
});
