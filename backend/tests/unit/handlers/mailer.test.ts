import { AdminGetUserCommand, CognitoIdentityProviderClient, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import readXlsxFile from 'read-excel-file/node';
import { storedItem } from './appointmentFixtures';
import { account, calendarItem, INTERIM, linkItems } from './personFixtures';

type Handler = typeof import('../../../src/handlers/mailer').handler;
let handler: Handler;

// The mailer, kinds `calendar` and `mine` (docs/EMAIL_ARCHITECTURE.md sections 6.1, 6.3 and 16).
// Alice's appointment of the fixtures, 2026-11-16 09:00–10:00 local, and bob's, cancelled. The
// calendar's Administrator is `sub-admin`; alice is a User of it, carol is invited and has not
// accepted, and bob is not linked to it (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2). The
// event names the calendar whose appointments the mail holds: the calendar of these fixtures unless
// a test says otherwise.
const ddb = mockClient(DynamoDBDocumentClient);
const cognito = mockClient(CognitoIdentityProviderClient);
const ses = mockClient(SESv2Client);

const MINE = { kind: 'mine', calendarId: INTERIM, sub: 'sub-alice', role: 'user', from: '2026-11-16', to: '2026-11-22', requestId: 'req-route' };
const CALENDAR = { ...MINE, kind: 'calendar', sub: 'sub-admin', role: 'admin' };
const ADMIN_LINK = { PK: `CAL#${INTERIM}#LINK`, SK: 'sub-admin' };
const ALICE_APPT = storedItem();
const BOB_APPT = storedItem({ SK: '2026-11-16T10:00:00.000Z#BOB', userId: 'sub-bob', start: '2026-11-16T10:00:00.000Z', end: '2026-11-16T11:00:00.000Z', status: 'cancelled', cancelReason: 'cancelled', note: null });

let output: string[];
const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const notFound = () => new UserNotFoundException({ message: 'User does not exist.', $metadata: {} });
// One account of the mocked Cognito, read by its identifier.
const person = (id: string, email: string, givenName: string, familyName: string, locale?: string) =>
  void cognito.on(AdminGetUserCommand, { Username: id }).resolves(account(id, email, { givenName, familyName, locale }));
const admin = (locale?: string) => person('sub-admin', 'ada@example.com', 'Ada', 'Admin', locale);
const alice = (locale?: string) => person('sub-alice', 'alice@example.com', 'Alice', 'Liddell', locale);
const accountReads = () => cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input.Username);
// The partition of every item the run read in the table, a read by key or a listing, in order.
const partitionsRead = () => [
  ...ddb.commandCalls(GetCommand).map((call) => String((call.args[0].input.Key as { PK: string }).PK)),
  ...ddb.commandCalls(QueryCommand).map((call) => String(call.args[0].input.ExpressionAttributeValues![':pk'])),
];
const sent = () => ses.commandCalls(SendEmailCommand)[0]!.args[0].input;
const rowsOfSent = async () => (await readXlsxFile(Buffer.from(sent().Content!.Simple!.Attachments![0]!.RawContent!)))[0]!.data;

