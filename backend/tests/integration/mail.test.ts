import { addDays, localDateOf, localTimeOf, MAIL_LIMITS, toInstant } from '@shared-calendar/shared';
import readXlsxFile from 'read-excel-file/node';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  DARIO,
  DARIO_PASSWORD,
  FIRST_CALENDAR,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  addressOf,
  api,
  createPerson,
  deleteMailItem,
  detailsOf,
  forgetMailsTo,
  getMailItem,
  putLink,
  putMailItem,
  removePersonIfPresent,
  runMailer,
  setLanguageOf,
  signIn,
  subOf,
  waitForMails,
  type FakeMail,
} from './setup';

// The e-mail journeys (docs/EMAIL_ARCHITECTURE.md sections 6 and 9.1), end to end through sam
// local: the mailer started through `npm run local:lambda`, by hand or by POST /mail/calendar, and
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
// The daily mail is run through `npm run local:lambda` with a fixed "now" in its event, which the
// local mailer honours (MAIL_ALLOW_NOW): on the eight dates before the journey's day, each test on
// dates of its own, so that the run's day mark never meets one of another test or of a run by hand
// today. The marks of those dates are removed straight in DynamoDB Local before and after, and the
// mail settings the block found are written back at its end.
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
  const list = await api('GET', `/calendars/${FIRST_CALENDAR.id}/users`, adminToken);
  expect(list.status).toBe(200);
  const users = list.body?.users as { userId: string; email: string; status: string; givenName?: string; familyName?: string }[];
  const user = users.find((u) => u.userId === bookerOfSecond && u.status === 'accepted');
  return user ? { 'E-mail': user.email, 'First name': user.givenName ?? null, 'Last name': user.familyName ?? null } : NOBODY;
}

// Removes what the journey made in the calendar, when it is there: the appointments of its type
// still booked are cancelled, then its extra windows and its type deleted. It looks from today to
// the end of the booking horizon, so that what a run interrupted on an earlier date left goes too.
async function removeFromCalendar(): Promise<void> {
  const from = localDateOf(new Date().toISOString(), zone);
  const to = addDays(from, 56);
  const list = await api('GET', `/calendar/appointments?from=${from}&to=${to}`, adminToken);
  expect(list.status).toBe(200);
  for (const a of (list.body?.appointments as Booked[]).filter((a) => a.typeName === TYPE)) {
    expect((await api('POST', `/calendar/appointments/${a.appointmentId}/cancel`, adminToken, {})).status).toBe(200);
  }
  // The view gives at most 31 days at a time: the horizon is read in two parts.
  const windows: { typeName: string; source?: string; sourceId?: string }[] = [];
  for (const [start, end] of [[from, addDays(from, 28)], [addDays(from, 29), to]] as const) {
    const view = await api('GET', `/calendar?from=${start}&to=${end}`, adminToken);
    expect(view.status).toBe(200);
    windows.push(...(view.body?.days as { windows: typeof windows }[]).flatMap((d) => d.windows));
  }
  for (const w of windows.filter((w) => w.typeName === TYPE && w.source === 'one_off')) {
    expect((await api('DELETE', `/calendar/windows/${w.sourceId}`, adminToken)).status).toBe(204);
  }
  const types = (await api('GET', '/calendar/types', adminToken)).body?.types as { typeId: string; name: string }[];
  for (const t of types.filter((t) => t.name === TYPE)) {
    expect((await api('DELETE', `/calendar/types/${t.typeId}`, adminToken)).status).toBe(204);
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
  const days = (await api('GET', `/calendar?from=${day}&to=${day}`, token)).body?.days as { slots: { start: string; typeId: string }[] }[];
  const slot = days[0]!.slots.filter((s) => s.typeId === typeId)[place]!;
  const res = await api('POST', '/calendar/appointments', token, { start: slot.start, note: MARK });
  expect(res.status).toBe(201);
  return res.body as unknown as Booked;
}

// A mail's one file, read back as rows of text: the headings first.
async function rowsOf(mail: FakeMail): Promise<(string | null)[][]> {
  expect(mail.attachments).toHaveLength(1);
  const sheets = await readXlsxFile(Buffer.from(mail.attachments[0]!.content, 'base64'));
  return sheets[0]!.data as (string | null)[][];
}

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
  const found = (await api('GET', '/calendar/settings', adminToken)).body!;
  zone = found.timeZone as string;
  const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = found;
  leftover = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
  expect((await api('PUT', '/calendar/settings', adminToken, SETTINGS)).status).toBe(200);
  day = addDays(localDateOf(new Date().toISOString(), zone), DAYS_AHEAD);
  await removeFromCalendar();

  const type = await api('POST', '/calendar/types', adminToken, { name: TYPE });
  expect(type.status).toBe(201);
  typeId = type.body?.typeId as string;
  const window = await api('POST', '/calendar/windows', adminToken, { date: day, start: '20:00', end: '23:00', typeId });
  expect(window.status).toBe(201);

  const bobToken = await newUser(BOB);
  bookerOfSecond = subOf(bobToken);
  const aliceBooked = await bookSlot(aliceToken, 0);
  const bobBooked = await bookSlot(bobToken, 0);
  const aliceCancelled = await bookSlot(aliceToken, 0);
  const cancel = await api('POST', `/calendar/appointments/${aliceCancelled.appointmentId}/cancel`, aliceToken, {});
  expect(cancel.status).toBe(200);
  booked = [aliceBooked, bobBooked, cancel.body as unknown as Booked];
});