beforeEach(async () => {
  ddb.reset();
  cognito.reset();
  ses.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(QueryCommand).resolves({ Items: [] });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#TYPE' } }).resolves({ Items: [{ PK: 'CAL#00000000000000000000000000#TYPE', SK: ALICE_APPT.typeId, name: 'Studio', nameKey: 'studio' }] });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({ Items: [ALICE_APPT, BOB_APPT] });
  ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: INTERIM } }).resolves({ Item: calendarItem(INTERIM, 'Studio', 'sub-admin') });
  ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(INTERIM, 'sub-admin', 'admin', 'accepted')[0] });
  ddb
    .on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${INTERIM}#LINK` } })
    .resolves({ Items: [linkItems(INTERIM, 'sub-admin', 'admin', 'accepted')[0]!, linkItems(INTERIM, 'sub-alice', 'user', 'accepted')[0]!, linkItems(INTERIM, 'sub-carol', 'user', 'pending')[0]!] });
  cognito.on(AdminGetUserCommand).rejects(notFound());
  admin();
  alice();
  person('sub-carol', 'carol@example.com', 'Carol', 'Neri');
  ses.on(SendEmailCommand).resolves({ MessageId: 'ses-1' });
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('USER_POOL_ID', 'eu-west-1_TEST');
  vi.stubEnv('MAIL_FROM', 'Shared calendar <noreply@example.com>');
  vi.stubEnv('MAIL_REPLY_TO', 'replies@example.com');
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  vi.resetModules();
  handler = (await import('../../../src/handlers/mailer')).handler;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('mailer handler', () => {
  it("mine: a User's own appointments, every status, to the address read in Cognito, listed and attached", async () => {
    await expect(handler(MINE, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', appointmentCount: 1 });

    expect(cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input)).toEqual([{ UserPoolId: 'eu-west-1_TEST', Username: 'sub-alice' }]);
    const mail = sent();
    expect(mail.Destination).toEqual({ ToAddresses: ['alice@example.com'] });
    expect(mail.Content!.Simple!.Subject!.Data).toBe('Your appointments, Mon 16 Nov 2026 to Sun 22 Nov 2026');
    expect(mail.Content!.Simple!.Body!.Text!.Data).toContain('- Mon 16 Nov 2026, 09:00–10:00, Studio, booked');
    expect(mail.Content!.Simple!.Attachments![0]!.FileName).toBe('my-appointments-2026-11-16-to-2026-11-22.xlsx');
    const rows = await rowsOfSent();
    // A User's file names nobody: no column of the person, the status right after the type.
    expect(rows[0]).toEqual(['Date', 'Start', 'End', 'Type', 'Status', 'Cancelled because', 'Note', 'Booked at']);
    expect(rows.slice(1).map((r) => [r[3], r[4]])).toEqual([['Studio', 'booked']]);
    expect(JSON.stringify(rows)).not.toContain('alice');
  });

  it('calendar: every appointment of the range with the address and the names of the calendar\'s Users, empty for a person not among them, to the Administrator who asked', async () => {
    await expect(handler(CALENDAR)).resolves.toEqual({ outcome: 'sent', appointmentCount: 2 });

    expect(sent().Content!.Simple!.Subject!.Data).toBe('Calendar, Mon 16 Nov 2026 to Sun 22 Nov 2026');
    expect(sent().Content!.Simple!.Attachments![0]!.FileName).toBe('calendar-2026-11-16-to-2026-11-22.xlsx');
    const rows = await rowsOfSent();
    expect(rows[0]!.slice(4, 8)).toEqual(['E-mail', 'First name', 'Last name', 'Status']);
    expect(rows.slice(1).map((r) => [r[4], r[5], r[6], r[7]])).toEqual([
      ['alice@example.com', 'Alice', 'Liddell', 'booked'],
      [null, null, null, 'cancelled'],
    ]);
    expect(sent().Destination).toEqual({ ToAddresses: ['ada@example.com'] });
    // The recipient, then the accepted Users of the calendar, each once: nobody who has not accepted.
    expect(accountReads()).toEqual(['sub-admin', 'sub-alice']);
    const appt = ddb.commandCalls(QueryCommand).map((c) => c.args[0].input).find((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT')!;
    expect(appt.ExpressionAttributeValues).toMatchObject({ ':from': '2026-11-15T23:00:00.000Z', ':to': '2026-11-22T23:00:00.000Z' });
  });

  it('writes one log line with the kind, the calendar, the identifier, the range, the count and the message id, no address, no name, no text', async () => {
    await handler(CALENDAR, { awsRequestId: 'inv-1' });

    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', requestId: 'req-route', invocationId: 'inv-1', kind: 'calendar', calendarId: INTERIM, userId: 'sub-admin', role: 'admin', from: '2026-11-16', to: '2026-11-22', appointmentCount: 2, sesMessageId: 'ses-1', outcome: 'sent' }),
    ]);
    const all = output.join('');
    for (const secret of ['ada@example.com', 'alice@example.com', 'Ada', 'Liddell', 'username', 'private note', 'Calendar, Mon']) expect(all).not.toContain(secret);
  });

  // The recipient's language, else the installation's (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).
  describe('the language of the mail', () => {
    const subject = () => sent().Content!.Simple!.Subject!.Data;
    const fileName = () => sent().Content!.Simple!.Attachments![0]!.FileName;

    it('an Italian recipient: the mail, its list, its file and the file\'s name in Italian; the code in the log line', async () => {
      alice('it');
      await handler(MINE, { awsRequestId: 'inv-1' });
      expect(subject()).toBe('I suoi appuntamenti, dal lun 16 nov 2026 al dom 22 nov 2026');
      expect(sent().Content!.Simple!.Body!.Text!.Data).toContain('- lun 16 nov 2026, 09:00–10:00, Studio, prenotato');
      expect(sent().Content!.Simple!.Body!.Html!.Data).toMatch(/^<div lang="it">/);
      expect(fileName()).toBe('miei-appuntamenti-dal-2026-11-16-al-2026-11-22.xlsx');
      expect((await rowsOfSent())[0]![0]).toBe('Data');
      expect(logLines()[0]).toMatchObject({ language: 'it', outcome: 'sent' });
    });

    it.each([
      ['none', undefined],
      ['a word that is not a language of the calendar', 'fr'],
    ])('a recipient with %s: the installation\'s language, English when it is unset', async (_case, locale) => {
      admin(locale);
      await handler(CALENDAR);
      expect([subject(), fileName()]).toEqual(['Calendar, Mon 16 Nov 2026 to Sun 22 Nov 2026', 'calendar-2026-11-16-to-2026-11-22.xlsx']);
    });

    it('DEFAULT_LANGUAGE at it: a recipient with none gets Italian; one with English keeps it', async () => {
      vi.stubEnv('DEFAULT_LANGUAGE', 'it');
      await handler(CALENDAR);
      expect([subject(), fileName()]).toEqual(['Calendario, dal lun 16 nov 2026 al dom 22 nov 2026', 'calendario-dal-2026-11-16-al-2026-11-22.xlsx']);
      ses.resetHistory();
      admin('en');
      await handler(CALENDAR);
      expect(subject()).toBe('Calendar, Mon 16 Nov 2026 to Sun 22 Nov 2026');
    });
  });

  it('an event that is not one sends nothing and logs only the paths of what is wrong', async () => {
    await expect(handler({ ...MINE, email: 'someone@example.com' })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ ...MINE, kind: 'calendar' })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler(null)).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ ...MINE, username: 'alice' })).resolves.toEqual({ outcome: 'invalid_event' });

    expect(ses.calls()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', requestId: 'unknown', invocationId: 'unknown', outcome: 'invalid_event', problems: ['email'] });
    expect(logLines()[2]).toMatchObject({ problems: ['(root)'] });
    expect(logLines()[3]).toMatchObject({ problems: ['username'] });
    expect(output.join('')).not.toContain('someone@example.com');
  });

  it.each([
    ['mine', MINE],
    ['calendar', CALENDAR],
  ])('%s: an event that names no calendar, or one that is no identifier of a calendar, is not an event: nothing read, nothing sent', async (_kind, event) => {
    const without = Object.fromEntries(Object.entries(event).filter(([field]) => field !== 'calendarId'));
    await expect(handler(without)).resolves.toEqual({ outcome: 'invalid_event' });
    for (const wrong of ['', 'studio', INTERIM.slice(1), `${INTERIM}0`, 7, null]) await expect(handler({ ...event, calendarId: wrong })).resolves.toEqual({ outcome: 'invalid_event' });

    expect([...ddb.calls(), ...cognito.calls(), ...ses.calls()]).toHaveLength(0);
    expect(logLines()).toHaveLength(7);
    for (const line of logLines()) {
      expect(line).toMatchObject({ level: 'error', requestId: 'unknown', outcome: 'invalid_event', problems: ['calendarId'] });
      expect(line).not.toHaveProperty('calendarId');
    }
    expect(output.join('')).not.toContain('studio');
  });

  // A second calendar beside the one of the fixtures: bea is its Administrator, dora and alice its
  // Users. Dora holds 2026-11-17 10:00–11:00 local there and alice 2026-11-18 15:00–16:00, at a
  // type with the identifier of the first calendar's Studio and another name. The first calendar
  // keeps alice's and bob's appointments of 2026-11-16 in the same range.
  describe('a mail for one calendar of two', () => {
    const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
    const IN_B = { ...MINE, calendarId: B };
    const DORA_APPT = storedItem({ PK: `CAL#${B}#APPT`, SK: '2026-11-17T09:00:00.000Z#DORA', userId: 'sub-dora', start: '2026-11-17T09:00:00.000Z', end: '2026-11-17T10:00:00.000Z', date: '2026-11-17', note: 'note of dora' });
    const ALICE_IN_B = storedItem({ PK: `CAL#${B}#APPT`, SK: '2026-11-18T14:00:00.000Z#ALICEB', start: '2026-11-18T14:00:00.000Z', end: '2026-11-18T15:00:00.000Z', date: '2026-11-18', note: 'note of the second calendar' });

    beforeEach(() => {
      ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#TYPE` } }).resolves({ Items: [{ PK: `CAL#${B}#TYPE`, SK: ALICE_APPT.typeId, name: 'Sala', nameKey: 'sala' }] });
      ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#APPT` } }).resolves({ Items: [DORA_APPT, ALICE_IN_B] });
      ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: B } }).resolves({ Item: calendarItem(B, 'Other', 'sub-bea') });
      ddb
        .on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#LINK` } })
        .resolves({ Items: [linkItems(B, 'sub-alice', 'user', 'accepted')[0]!, linkItems(B, 'sub-bea', 'admin', 'accepted')[0]!, linkItems(B, 'sub-dora', 'user', 'accepted')[0]!] });
      person('sub-bea', 'bea@example.com', 'Bea', 'Bianchi');
      person('sub-dora', 'dora@example.com', 'Dora', 'Verdi');
    });

    it('calendar: the appointments, the type names and the Users of the calendar the event names, read in its partitions alone; nothing of the other calendar', async () => {
      await expect(handler({ ...IN_B, kind: 'calendar', sub: 'sub-bea', role: 'admin' }, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', appointmentCount: 2 });

      expect(sent().Destination).toEqual({ ToAddresses: ['bea@example.com'] });
      const rows = await rowsOfSent();
      expect(rows.slice(1).map((r) => [r[0], r[1], r[3], r[4], r[5], r[6], r[7]])).toEqual([
        ['2026-11-17', '10:00', 'Sala', 'dora@example.com', 'Dora', 'Verdi', 'booked'],
        ['2026-11-18', '15:00', 'Sala', 'alice@example.com', 'Alice', 'Liddell', 'booked'],
      ]);
      // Nothing of the first calendar: not its day, its type's name, its cancelled appointment or its note.
      const file = JSON.stringify(rows);
      for (const other of ['2026-11-16', 'Studio', 'cancelled', 'private note']) expect(file).not.toContain(other);
      expect(sent().Content!.Simple!.Body!.Text!.Data).toContain('2 appointments');

      expect(new Set(partitionsRead())).toEqual(new Set([`CAL#${B}#SETTINGS`, `CAL#${B}#APPT`, `CAL#${B}#TYPE`, `CAL#${B}#LINK`]));
      // The recipient, then the accepted Users of that calendar: nobody of the other one alone.
      expect(accountReads()).toEqual(['sub-bea', 'sub-alice', 'sub-dora']);
      expect(logLines()).toEqual([expect.objectContaining({ kind: 'calendar', calendarId: B, userId: 'sub-bea', appointmentCount: 2, outcome: 'sent' })]);
    });

    it('calendar: the same range asked for the first calendar holds its two appointments and none of the second', async () => {
      await expect(handler(CALENDAR)).resolves.toEqual({ outcome: 'sent', appointmentCount: 2 });

      const rows = await rowsOfSent();
      expect(rows.slice(1).map((r) => [r[0], r[3], r[4], r[7]])).toEqual([
        ['2026-11-16', 'Studio', 'alice@example.com', 'booked'],
        ['2026-11-16', 'Studio', null, 'cancelled'],
      ]);
      for (const other of ['2026-11-17', '2026-11-18', 'Sala', 'dora', 'Dora', 'note of']) expect(JSON.stringify(rows)).not.toContain(other);
      expect(new Set(partitionsRead())).toEqual(new Set([`CAL#${INTERIM}#SETTINGS`, `CAL#${INTERIM}#APPT`, `CAL#${INTERIM}#TYPE`, `CAL#${INTERIM}#LINK`]));
      expect(accountReads()).toEqual(['sub-admin', 'sub-alice']);
    });

    it("mine: a User of both calendars gets their appointment of the calendar the event names, read in its partitions alone; not theirs of the other, nor anybody else's", async () => {
      await expect(handler(IN_B, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', appointmentCount: 1 });

      const text = sent().Content!.Simple!.Body!.Text!.Data!;
      expect(text).toContain('- Wed 18 Nov 2026, 15:00–16:00, Sala, booked');
      for (const other of ['- Mon 16 Nov', '17 Nov', 'Studio']) expect(text).not.toContain(other);
      const rows = await rowsOfSent();
      expect(rows.slice(1).map((r) => [r[0], r[1], r[3], r[4], r[6]])).toEqual([['2026-11-18', '15:00', 'Sala', 'booked', 'note of the second calendar']]);
      for (const other of ['2026-11-16', '2026-11-17', 'Studio', 'private note', 'note of dora']) expect(JSON.stringify(rows)).not.toContain(other);

      expect(new Set(partitionsRead())).toEqual(new Set([`CAL#${B}#SETTINGS`, `CAL#${B}#APPT`, `CAL#${B}#TYPE`]));
      expect(accountReads()).toEqual(['sub-alice']);
      expect(logLines()).toEqual([expect.objectContaining({ kind: 'mine', calendarId: B, userId: 'sub-alice', appointmentCount: 1, outcome: 'sent' })]);
    });

    it('mine: the same range asked for the first calendar holds the appointment of the first alone', async () => {
      await expect(handler(MINE)).resolves.toEqual({ outcome: 'sent', appointmentCount: 1 });

      const text = sent().Content!.Simple!.Body!.Text!.Data!;
      expect(text).toContain('- Mon 16 Nov 2026, 09:00–10:00, Studio, booked');
      for (const other of ['18 Nov', 'Sala']) expect(text).not.toContain(other);
      expect(new Set(partitionsRead())).toEqual(new Set([`CAL#${INTERIM}#SETTINGS`, `CAL#${INTERIM}#APPT`, `CAL#${INTERIM}#TYPE`]));
    });
  });

  it('an account deleted since the request is a logged failure, not a mail, and not tried again', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).rejects(notFound());
    await expect(handler(MINE)).resolves.toEqual({ outcome: 'user_not_found' });
    expect(ses.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'user_not_found', calendarId: INTERIM, userId: 'sub-alice' });
  });

  it('an account without an address is a broken directory: thrown, with nothing sent', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).resolves({ UserAttributes: [{ Name: 'sub', Value: 'sub-alice' }] });
    await expect(handler(MINE)).rejects.toThrow('The mail was not sent: Error');
    expect(ses.calls()).toHaveLength(0);
  });

  it("any other failure is thrown, for Lambda's retries, carrying and logging the error's name only", async () => {
    ses.on(SendEmailCommand).rejects(Object.assign(new Error('Email address is not verified: alice@example.com'), { name: 'MessageRejected' }));

    await expect(handler(MINE)).rejects.toThrow(new Error('The mail was not sent: MessageRejected'));

    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: 'MessageRejected', requestId: 'req-route', calendarId: INTERIM });
    expect(output.join('')).not.toContain('example.com');
  });

  it('a failure without a name, and a broken time zone, are thrown too', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).rejects('just a text');
    await expect(handler(MINE)).rejects.toThrow('The mail was not sent: Error');
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).callsFake(() => Promise.reject(null));
    await expect(handler(MINE)).rejects.toThrow('The mail was not sent: Error');

    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    vi.resetModules();
    const broken = (await import('../../../src/handlers/mailer')).handler;
    await expect(broken(MINE)).rejects.toThrow('The mail was not sent: CalendarConfigError');
  });
});