afterAll(async () => {
  await removeFromCalendar();
  await removePersonIfPresent(BOB);
  if (leftover) expect((await api('PUT', '/calendar/settings', adminToken, leftover)).status).toBe(200);
});

// Explained in simple words in docs/journeys/backend/mail-mailer.md.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('the mailer run by hand (6.1, 6.3)', () => {
  const event = (kind: 'calendar' | 'mine', sub: string) => ({
    kind,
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
    expect(mail.subject).toMatch(/^Calendar, /);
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
    expect(mail!.subject).toMatch(/^Your appointments, /);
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
});

// Explained in simple words in docs/journeys/backend/mail-route.md.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('POST /mail/calendar (6.5, 9.1)', () => {
  let bobToken: string;
  let superuserToken: string;
  const ask = (token: string, body: unknown = { from: day, to: day }) => api('POST', '/mail/calendar', token, body);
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
    expect(mail!.subject).toMatch(/^Calendar, /);
    expect(journeyRows(await rowsOf(mail!))).toHaveLength(3);
  });

  it('the super-user: 202 queued, then the whole calendar too, in a mail to their own address', async () => {
    expect(await ask(superuserToken)).toEqual({ status: 202, body: { status: 'queued' } });

    const [mail, ...more] = await waitForMails(SUPERUSER, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([SUPERUSER]);
    expect(mail!.subject).toMatch(/^Calendar, /);
    expect(journeyRows(await rowsOf(mail!))).toHaveLength(3);
  });

  it('a User: 202 queued, then their own appointments only, here none: the new account booked nothing', async () => {
    expect(await ask(bobToken)).toEqual({ status: 202, body: { status: 'queued' } });

    const [mail] = await waitForMails(BOB_ADDRESS, 1);
    expect(mail!.to).toEqual([BOB_ADDRESS]);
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
  // The partition of the first calendar's daily marks in the table `mail`.
  const MARKS = `CAL#${FIRST_CALENDAR.id}#DAILY`;
  // The dates of this block: the eight before the journey's day, one or two per test.
  const dates = () => Array.from({ length: 8 }, (_, i) => addDays(day, i - 8));
  let found: { dailyEnabled: boolean; dailyHour: number };
  // The instant of a local date and whole hour, in the calendar's zone, as the timer's "now".
  const at = (date: string, hour: number, minutes = 0) =>
    new Date(Date.parse(toInstant(date, `${String(hour).padStart(2, '0')}:00`, zone)) + minutes * 60_000).toISOString();
  const runDaily = (date: string, hour: number) => runMailer({ kind: 'daily', now: at(date, hour) });
  const removeMarks = async () => {
    for (const date of dates()) await deleteMailItem(MARKS, date);
  };
  const putSettings = (body: unknown) => api('PUT', '/mail/settings', adminToken, body);
  // A file of a mail, read back as this run's rows: the date, the start, the person's e-mail
  // address and first name, the status.
  const fileRows = async (mail: FakeMail, file: number) => {
    const sheets = await readXlsxFile(Buffer.from(mail.attachments[file]!.content, 'base64'));
    return journeyRows(sheets[0]!.data as (string | null)[][]).map((r) => [r.Date, r.Start, r['E-mail'], r['First name'], r.Status]);
  };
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
    const res = await api('GET', '/mail/settings', adminToken);
    expect(res.status).toBe(200);
    found = res.body as typeof found;
    expect((await putSettings({ dailyEnabled: true, dailyHour: HOUR })).status).toBe(200);
    await removeMarks();
  });

  beforeEach(async () => {
    await forgetMailsTo(ADMIN);
  });

  afterAll(async () => {
    await removeMarks();
    expect((await putSettings(found)).status).toBe(200);
    await forgetMailsTo(ADMIN);
  });

  it('GET and PUT /mail/settings: the Administrator and the super-user read and save, a User is refused, a person with no link finds no calendar, an hour out of range is 400', async () => {
    const saved = { status: 200, body: { dailyEnabled: true, dailyHour: HOUR } };
    expect(await api('GET', '/mail/settings', adminToken)).toEqual(saved);
    const superuserToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    expect(await api('GET', '/mail/settings', superuserToken)).toEqual(saved);
    expect(await api('PUT', '/mail/settings', superuserToken, saved.body)).toEqual(saved);
    expect((await api('GET', '/mail/settings', aliceToken)).status).toBe(403);
    expect((await api('PUT', '/mail/settings', aliceToken, { dailyEnabled: false, dailyHour: HOUR })).status).toBe(403);
    // dario is a User of the second calendar only: nothing on this one, whatever the body.
    const darioToken = await signIn(DARIO, DARIO_PASSWORD);
    const notFound = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
    expect(await api('GET', '/mail/settings', darioToken)).toEqual(notFound);
    expect(await api('PUT', '/mail/settings', darioToken, { dailyEnabled: false, dailyHour: 24 })).toEqual(notFound);
    expect(await putSettings({ dailyEnabled: true, dailyHour: 24 })).toEqual({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: dailyHour' } });
    expect(await api('GET', '/mail/settings', adminToken)).toEqual({ status: 200, body: { dailyEnabled: true, dailyHour: HOUR } });
  });

  it("at the chosen hour: one mail to the Administrator's address with two files, the booked of the next 7 days and the backup of every status", async () => {
    // The journey's day is the last of the next 7 days.
    const date = addDays(day, -6);
    const result = await runDaily(date, HOUR);
    expect(result).toMatchObject({ outcome: 'sent', date, hour: HOUR, mailCount: 1 });
    expect(result).not.toHaveProperty('skipped');

    const [mail, ...more] = await waitForMails(ADMIN, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ADMIN]);
    expect(mail!.subject).toMatch(/^Calendar: next 7 days and backup, /);
    expect(mail!.attachments.map((a) => a.fileName)).toEqual([`calendar-next-7-days-${date}.xlsx`, expect.stringMatching(/^calendar-backup-from-\d{4}-\d{2}-01\.xlsx$/)]);
    const expected = await expectedRows();
    expect(await fileRows(mail!, 0)).toEqual(byStart([expected[0]!, expected[1]!]));
    expect(await fileRows(mail!, 1)).toEqual(byStart(expected));
    expect(await getMailItem(MARKS, date)).toMatchObject({ state: 'sent', startedAt: at(date, HOUR) });
  });

  it("a day whose next 7 days end before the journey's day: its rows only in the backup", async () => {
    const date = addDays(day, -7);
    expect(await runDaily(date, HOUR)).toMatchObject({ outcome: 'sent' });
    const [mail] = await waitForMails(ADMIN, 1);
    expect(await fileRows(mail!, 0)).toEqual([]);
    expect(await fileRows(mail!, 1)).toEqual(byStart(await expectedRows()));
  });

  it('the same hour twice sends once', async () => {
    const date = addDays(day, -5);
    expect(await runDaily(date, HOUR)).toMatchObject({ outcome: 'sent' });
    expect(await runDaily(date, HOUR)).toEqual({ outcome: 'already_sent', date, hour: HOUR });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await waitForMails(ADMIN, 0)).toHaveLength(1);
  });

  it('an earlier hour, a later hour with no mark, or the mail switched off, send none', async () => {
    const date = addDays(day, -4);
    expect(await runDaily(date, HOUR - 1)).toEqual({ outcome: 'not_the_hour', date, hour: HOUR - 1 });
    expect(await runDaily(date, HOUR + 1)).toEqual({ outcome: 'not_the_hour', date, hour: HOUR + 1 });
    expect((await putSettings({ dailyEnabled: false, dailyHour: HOUR })).status).toBe(200);
    try {
      expect(await runDaily(date, HOUR)).toEqual({ outcome: 'switched_off', date, hour: HOUR });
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
    expect(await runDaily(first, HOUR)).toMatchObject({ outcome: 'sent', date: first, hour: HOUR });
    expect(await runDaily(second, HOUR + 2)).toMatchObject({ outcome: 'sent', date: second, hour: HOUR + 2 });
    expect(await waitForMails(ADMIN, 2)).toHaveLength(2);
    expect(await getMailItem(MARKS, second)).toMatchObject({ state: 'sent', startedAt: at(second, HOUR + 2) });
  });

  it('a mark sending younger than 10 minutes is not taken; older, at a later hour, it is', async () => {
    const date = addDays(day, -1);
    await putMailItem({ PK: MARKS, SK: date, state: 'sending', startedAt: at(date, HOUR, -5) });
    expect(await runDaily(date, HOUR)).toEqual({ outcome: 'in_progress', date, hour: HOUR });
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect(await runDaily(date, HOUR + 1)).toMatchObject({ outcome: 'sent', hour: HOUR + 1 });
    expect(await waitForMails(ADMIN, 1)).toHaveLength(1);
  });

  it("while the Administrator's link is not accepted: no_recipient, no mail, and the day's mark finished, so a later run sends none either", async () => {
    const date = addDays(day, -8);
    const administrator = subOf(adminToken);
    await putLink(FIRST_CALENDAR.id, administrator, { role: 'admin', state: 'pending' });
    try {
      expect(await runDaily(date, HOUR)).toEqual({ outcome: 'no_recipient', date, hour: HOUR, mailCount: 0 });
    } finally {
      // The link as the seed wrote it.
      await putLink(FIRST_CALENDAR.id, administrator, { role: 'admin' });
    }
    expect(await getMailItem(MARKS, date)).toMatchObject({ state: 'sent', startedAt: at(date, HOUR), sesMessageIds: [] });
    // The Administrator is linked again, and the day is done: the mail of that day is not sent late.
    expect(await runDaily(date, HOUR + 1)).toEqual({ outcome: 'already_sent', date, hour: HOUR + 1 });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await waitForMails(ADMIN, 0)).toEqual([]);
    expect((await api('GET', '/mail/settings', adminToken)).status).toBe(200);
  });
});