// The mailer's invitation, to a person who has an account (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 5.1 and 5.5).
describe('mailer handler, the invitation', () => {
  const PAGE = 'https://calendar.example.com';
  const INVITATION = { kind: 'invitation', sub: 'sub-alice', requestId: 'req-route' };

  beforeEach(() => {
    vi.stubEnv('PAGE_ADDRESS', PAGE);
  });

  it("one mail to the person's own address, read in Cognito: an invitation is waiting, and the page; no file, no calendar read", async () => {
    await expect(handler(INVITATION, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent' });

    expect(accountReads()).toEqual(['sub-alice']);
    const mail = sent();
    expect(mail.Destination).toEqual({ ToAddresses: ['alice@example.com'] });
    expect(mail.Content!.Simple!.Subject!.Data).toBe('An invitation is waiting for you');
    expect(mail.Content!.Simple!.Body!.Text!.Data).toContain(`Hello, you have been invited to a calendar. Sign in at ${PAGE} to accept or decline.`);
    expect(mail.Content!.Simple!.Body!.Html!.Data).toMatch(/^<div lang="en">/);
    expect(mail.Content!.Simple!.Attachments).toEqual([]);
    expect(ses.commandCalls(SendEmailCommand)).toHaveLength(1);
    expect(ddb.calls()).toHaveLength(0);
  });

  it("in the person's own language, else the installation's", async () => {
    alice('it');
    await handler(INVITATION);
    expect(sent().Content!.Simple!.Subject!.Data).toBe('Un invito la sta aspettando');
    expect(sent().Content!.Simple!.Body!.Html!.Data).toMatch(/^<div lang="it">/);

    ses.resetHistory();
    alice();
    vi.stubEnv('DEFAULT_LANGUAGE', 'it');
    await handler(INVITATION);
    expect(sent().Content!.Simple!.Subject!.Data).toBe('Un invito la sta aspettando');
  });

  it('writes one log line with the kind, the identifier, the language and the message id, no address and no text', async () => {
    await handler(INVITATION, { awsRequestId: 'inv-1' });
    expect(logLines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-route', invocationId: 'inv-1', kind: 'invitation', userId: 'sub-alice', language: 'en', sesMessageId: 'ses-1', outcome: 'sent', durationMs: expect.any(Number) },
    ]);
    for (const secret of ['example.com', 'Alice', 'Liddell', 'waiting']) expect(output.join('')).not.toContain(secret);
  });

  it('an event that is not one sends nothing and logs only the paths of what is wrong', async () => {
    await expect(handler({ ...INVITATION, email: 'someone@example.com' })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'invitation', sub: 'sub-alice' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(ses.calls()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', requestId: 'unknown', invocationId: 'unknown', kind: 'invitation', outcome: 'invalid_event', problems: ['email'] });
    expect(logLines()[1]).toMatchObject({ problems: ['requestId'] });
    expect(output.join('')).not.toContain('someone@example.com');
  });

  it('an account deleted since the invitation is a logged failure, not a mail, and not tried again', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).rejects(notFound());
    await expect(handler(INVITATION)).resolves.toEqual({ outcome: 'user_not_found' });
    expect(ses.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', kind: 'invitation', outcome: 'user_not_found', userId: 'sub-alice' });
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('PAGE_ADDRESS %s is an error: thrown, with no account read and nothing sent', async (_case, value) => {
    if (value === undefined) delete process.env.PAGE_ADDRESS;
    else vi.stubEnv('PAGE_ADDRESS', value);
    await expect(handler(INVITATION)).rejects.toThrow(new Error('The invitation was not sent: MailerSetupError'));
    expect(cognito.calls()).toHaveLength(0);
    expect(ses.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', kind: 'invitation', outcome: 'error', reason: 'MailerSetupError', requestId: 'req-route' });
  });

  it("any other failure is thrown, for Lambda's retries, carrying and logging the error's name only", async () => {
    ses.on(SendEmailCommand).rejects(Object.assign(new Error('Email address is not verified: alice@example.com'), { name: 'MessageRejected' }));
    await expect(handler(INVITATION)).rejects.toThrow(new Error('The invitation was not sent: MessageRejected'));
    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: 'MessageRejected', userId: 'sub-alice' });
    expect(output.join('')).not.toContain('example.com');
  });
});

// The daily mail (docs/EMAIL_ARCHITECTURE.md sections 6.2 and 6.3), to the calendar's Administrator
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2). "Now" is 07:00 in Rome on Monday 16 November
// 2026, the default hour: alice's appointment of that day is in the next 7 days, bob's cancelled
// one and carol's of 20 December only in the backup, from 1 October.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('mailer handler, the daily mail (6.2, 6.3)', () => {
  const AT_SEVEN = '2026-11-16T06:00:00.000Z';
  const DAILY = { kind: 'daily', now: AT_SEVEN };
  const CAROL_APPT = storedItem({ SK: '2026-12-20T09:00:00.000Z#CAROL', userId: 'sub-carol', date: '2026-12-20', start: '2026-12-20T09:00:00.000Z', end: '2026-12-20T10:00:00.000Z' });
  const conditionFailed = () => new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
  const mails = () => ses.commandCalls(SendEmailCommand).map((c) => c.args[0].input);
  const fileRows = async (mail: number, file: number) => (await readXlsxFile(Buffer.from(mails()[mail]!.Content!.Simple!.Attachments![file]!.RawContent!)))[0]!.data;
  const finish = () => ddb.commandCalls(UpdateCommand).map((c) => c.args[0].input);

  beforeEach(() => {
    vi.stubEnv('MAIL_STAGE', 'on');
    vi.stubEnv('MAIL_TABLE', 'mail');
    vi.stubEnv('MAIL_ALLOW_NOW', 'true');
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({ Items: [ALICE_APPT, BOB_APPT, CAROL_APPT] });
    ddb.on(GetCommand, { TableName: 'mail' }).resolves({});
    ddb.on(PutCommand).resolves({});
    ddb.on(UpdateCommand).resolves({});
  });

  it('at the chosen hour: the mark taken, one mail with the two files to the calendar\'s Administrator, the mark sent', async () => {
    await expect(handler(DAILY, { awsRequestId: 'inv-9' })).resolves.toEqual({
      outcome: 'sent', date: '2026-11-16', hour: 7, mailCount: 1, appointmentCount: 1, backupCount: 3,
    });

    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.Item).toMatchObject({ PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-16', state: 'sending', startedAt: AT_SEVEN });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.ConditionExpression).toMatch(/^attribute_not_exists\(PK\) OR /);
    const appt = ddb.commandCalls(QueryCommand).map((c) => c.args[0].input).find((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT')!;
    expect(appt.ExpressionAttributeValues).toMatchObject({ ':from': '2026-09-30T22:00:00.000Z', ':to': '2027-11-17T23:00:00.000Z' });

    expect(mails()).toHaveLength(1);
    const mail = mails()[0]!;
    expect(mail.Destination).toEqual({ ToAddresses: ['ada@example.com'] });
    expect(mail.Content!.Simple!.Subject!.Data).toBe('Calendar: next 7 days and backup, Mon 16 Nov 2026');
    expect(mail.Content!.Simple!.Body!.Text!.Data).toContain('The backup covers every appointment from Thu 1 Oct 2026 onwards.');
    expect(mail.Content!.Simple!.Attachments!.map((a) => a.FileName)).toEqual(['calendar-next-7-days-2026-11-16.xlsx', 'calendar-backup-from-2026-10-01.xlsx']);
    expect((await fileRows(0, 0)).slice(1).map((r) => [r[0], r[4], r[5], r[7]])).toEqual([['2026-11-16', 'alice@example.com', 'Alice', 'booked']]);
    expect((await fileRows(0, 1)).slice(1).map((r) => [r[0], r[4], r[7]])).toEqual([
      ['2026-11-16', 'alice@example.com', 'booked'],
      ['2026-11-16', null, 'cancelled'],
      ['2026-12-20', null, 'booked'],
    ]);

    expect(finish()).toEqual([
      expect.objectContaining({
        Key: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-16' },
        ExpressionAttributeValues: expect.objectContaining({ ':state': 'sent', ':startedAt': AT_SEVEN, ':ids': ['ses-1'], ':count': 1, ':backup': 3 }),
      }),
    ]);
  });

  it('the Administrator alone is written to, at the address read in Cognito by the identifier the calendar holds', async () => {
    await handler(DAILY);
    expect(mails().map((m) => m.Destination)).toEqual([{ ToAddresses: ['ada@example.com'] }]);
    expect(ddb.commandCalls(GetCommand).map((c) => c.args[0].input.Key)).toEqual(expect.arrayContaining([{ PK: 'CALENDARS', SK: INTERIM }, ADMIN_LINK]));
    // The recipient, then the accepted Users of the calendar for the names of the files.
    expect(accountReads()).toEqual(['sub-admin', 'sub-alice']);
  });

  // The Administrator's own language (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).
  it('an Italian Administrator: the mail and its two files in Italian, the code in the log line', async () => {
    admin('it');
    await expect(handler(DAILY)).resolves.toMatchObject({ outcome: 'sent', mailCount: 1 });
    expect(mails().map((m) => [m.Destination!.ToAddresses![0], m.Content!.Simple!.Subject!.Data, m.Content!.Simple!.Attachments!.map((a) => a.FileName)])).toEqual([
      ['ada@example.com', 'Calendario: prossimi 7 giorni e copia di sicurezza, lun 16 nov 2026', ['calendario-prossimi-7-giorni-2026-11-16.xlsx', 'calendario-copia-dal-2026-10-01.xlsx']],
    ]);
    expect(mails()[0]!.Content!.Simple!.Body!.Text!.Data).toContain("Nei prossimi 7 giorni c'è 1 appuntamento.");
    expect((await fileRows(0, 1)).slice(1).map((r) => [r[4], r[7]])).toEqual([['alice@example.com', 'prenotato'], [null, 'annullato'], [null, 'prenotato']]);
    expect((await fileRows(0, 1))[0]!.slice(4, 7)).toEqual(['E-mail', 'Nome', 'Cognome']);
    expect(logLines()[0]).toMatchObject({ language: 'it' });
  });

  it('DEFAULT_LANGUAGE at it: an Administrator with no language gets the daily mail in Italian', async () => {
    vi.stubEnv('DEFAULT_LANGUAGE', 'it');
    await handler(DAILY);
    expect(mails()[0]!.Content!.Simple!.Attachments!.map((a) => a.FileName)).toEqual(['calendario-prossimi-7-giorni-2026-11-16.xlsx', 'calendario-copia-dal-2026-10-01.xlsx']);
  });

  it('writes one log line: the outcome, the calendar, the date, the hour, the Administrator\'s identifier, the mail sent, the counts; no address, no name', async () => {
    await handler(DAILY, { awsRequestId: 'inv-9' });
    expect(logLines()).toEqual([
      expect.objectContaining({
        level: 'info', requestId: 'inv-9', invocationId: 'inv-9', kind: 'daily', calendarId: INTERIM, outcome: 'sent', date: '2026-11-16', hour: 7,
        userId: 'sub-admin', language: 'en', mailCount: 1, appointmentCount: 1, backupCount: 3, sesMessageIds: ['ses-1'],
      }),
    ]);
    for (const secret of ['example.com', 'Alice', 'Liddell', 'Ada', 'Studio"', 'Calendar: next']) expect(output.join('')).not.toContain(secret);
  });

  it('a later hour of the same day: only a mark to take again lets the run go on', async () => {
    const atNine = { kind: 'daily', now: '2026-11-16T08:00:00.000Z' };
    ddb.on(PutCommand).rejects(conditionFailed());
    await expect(handler(atNine)).resolves.toEqual({ outcome: 'not_the_hour', date: '2026-11-16', hour: 9 });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.ConditionExpression).not.toMatch(/attribute_not_exists/);

    ddb.on(PutCommand).resolves({});
    await expect(handler(atNine)).resolves.toMatchObject({ outcome: 'sent', hour: 9 });
  });

  it.each([
    ['sent', 'already_sent'],
    ['sending', 'in_progress'],
  ])('a mark %s at the chosen hour stops the run: %s, nothing sent', async (state, outcome) => {
    ddb.on(PutCommand).rejects(conditionFailed());
    ddb.on(GetCommand, { TableName: 'mail', Key: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-16' } }).resolves({ Item: { state } });
    await expect(handler(DAILY)).resolves.toEqual({ outcome, date: '2026-11-16', hour: 7 });
    expect(mails()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
  });

  it('an earlier hour, or the mail switched off, stops before the mark', async () => {
    await expect(handler({ kind: 'daily', now: '2026-11-16T05:00:00.000Z' })).resolves.toEqual({ outcome: 'not_the_hour', date: '2026-11-16', hour: 6 });
    ddb.on(GetCommand, { TableName: 'mail', Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({ Item: { dailyEnabled: false, dailyHour: 7 } });
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'switched_off', date: '2026-11-16', hour: 7 });
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
    expect(mails()).toHaveLength(0);
  });

  it('the hour is read in the calendar\'s zone, and the chosen hour in the settings', async () => {
    ddb.on(GetCommand, { TableName: 'mail', Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({ Item: { dailyEnabled: true, dailyHour: 0 } });
    // 23:00 UTC on 15 November is midnight of the 16th in Rome.
    await expect(handler({ kind: 'daily', now: '2026-11-15T23:00:00.000Z' })).resolves.toMatchObject({ outcome: 'sent', date: '2026-11-16', hour: 0 });
  });

  it('January\'s backup starts on 1 December of the year before', async () => {
    await expect(handler({ kind: 'daily', now: '2027-01-05T06:00:00.000Z' })).resolves.toMatchObject({ outcome: 'sent' });
    expect(mails()[0]!.Content!.Simple!.Attachments![1]!.FileName).toBe('calendar-backup-from-2026-12-01.xlsx');
  });

  it.each([
    ['has not accepted', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(INTERIM, 'sub-admin', 'admin', 'pending')[0] })],
    ['has declined', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(INTERIM, 'sub-admin', 'admin', 'declined')[0] })],
    ['has no link', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({})],
    ['has no account any more', () => void cognito.on(AdminGetUserCommand, { Username: 'sub-admin' }).rejects(notFound())],
  ])('a calendar whose Administrator %s gets no mail: an outcome, not an error, the mark sent with no mail', async (_case, arrange) => {
    arrange();
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'no_recipient', date: '2026-11-16', hour: 7, mailCount: 0 });
    expect(mails()).toHaveLength(0);
    expect(finish()[0]!.ExpressionAttributeValues).toMatchObject({ ':state': 'sent', ':ids': [] });
    expect(logLines()[0]).toMatchObject({ level: 'warn', outcome: 'no_recipient', userId: 'sub-admin', calendarId: INTERIM });
    // Nobody else is read: no User's account, no appointment.
    expect(accountReads().filter((id) => id !== 'sub-admin')).toEqual([]);
    expect(ddb.commandCalls(QueryCommand)).toHaveLength(0);
  });

  it.each([
    ['does not exist', {}],
    ['is being deleted', { Item: calendarItem(INTERIM, 'Studio', 'sub-admin', 'deleting') }],
  ])('a calendar that %s gets no mail, with nothing else read and no mark written', async (_case, answer) => {
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: INTERIM } }).resolves(answer);
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'no_calendar' });
    expect(ddb.calls()).toHaveLength(1);
    expect(cognito.calls()).toHaveLength(0);
    expect(mails()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'warn', outcome: 'no_calendar', calendarId: INTERIM });
  });

  it('a stage other than on stops before anything is read', async () => {
    vi.stubEnv('MAIL_STAGE', 'domain');
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'mail_unavailable' });
    expect(ddb.calls()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
  });

  it('an event with now is refused without MAIL_ALLOW_NOW, and one with anything else always', async () => {
    vi.stubEnv('MAIL_ALLOW_NOW', '');
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'daily', username: 'admin' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines().map((l) => [l.level, l.problems])).toEqual([['error', ['now']], ['error', ['username']]]);
  });

  it('without now, the run reads the clock', async () => {
    vi.useFakeTimers({ now: new Date(AT_SEVEN), toFake: ['Date'] });
    try {
      await expect(handler({ kind: 'daily' })).resolves.toMatchObject({ outcome: 'sent', date: '2026-11-16', hour: 7 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a failure after the mark sets it failed and is thrown with its name only, for Lambda\'s retries and the alarm', async () => {
    ses.on(SendEmailCommand).rejects(Object.assign(new Error('rejected: ada@example.com'), { name: 'MessageRejected' }));

    await expect(handler(DAILY)).rejects.toThrow(new Error('The daily mail was not sent: MessageRejected'));

    expect(finish()).toEqual([expect.objectContaining({ ExpressionAttributeValues: expect.objectContaining({ ':state': 'failed', ':startedAt': AT_SEVEN }) })]);
    expect(logLines()[0]).toMatchObject({ level: 'error', kind: 'daily', outcome: 'error', reason: 'MessageRejected', calendarId: INTERIM, date: '2026-11-16', mailCount: 0 });
    expect(output.join('')).not.toContain('example.com');
  });

  it('a failure before the mark leaves no mark, and one in writing failed is swallowed', async () => {
    ddb.on(GetCommand, { TableName: 'mail' }).rejects(new Error('down'));
    await expect(handler(DAILY)).rejects.toThrow('The daily mail was not sent: Error');
    expect(finish()).toHaveLength(0);

    ddb.on(GetCommand, { TableName: 'mail' }).resolves({});
    ses.on(SendEmailCommand).rejects(new Error('ses down'));
    ddb.on(UpdateCommand).rejects(new Error('ddb down'));
    await expect(handler(DAILY)).rejects.toThrow('The daily mail was not sent: Error');
  });

  it('a mark taken over meanwhile is said in the log line', async () => {
    ddb.on(UpdateCommand).rejects(conditionFailed());
    await expect(handler(DAILY)).resolves.toMatchObject({ outcome: 'sent' });
    expect(logLines()[0]).toMatchObject({ markTakenOver: true });
  });
});
