import { AdminGetUserCommand, CognitoIdentityProviderClient, ListUsersInGroupCommand, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { ConditionalCheckFailedException, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import readXlsxFile from 'read-excel-file/node';
import { storedItem } from './appointmentFixtures';
import { account, calendarItem, INTERIM as FIRST, linkItems } from './personFixtures';

type Handler = typeof import('../../../src/handlers/mailer').handler;
let handler: Handler;

// The mailer, kinds `calendar` and `mine` (docs/EMAIL_ARCHITECTURE.md sections 6.1, 6.3 and 16).
// Alice's appointment of the fixtures, 2026-11-16 09:00–10:00 local, and bob's, cancelled. The
// calendar's Administrator is `sub-admin`; alice is a User of it, carol is invited and has not
// accepted, and bob is not linked to it (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2). The
// event names the calendar whose appointments the mail holds: the calendar of these fixtures, whose
// name is "Ambulatorio Ada", unless a test says otherwise.
const ddb = mockClient(DynamoDBDocumentClient);
const cognito = mockClient(CognitoIdentityProviderClient);
const ses = mockClient(SESv2Client);
const lambda = mockClient(LambdaClient);

const MINE = { kind: 'mine', calendarId: FIRST, sub: 'sub-alice', role: 'user', from: '2026-11-16', to: '2026-11-22', requestId: 'req-route' };
const CALENDAR = { ...MINE, kind: 'calendar', sub: 'sub-admin', role: 'admin' };
const ADMIN_LINK = { PK: `CAL#${FIRST}#LINK`, SK: 'sub-admin' };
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
  lambda.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(QueryCommand).resolves({ Items: [] });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#TYPE' } }).resolves({ Items: [{ PK: 'CAL#00000000000000000000000000#TYPE', SK: ALICE_APPT.typeId, name: 'Studio', nameKey: 'studio' }] });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({ Items: [ALICE_APPT, BOB_APPT] });
  ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({ Item: calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin') });
  ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', 'accepted')[0] });
  ddb
    .on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${FIRST}#LINK` } })
    .resolves({ Items: [linkItems(FIRST, 'sub-admin', 'admin', 'accepted')[0]!, linkItems(FIRST, 'sub-alice', 'user', 'accepted')[0]!, linkItems(FIRST, 'sub-carol', 'user', 'pending')[0]!] });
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

    expect(sent().Content!.Simple!.Subject!.Data).toBe('Calendar "Ambulatorio Ada", Mon 16 Nov 2026 to Sun 22 Nov 2026');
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

  it("writes one log line with the kind, the calendar's identifier, the person's, the range, the count and the message id, no address, no name, the calendar's neither, no text", async () => {
    await handler(CALENDAR, { awsRequestId: 'inv-1' });

    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', requestId: 'req-route', invocationId: 'inv-1', kind: 'calendar', calendarId: FIRST, userId: 'sub-admin', role: 'admin', from: '2026-11-16', to: '2026-11-22', appointmentCount: 2, sesMessageId: 'ses-1', outcome: 'sent' }),
    ]);
    const all = output.join('');
    for (const secret of ['ada@example.com', 'alice@example.com', 'Ada', 'Liddell', 'username', 'private note', 'Calendar "', 'Ambulatorio']) expect(all).not.toContain(secret);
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
      expect([subject(), fileName()]).toEqual(['Calendar "Ambulatorio Ada", Mon 16 Nov 2026 to Sun 22 Nov 2026', 'calendar-2026-11-16-to-2026-11-22.xlsx']);
    });

    it('DEFAULT_LANGUAGE at it: a recipient with none gets Italian; one with English keeps it', async () => {
      vi.stubEnv('DEFAULT_LANGUAGE', 'it');
      await handler(CALENDAR);
      expect([subject(), fileName()]).toEqual(['Calendario «Ambulatorio Ada», dal lun 16 nov 2026 al dom 22 nov 2026', 'calendario-dal-2026-11-16-al-2026-11-22.xlsx']);
      ses.resetHistory();
      admin('en');
      await handler(CALENDAR);
      expect(subject()).toBe('Calendar "Ambulatorio Ada", Mon 16 Nov 2026 to Sun 22 Nov 2026');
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
    for (const wrong of ['', 'studio', FIRST.slice(1), `${FIRST}0`, 7, null]) await expect(handler({ ...event, calendarId: wrong })).resolves.toEqual({ outcome: 'invalid_event' });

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
      ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: B } }).resolves({ Item: calendarItem(B, 'Sala Bruno', 'sub-bea') });
      ddb
        .on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#LINK` } })
        .resolves({ Items: [linkItems(B, 'sub-alice', 'user', 'accepted')[0]!, linkItems(B, 'sub-bea', 'admin', 'accepted')[0]!, linkItems(B, 'sub-dora', 'user', 'accepted')[0]!] });
      person('sub-bea', 'bea@example.com', 'Bea', 'Bianchi');
      person('sub-dora', 'dora@example.com', 'Dora', 'Verdi');
    });

    it('calendar: the appointments, the type names and the Users of the calendar the event names, read in its partitions alone; nothing of the other calendar', async () => {
      await expect(handler({ ...IN_B, kind: 'calendar', sub: 'sub-bea', role: 'admin' }, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', appointmentCount: 2 });

      expect(sent().Destination).toEqual({ ToAddresses: ['bea@example.com'] });
      expect(sent().Content!.Simple!.Subject!.Data).toBe('Calendar "Sala Bruno", Mon 16 Nov 2026 to Sun 22 Nov 2026');
      const rows = await rowsOfSent();
      expect(rows.slice(1).map((r) => [r[0], r[1], r[3], r[4], r[5], r[6], r[7]])).toEqual([
        ['2026-11-17', '10:00', 'Sala', 'dora@example.com', 'Dora', 'Verdi', 'booked'],
        ['2026-11-18', '15:00', 'Sala', 'alice@example.com', 'Alice', 'Liddell', 'booked'],
      ]);
      // Nothing of the first calendar: not its day, its type's name, its cancelled appointment or its note.
      const file = JSON.stringify(rows);
      for (const other of ['2026-11-16', 'Studio', 'cancelled', 'private note']) expect(file).not.toContain(other);
      expect(sent().Content!.Simple!.Body!.Text!.Data).toContain('2 appointments');

      expect(new Set(partitionsRead())).toEqual(new Set(['CALENDARS', `CAL#${B}#SETTINGS`, `CAL#${B}#APPT`, `CAL#${B}#TYPE`, `CAL#${B}#LINK`]));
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
      expect(new Set(partitionsRead())).toEqual(new Set(['CALENDARS', `CAL#${FIRST}#SETTINGS`, `CAL#${FIRST}#APPT`, `CAL#${FIRST}#TYPE`, `CAL#${FIRST}#LINK`]));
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

      expect(new Set(partitionsRead())).toEqual(new Set(['CALENDARS', `CAL#${B}#SETTINGS`, `CAL#${B}#APPT`, `CAL#${B}#TYPE`]));
      expect(accountReads()).toEqual(['sub-alice']);
      expect(logLines()).toEqual([expect.objectContaining({ kind: 'mine', calendarId: B, userId: 'sub-alice', appointmentCount: 1, outcome: 'sent' })]);
    });

    it('mine: the same range asked for the first calendar holds the appointment of the first alone', async () => {
      await expect(handler(MINE)).resolves.toEqual({ outcome: 'sent', appointmentCount: 1 });

      const text = sent().Content!.Simple!.Body!.Text!.Data!;
      expect(text).toContain('- Mon 16 Nov 2026, 09:00–10:00, Studio, booked');
      for (const other of ['18 Nov', 'Sala']) expect(text).not.toContain(other);
      expect(new Set(partitionsRead())).toEqual(new Set(['CALENDARS', `CAL#${FIRST}#SETTINGS`, `CAL#${FIRST}#APPT`, `CAL#${FIRST}#TYPE`]));
    });
  });

  it.each([
    ['mine', MINE],
    ['calendar', CALENDAR],
  ])('%s: a calendar gone since the request, or being deleted, gets no mail: a logged failure, not tried again, with no account and no appointment read', async (_kind, event) => {
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({});
    await expect(handler(event)).resolves.toEqual({ outcome: 'no_calendar' });
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({ Item: calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin', 'deleting') });
    await expect(handler(event)).resolves.toEqual({ outcome: 'no_calendar' });

    expect(partitionsRead()).toEqual(['CALENDARS', 'CALENDARS']);
    expect([...cognito.calls(), ...ses.calls()]).toHaveLength(0);
    expect(logLines()).toHaveLength(2);
    for (const line of logLines()) expect(line).toMatchObject({ level: 'error', outcome: 'no_calendar', calendarId: FIRST, userId: event.sub });
    expect(output.join('')).not.toContain('Ambulatorio');
  });

  it('calendar: a name with quotes, a comma and letters of other alphabets is whole in the subject, in both languages', async () => {
    const name = 'Studio "Ada, Élise" «Żółć» 日本';
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({ Item: calendarItem(FIRST, name, 'sub-admin') });
    await handler(CALENDAR);
    expect(sent().Content!.Simple!.Subject).toEqual({ Data: `Calendar "${name}", Mon 16 Nov 2026 to Sun 22 Nov 2026`, Charset: 'UTF-8' });
    ses.resetHistory();
    admin('it');
    await handler(CALENDAR);
    expect(sent().Content!.Simple!.Subject!.Data).toBe(`Calendario «${name}», dal lun 16 nov 2026 al dom 22 nov 2026`);
  });

  it('an account deleted since the request is a logged failure, not a mail, and not tried again', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).rejects(notFound());
    await expect(handler(MINE)).resolves.toEqual({ outcome: 'user_not_found' });
    expect(ses.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'user_not_found', calendarId: FIRST, userId: 'sub-alice' });
  });

  it('an account without an address is a broken directory: thrown, with nothing sent', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-alice' }).resolves({ UserAttributes: [{ Name: 'sub', Value: 'sub-alice' }] });
    await expect(handler(MINE)).rejects.toThrow('The mail was not sent: Error');
    expect(ses.calls()).toHaveLength(0);
  });

  it("any other failure is thrown, for Lambda's retries, carrying and logging the error's name only", async () => {
    ses.on(SendEmailCommand).rejects(Object.assign(new Error('Email address is not verified: alice@example.com'), { name: 'MessageRejected' }));

    await expect(handler(MINE)).rejects.toThrow(new Error('The mail was not sent: MessageRejected'));

    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: 'MessageRejected', requestId: 'req-route', calendarId: FIRST });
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

// The daily mail of one calendar (docs/EMAIL_ARCHITECTURE.md sections 6.2 and 6.3), to that
// calendar's Administrator (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2): the event names the
// calendar, as the starter of the daily mail sends it. "Now" is 07:00 in Rome on Monday 16
// November 2026, the default hour: alice's appointment of that day is in the next 7 days, bob's
// cancelled one and carol's of 20 December only in the backup, from 1 October.
//
// The table `mail` of these tests is kept in memory: the settings each test saves, and the marks of
// the days, taken and finished under the conditions the real table checks, so that a second run
// finds what the first one left.
// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('mailer handler, the daily mail (6.2, 6.3)', () => {
  const AT_SEVEN = '2026-11-16T06:00:00.000Z';
  const AT_EIGHT = '2026-11-16T07:00:00.000Z';
  const AT_NINE = '2026-11-16T08:00:00.000Z';
  const DAILY = { kind: 'daily', calendarId: FIRST, now: AT_SEVEN };
  const CAROL_APPT = storedItem({ SK: '2026-12-20T09:00:00.000Z#CAROL', userId: 'sub-carol', date: '2026-12-20', start: '2026-12-20T09:00:00.000Z', end: '2026-12-20T10:00:00.000Z' });
  const conditionFailed = () => new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
  const mails = () => ses.commandCalls(SendEmailCommand).map((c) => c.args[0].input);
  const subjects = () => mails().map((m) => m.Content!.Simple!.Subject!.Data);
  const recipients = () => mails().map((m) => m.Destination!.ToAddresses![0]);
  const fileRows = async (mail: number, file: number) => (await readXlsxFile(Buffer.from(mails()[mail]!.Content!.Simple!.Attachments![file]!.RawContent!)))[0]!.data;
  const finish = () => ddb.commandCalls(UpdateCommand).map((c) => c.args[0].input);
  const DAY_MARK = `CAL#${FIRST}#DAILY/2026-11-16`;

  type Mark = { state: string; startedAt: string };
  let marks: Map<string, Mark>;
  let settings: Map<string, { dailyEnabled: boolean; dailyHour: number }>;
  const keyOf = (key: unknown) => `${(key as { PK: string }).PK}/${(key as { SK: string }).SK}`;
  // The calendar the run reads, by its identifier; undefined for one that is gone.
  const calendar = (item: Record<string, unknown> | undefined, calendarId: string = FIRST) => void ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: calendarId } }).resolves({ Item: item });
  // What a run of the first calendar answers on 16 November at the hour given.
  const ofFirst = (hour: number, result: Record<string, unknown>) => ({ calendarId: FIRST, date: '2026-11-16', hour, ...result });
  const SENT = { outcome: 'sent', mailCount: 1, appointmentCount: 1, backupCount: 3 };

  beforeEach(() => {
    vi.stubEnv('MAIL_STAGE', 'on');
    vi.stubEnv('MAIL_TABLE', 'mail');
    vi.stubEnv('MAIL_ALLOW_NOW', 'true');
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({ Items: [ALICE_APPT, BOB_APPT, CAROL_APPT] });
    marks = new Map();
    settings = new Map();
    ddb.on(GetCommand, { TableName: 'mail' }).callsFake((input: { Key: { PK: string } }) => {
      const item = input.Key.PK.endsWith('#DAILY') ? marks.get(keyOf(input.Key)) : settings.get(input.Key.PK);
      return item ? { Item: { ...item } } : {};
    });
    ddb.on(PutCommand).callsFake((input: { Item: Mark; ConditionExpression: string; ExpressionAttributeValues: Record<string, string> }) => {
      const mark = marks.get(keyOf(input.Item));
      const again = mark !== undefined && (mark.state === 'failed' || (mark.state === 'sending' && mark.startedAt < input.ExpressionAttributeValues[':staleBefore']!));
      if (!again && !(mark === undefined && input.ConditionExpression.startsWith('attribute_not_exists(PK)'))) throw conditionFailed();
      marks.set(keyOf(input.Item), { state: input.Item.state, startedAt: input.Item.startedAt });
      return {};
    });
    ddb.on(UpdateCommand).callsFake((input: { Key: unknown; ExpressionAttributeValues: Record<string, string> }) => {
      const mark = marks.get(keyOf(input.Key));
      if (mark?.state !== 'sending' || mark.startedAt !== input.ExpressionAttributeValues[':startedAt']) throw conditionFailed();
      mark.state = input.ExpressionAttributeValues[':state']!;
      return {};
    });
  });

  it('at the chosen hour: the mark taken, one mail with the two files to the calendar\'s Administrator, the mark sent', async () => {
    await expect(handler(DAILY, { awsRequestId: 'inv-9' })).resolves.toEqual(ofFirst(7, SENT));

    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.Item).toMatchObject({ PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-16', state: 'sending', startedAt: AT_SEVEN });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.ConditionExpression).toMatch(/^attribute_not_exists\(PK\) OR /);
    const appt = ddb.commandCalls(QueryCommand).map((c) => c.args[0].input).find((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT')!;
    expect(appt.ExpressionAttributeValues).toMatchObject({ ':from': '2026-09-30T22:00:00.000Z', ':to': '2027-11-17T23:00:00.000Z' });

    expect(mails()).toHaveLength(1);
    const mail = mails()[0]!;
    expect(mail.Destination).toEqual({ ToAddresses: ['ada@example.com'] });
    expect(mail.Content!.Simple!.Subject!.Data).toBe('Calendar "Ambulatorio Ada": next 7 days and backup, Mon 16 Nov 2026');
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

  it('the Administrator alone is written to, at the address read in Cognito by the identifier the calendar holds; the calendar is read by its own item, never in the list of the calendars', async () => {
    await handler(DAILY);
    expect(recipients()).toEqual(['ada@example.com']);
    expect(ddb.commandCalls(GetCommand).map((c) => c.args[0].input.Key)).toEqual(expect.arrayContaining([{ PK: 'CALENDARS', SK: FIRST }, ADMIN_LINK]));
    expect(ddb.commandCalls(QueryCommand).map((c) => c.args[0].input.ExpressionAttributeValues![':pk'])).not.toContain('CALENDARS');
    // The recipient, then the accepted Users of the calendar for the names of the files.
    expect(accountReads()).toEqual(['sub-admin', 'sub-alice']);
  });

  // The Administrator's own language (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).
  it('an Italian Administrator: the mail and its two files in Italian, the code in the log line', async () => {
    admin('it');
    await expect(handler(DAILY)).resolves.toMatchObject({ outcome: 'sent', mailCount: 1 });
    expect(mails().map((m) => [m.Destination!.ToAddresses![0], m.Content!.Simple!.Subject!.Data, m.Content!.Simple!.Attachments!.map((a) => a.FileName)])).toEqual([
      ['ada@example.com', 'Calendario «Ambulatorio Ada»: prossimi 7 giorni e copia di sicurezza, lun 16 nov 2026', ['calendario-prossimi-7-giorni-2026-11-16.xlsx', 'calendario-copia-dal-2026-10-01.xlsx']],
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

  it('a name with quotes, a comma and letters of other alphabets is whole in the subject, in both languages', async () => {
    const name = 'Studio "Ada, Élise" «Żółć» 日本';
    calendar(calendarItem(FIRST, name, 'sub-admin'));
    await handler(DAILY);
    admin('it');
    marks.clear();
    await handler(DAILY);
    expect(mails().map((m) => m.Content!.Simple!.Subject)).toEqual([
      { Data: `Calendar "${name}": next 7 days and backup, Mon 16 Nov 2026`, Charset: 'UTF-8' },
      { Data: `Calendario «${name}»: prossimi 7 giorni e copia di sicurezza, lun 16 nov 2026`, Charset: 'UTF-8' },
    ]);
  });

  it("writes one log line, the calendar's: the outcome, its identifier, the date, the hour, the Administrator's identifier, the mail sent, the counts; no address, no name", async () => {
    await handler(DAILY, { awsRequestId: 'inv-9' });
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String), level: 'info', requestId: 'inv-9', invocationId: 'inv-9', kind: 'daily', calendarId: FIRST, outcome: 'sent', date: '2026-11-16', hour: 7,
        userId: 'sub-admin', language: 'en', mailCount: 1, appointmentCount: 1, backupCount: 3, sesMessageIds: ['ses-1'], durationMs: expect.any(Number),
      },
    ]);
    for (const secret of ['example.com', 'Alice', 'Liddell', 'Ada', 'Ambulatorio', 'Studio"', 'next 7 days']) expect(output.join('')).not.toContain(secret);
  });

  it('a later hour of the same day: only a mark to take again lets the run go on', async () => {
    const atNine = { ...DAILY, now: AT_NINE };
    await expect(handler(atNine)).resolves.toEqual(ofFirst(9, { outcome: 'not_the_hour' }));
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.ConditionExpression).not.toMatch(/attribute_not_exists/);

    marks.set(DAY_MARK, { state: 'failed', startedAt: AT_SEVEN });
    await expect(handler(atNine)).resolves.toEqual(ofFirst(9, SENT));
  });

  it.each([
    ['sent', AT_SEVEN, 'already_sent'],
    ['sending', AT_SEVEN, 'in_progress'],
  ])('a mark %s at the chosen hour stops the run: %s, nothing sent', async (state, startedAt, outcome) => {
    marks.set(DAY_MARK, { state, startedAt });
    await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, { outcome }));
    expect(mails()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
  });

  it('a mark left sending more than ten minutes ago is taken again', async () => {
    marks.set(DAY_MARK, { state: 'sending', startedAt: '2026-11-16T05:49:00.000Z' });
    await expect(handler(DAILY)).resolves.toMatchObject({ outcome: 'sent' });
  });

  it('an earlier hour, or the mail switched off, stops before the mark', async () => {
    await expect(handler({ ...DAILY, now: '2026-11-16T05:00:00.000Z' })).resolves.toEqual(ofFirst(6, { outcome: 'not_the_hour' }));
    settings.set(`CAL#${FIRST}#SETTINGS`, { dailyEnabled: false, dailyHour: 7 });
    await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, { outcome: 'switched_off' }));
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
    expect(mails()).toHaveLength(0);
    expect(logLines().map((l) => [l.level, l.outcome, l.calendarId])).toEqual([['info', 'not_the_hour', FIRST], ['info', 'switched_off', FIRST]]);
  });

  it('the hour is read in the calendar\'s zone, and the chosen hour in the settings', async () => {
    settings.set(`CAL#${FIRST}#SETTINGS`, { dailyEnabled: true, dailyHour: 0 });
    // 23:00 UTC on 15 November is midnight of the 16th in Rome.
    await expect(handler({ ...DAILY, now: '2026-11-15T23:00:00.000Z' })).resolves.toMatchObject({ date: '2026-11-16', hour: 0, outcome: 'sent' });
  });

  it('January\'s backup starts on 1 December of the year before', async () => {
    await expect(handler({ ...DAILY, now: '2027-01-05T06:00:00.000Z' })).resolves.toMatchObject({ outcome: 'sent', date: '2027-01-05' });
    expect(mails()[0]!.Content!.Simple!.Attachments![1]!.FileName).toBe('calendar-backup-from-2026-12-01.xlsx');
  });

  it.each([
    ['has not accepted', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', 'pending')[0] })],
    ['has declined', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', 'declined')[0] })],
    ['has no link', () => void ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({})],
    ['has no account any more', () => void cognito.on(AdminGetUserCommand, { Username: 'sub-admin' }).rejects(notFound())],
  ])('a calendar whose Administrator %s gets no mail: an outcome, not an error, the mark sent with no mail', async (_case, arrange) => {
    arrange();
    await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, { outcome: 'no_recipient', mailCount: 0 }));
    expect(mails()).toHaveLength(0);
    expect(finish()[0]!.ExpressionAttributeValues).toMatchObject({ ':state': 'sent', ':ids': [] });
    expect(logLines()).toEqual([expect.objectContaining({ level: 'warn', outcome: 'no_recipient', userId: 'sub-admin', calendarId: FIRST })]);
    // Nobody else is read: no User's account, no appointment.
    expect(accountReads().filter((id) => id !== 'sub-admin')).toEqual([]);
    expect(partitionsRead().filter((pk) => /#(APPT|TYPE)$/.test(pk))).toEqual([]);
  });

  it.each([
    ['is being deleted', calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin', 'deleting')],
    ['is gone', undefined],
  ])('a calendar that %s gets no mail, with nothing else read and no mark written; an outcome, not an error', async (_case, item) => {
    calendar(item);
    await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, { outcome: 'no_calendar' }));
    expect(ddb.calls()).toHaveLength(1);
    expect(cognito.calls()).toHaveLength(0);
    expect(mails()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', outcome: 'no_calendar', calendarId: FIRST })]);
  });

  it('a stage other than on stops before anything is read', async () => {
    vi.stubEnv('MAIL_STAGE', 'domain');
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'mail_unavailable' });
    expect(ddb.calls()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', kind: 'daily', calendarId: FIRST, outcome: 'mail_unavailable' })]);
  });

  it('an event with now is refused without MAIL_ALLOW_NOW; one that names no calendar, or holds anything else, always', async () => {
    vi.stubEnv('MAIL_ALLOW_NOW', '');
    await expect(handler(DAILY)).resolves.toEqual({ outcome: 'invalid_event' });
    vi.stubEnv('MAIL_ALLOW_NOW', 'true');
    await expect(handler({ kind: 'daily', now: AT_SEVEN })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'daily', calendarId: 'studio' })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'daily', calendarId: FIRST, username: 'admin' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines().map((l) => [l.level, l.problems])).toEqual([['error', ['now']], ['error', ['calendarId']], ['error', ['calendarId']], ['error', ['username']]]);
  });

  it('without now, the run reads the clock', async () => {
    vi.useFakeTimers({ now: new Date(AT_SEVEN), toFake: ['Date'] });
    try {
      await expect(handler({ kind: 'daily', calendarId: FIRST })).resolves.toEqual(ofFirst(7, SENT));
      expect(marks.get(DAY_MARK)).toEqual({ state: 'sent', startedAt: AT_SEVEN });
    } finally {
      vi.useRealTimers();
    }
  });

  it("a failure after the mark sets it failed and is thrown, with the error's name and no address, for Lambda's retries and the alarm; the retry takes the mark again and sends", async () => {
    ses.on(SendEmailCommand).rejectsOnce(Object.assign(new Error('rejected: ada@example.com'), { name: 'MessageRejected' })).resolves({ MessageId: 'ses-2' });

    await expect(handler(DAILY, { awsRequestId: 'inv-9' })).rejects.toThrow(new Error('The daily mail was not sent: MessageRejected'));

    expect(finish()).toEqual([expect.objectContaining({ ExpressionAttributeValues: expect.objectContaining({ ':state': 'failed', ':startedAt': AT_SEVEN }) })]);
    expect(marks.get(DAY_MARK)!.state).toBe('failed');
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', kind: 'daily', requestId: 'inv-9', outcome: 'error', reason: 'MessageRejected', calendarId: FIRST, date: '2026-11-16', hour: 7, mailCount: 0 }),
    ]);
    expect(output.join('')).not.toContain('example.com');

    // Lambda's retry, with the same event.
    await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, SENT));
    expect(marks.get(DAY_MARK)!.state).toBe('sent');
    expect(recipients()).toEqual(['ada@example.com', 'ada@example.com']);
  });

  it('a failure before the mark leaves no mark, and one in writing failed is swallowed: the mark stays sending', async () => {
    ddb.on(GetCommand, { TableName: 'mail' }).rejects(new Error('down'));
    await expect(handler(DAILY)).rejects.toThrow(new Error('The daily mail was not sent: Error'));
    expect(finish()).toHaveLength(0);
    expect(marks.size).toBe(0);

    ddb.on(GetCommand, { TableName: 'mail' }).resolves({});
    ses.on(SendEmailCommand).rejects(new Error('ses down'));
    ddb.on(UpdateCommand).rejects(new Error('ddb down'));
    await expect(handler(DAILY)).rejects.toThrow('The daily mail was not sent: Error');
    expect(marks.get(DAY_MARK)!.state).toBe('sending');
  });

  it("the calendar cannot be read, or the time zone is broken: thrown with the error's name, one line, nothing sent", async () => {
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).rejects(Object.assign(new Error('down'), { name: 'ProvisionedThroughputExceededException' }));
    await expect(handler(DAILY)).rejects.toThrow(new Error('The daily mail was not sent: ProvisionedThroughputExceededException'));
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', kind: 'daily', calendarId: FIRST, outcome: 'error', reason: 'ProvisionedThroughputExceededException' })]);
    expect(mails()).toHaveLength(0);

    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    vi.resetModules();
    const broken = (await import('../../../src/handlers/mailer')).handler;
    await expect(broken(DAILY)).rejects.toThrow('The daily mail was not sent: CalendarConfigError');
    expect(logLines()[1]).not.toHaveProperty('date');
  });

  it('a mark taken over meanwhile is said in the log line', async () => {
    ddb.on(UpdateCommand).rejects(conditionFailed());
    await expect(handler(DAILY)).resolves.toMatchObject({ outcome: 'sent' });
    expect(logLines()[0]).toMatchObject({ markTakenOver: true });
  });

  // Two calendars, one run each (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2 and decision
  // K20). The first, "Ambulatorio Ada", is ada's, with alice among its Users and the appointments
  // above. The second, "Sala Bruno", is bea's, with dora and alice: dora holds 2026-11-17
  // 10:00–11:00 local there and alice 2026-11-18 15:00–16:00, at a type with the identifier of the
  // first calendar's Studio and another name.
  describe('two calendars, a run each', () => {
    const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
    const B_MARK = `CAL#${B}#DAILY/2026-11-16`;
    const BEA_LINK = { PK: `CAL#${B}#LINK`, SK: 'sub-bea' };
    const OF_B = { kind: 'daily', calendarId: B, now: AT_SEVEN };
    const DORA_APPT = storedItem({ PK: `CAL#${B}#APPT`, SK: '2026-11-17T09:00:00.000Z#DORA', userId: 'sub-dora', start: '2026-11-17T09:00:00.000Z', end: '2026-11-17T10:00:00.000Z', date: '2026-11-17', note: 'note of dora' });
    const ALICE_IN_B = storedItem({ PK: `CAL#${B}#APPT`, SK: '2026-11-18T14:00:00.000Z#ALICEB', start: '2026-11-18T14:00:00.000Z', end: '2026-11-18T15:00:00.000Z', date: '2026-11-18', note: 'note of the second calendar' });
    const bea = (locale?: string) => person('sub-bea', 'bea@example.com', 'Bea', 'Bianchi', locale);
    const appointmentsOfFirst = () => ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${FIRST}#APPT` } });
    // What was read, as table and partition, the history emptied after: the reads of one run.
    const readsOfRun = () => {
      const reads = [
        ...ddb.commandCalls(GetCommand).map((call) => `${call.args[0].input.TableName}:${String((call.args[0].input.Key as { PK: string; SK: string }).PK)}${(call.args[0].input.Key as { PK: string; SK: string }).PK === 'CALENDARS' ? `/${(call.args[0].input.Key as { SK: string }).SK}` : ''}`),
        ...ddb.commandCalls(QueryCommand).map((call) => `${call.args[0].input.TableName}:${String(call.args[0].input.ExpressionAttributeValues![':pk'])}`),
      ];
      ddb.resetHistory();
      return new Set(reads);
    };
    // What a calendar's own mail reads: its item, its settings and its mark of the mail, then its
    // Administrator's link, its appointments with their types and the calendar's settings, and its
    // Users' links.
    const readsOf = (calendarId: string) => [
      `calendar-test:CALENDARS/${calendarId}`,
      `mail:CAL#${calendarId}#SETTINGS`,
      `calendar-test:CAL#${calendarId}#LINK`,
      `calendar-test:CAL#${calendarId}#APPT`,
      `calendar-test:CAL#${calendarId}#TYPE`,
      `calendar-test:CAL#${calendarId}#SETTINGS`,
    ];

    beforeEach(() => {
      calendar(calendarItem(B, 'Sala Bruno', 'sub-bea'), B);
      ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#TYPE` } }).resolves({ Items: [{ PK: `CAL#${B}#TYPE`, SK: ALICE_APPT.typeId, name: 'Sala', nameKey: 'sala' }] });
      ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#APPT` } }).resolves({ Items: [DORA_APPT, ALICE_IN_B] });
      ddb.on(GetCommand, { Key: BEA_LINK }).resolves({ Item: linkItems(B, 'sub-bea', 'admin', 'accepted')[0] });
      ddb
        .on(QueryCommand, { ExpressionAttributeValues: { ':pk': `CAL#${B}#LINK` } })
        .resolves({ Items: [linkItems(B, 'sub-alice', 'user', 'accepted')[0]!, linkItems(B, 'sub-bea', 'admin', 'accepted')[0]!, linkItems(B, 'sub-dora', 'user', 'accepted')[0]!] });
      bea();
      person('sub-dora', 'dora@example.com', 'Dora', 'Verdi');
      let count = 0;
      ses.on(SendEmailCommand).callsFake(() => ({ MessageId: `ses-${++count}` }));
    });

    it("each run sends its own calendar's mail, to its Administrator, with its own appointments and Users, read in its own partitions, and reads and writes nothing of the other", async () => {
      await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, SENT));
      expect(recipients()).toEqual(['ada@example.com']);
      expect(subjects()).toEqual(['Calendar "Ambulatorio Ada": next 7 days and backup, Mon 16 Nov 2026']);
      const backupOfFirst = await fileRows(0, 1);
      expect(backupOfFirst.slice(1).map((r) => [r[0], r[3], r[4], r[7]])).toEqual([
        ['2026-11-16', 'Studio', 'alice@example.com', 'booked'],
        ['2026-11-16', 'Studio', null, 'cancelled'],
        ['2026-12-20', 'Studio', null, 'booked'],
      ]);
      for (const other of ['2026-11-17', '2026-11-18', 'Sala', 'dora', 'Dora', 'note of']) expect(JSON.stringify([backupOfFirst, await fileRows(0, 0)])).not.toContain(other);
      expect(readsOfRun()).toEqual(new Set(readsOf(FIRST)));
      expect(accountReads()).toEqual(['sub-admin', 'sub-alice']);
      expect([...marks.keys()]).toEqual([DAY_MARK]);

      ses.resetHistory();
      cognito.resetHistory();
      await expect(handler(OF_B)).resolves.toEqual({ calendarId: B, date: '2026-11-16', hour: 7, outcome: 'sent', mailCount: 1, appointmentCount: 2, backupCount: 2 });
      expect(recipients()).toEqual(['bea@example.com']);
      expect(subjects()).toEqual(['Calendar "Sala Bruno": next 7 days and backup, Mon 16 Nov 2026']);
      const backupOfSecond = await fileRows(0, 1);
      expect(backupOfSecond.slice(1).map((r) => [r[0], r[1], r[3], r[4], r[5], r[6], r[7]])).toEqual([
        ['2026-11-17', '10:00', 'Sala', 'dora@example.com', 'Dora', 'Verdi', 'booked'],
        ['2026-11-18', '15:00', 'Sala', 'alice@example.com', 'Alice', 'Liddell', 'booked'],
      ]);
      expect((await fileRows(0, 0)).slice(1).map((r) => r[0])).toEqual(['2026-11-17', '2026-11-18']);
      for (const other of ['2026-11-16', '2026-12-20', 'Studio', 'cancelled', 'private note']) expect(JSON.stringify([backupOfSecond, await fileRows(0, 0)])).not.toContain(other);
      expect(readsOfRun()).toEqual(new Set(readsOf(B)));
      expect(accountReads()).toEqual(['sub-bea', 'sub-alice', 'sub-dora']);
      expect(marks.get(B_MARK)).toEqual({ state: 'sent', startedAt: AT_SEVEN });
    });

    it("each calendar's hour is its own: at the first one's hour the second gets nothing, and at its own hour its mail", async () => {
      settings.set(`CAL#${B}#SETTINGS`, { dailyEnabled: true, dailyHour: 9 });
      await expect(handler(OF_B)).resolves.toEqual({ calendarId: B, date: '2026-11-16', hour: 7, outcome: 'not_the_hour' });
      await expect(handler({ ...OF_B, now: AT_EIGHT })).resolves.toMatchObject({ hour: 8, outcome: 'not_the_hour' });
      expect(mails()).toHaveLength(0);
      await expect(handler({ ...OF_B, now: AT_NINE })).resolves.toMatchObject({ hour: 9, outcome: 'sent' });
      expect(recipients()).toEqual(['bea@example.com']);
    });

    it('each Administrator gets the mail of their own calendar in their own language', async () => {
      admin('it');
      bea('en');
      vi.stubEnv('DEFAULT_LANGUAGE', 'it');
      await handler(DAILY);
      await handler(OF_B);
      expect(mails().map((m) => [m.Destination!.ToAddresses![0], m.Content!.Simple!.Subject!.Data])).toEqual([
        ['ada@example.com', 'Calendario «Ambulatorio Ada»: prossimi 7 giorni e copia di sicurezza, lun 16 nov 2026'],
        ['bea@example.com', 'Calendar "Sala Bruno": next 7 days and backup, Mon 16 Nov 2026'],
      ]);
      expect(logLines().map((l) => [l.calendarId, l.language, l.outcome])).toEqual([[FIRST, 'it', 'sent'], [B, 'en', 'sent']]);
    });

    it("a calendar that fails is its own run's failure: the other's run sends its mail, and the retry of the failed one sends that one alone", async () => {
      appointmentsOfFirst().rejects(Object.assign(new Error('down at Ambulatorio Ada for ada@example.com'), { name: 'InternalServerError' }));

      await expect(handler(DAILY)).rejects.toThrow(new Error('The daily mail was not sent: InternalServerError'));
      await expect(handler(OF_B)).resolves.toMatchObject({ calendarId: B, outcome: 'sent' });
      expect(recipients()).toEqual(['bea@example.com']);
      expect([marks.get(DAY_MARK)!.state, marks.get(B_MARK)!.state]).toEqual(['failed', 'sent']);

      ses.resetHistory();
      appointmentsOfFirst().resolves({ Items: [ALICE_APPT, BOB_APPT, CAROL_APPT] });
      await expect(handler(DAILY)).resolves.toEqual(ofFirst(7, SENT));
      await expect(handler(OF_B)).resolves.toMatchObject({ calendarId: B, outcome: 'already_sent' });
      expect(recipients()).toEqual(['ada@example.com']);

      // No log line holds a calendar's name, a person's name or an address, whatever the outcome.
      expect(logLines()).toHaveLength(4);
      const all = output.join('');
      for (const secret of ['example.com', 'Ambulatorio', 'Sala', 'Bruno', 'Ada', 'Bea', 'Bianchi', 'Alice', 'Liddell', 'Dora', 'Verdi', 'Studio', 'note of', 'next 7 days']) expect(all).not.toContain(secret);
      for (const line of logLines()) {
        const known = ['timestamp', 'level', 'requestId', 'invocationId', 'kind', 'calendarId', 'outcome', 'date', 'hour', 'userId', 'language', 'mailCount', 'appointmentCount', 'backupCount', 'sesMessageIds', 'reason', 'durationMs'];
        expect(Object.keys(line).filter((field) => !known.includes(field))).toEqual([]);
      }
    });
  });
});

// The closing mail of a calendar being deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.2
// and 11.2). The calendar of the fixtures is `deleting`; its Administrator has accepted and reads
// English; the super-users are root-1, who reads English, and root-2 and root-3, who read Italian.
// Each recipient's mail is remembered on the calendar's item as it goes, and a later run writes
// only to those the item does not name.
describe('mailer handler, the closing mail', () => {
  const CLOSING = { kind: 'closing', calendarId: FIRST, requestId: 'req-delete' };
  const NOW = '2026-12-01T09:30:00.000Z';
  const ERASER = 'shared-calendar-api-EraserFunction-abc';
  const DELETING = calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin', 'deleting');
  const mails = () => ses.commandCalls(SendEmailCommand).map((c) => c.args[0].input);
  const recipients = () => mails().map((m) => m.Destination!.ToAddresses![0]);
  const subjects = () => mails().map((m) => m.Content!.Simple!.Subject!.Data);
  const fileOf = (mail: number) => mails()[mail]!.Content!.Simple!.Attachments![0]!;
  const rowsOf = async (mail: number) => (await readXlsxFile(Buffer.from(fileOf(mail).RawContent!)))[0]!.data;
  const updates = () => ddb.commandCalls(TransactWriteCommand).map((c) => c.args[0].input.TransactItems![0]!.Update!);
  // The marks that every mail went, and the people remembered as written to, in order.
  const marks = () => updates().filter((update) => update.UpdateExpression === 'SET #closingMailAt = :value');
  const remembered = () => updates().filter((update) => update.UpdateExpression === 'ADD #closingMailedTo :person').map((update) => [...(update.ExpressionAttributeValues![':person'] as Set<string>)][0]);
  const EVERYBODY = ['sub-admin', 'root-1', 'root-2', 'root-3'];
  const erasers = () => lambda.commandCalls(InvokeCommand).map((c) => [c.args[0].input.FunctionName, c.args[0].input.InvocationType, JSON.parse(new TextDecoder().decode(c.args[0].input.Payload as Uint8Array))]);
  const STARTED = [[ERASER, 'Event', { calendarId: FIRST, requestId: 'req-delete' }]];
  const member = (id: string, email: string, locale?: string) => ({ Username: id, UserStatus: 'CONFIRMED' as const, Attributes: account(id, email, { givenName: 'Root', familyName: 'Radice', locale }).UserAttributes });
  const superusers = (...users: ReturnType<typeof member>[]) => void cognito.on(ListUsersInGroupCommand).resolves({ Users: users });
  const calendar = (item: Record<string, unknown> | undefined) => void ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({ Item: item });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
    vi.stubEnv('ERASER_FUNCTION', ERASER);
    calendar(DELETING);
    ddb.on(TransactWriteCommand).resolves({});
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    superusers(member('root-1', 'root1@example.com'), member('root-2', 'root2@example.com', 'it'), member('root-3', 'root3@example.com', 'it'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('one mail to the Administrator and to every super-user, each at their own address in their own language, with the file of every appointment of the calendar', async () => {
    await expect(handler(CLOSING, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', mailCount: 4, appointmentCount: 2 });

    expect(recipients()).toEqual(['ada@example.com', 'root1@example.com', 'root2@example.com', 'root3@example.com']);
    expect(subjects()).toEqual([
      'Calendar "Ambulatorio Ada": deleted, last backup',
      'Calendar "Ambulatorio Ada": deleted, last backup',
      'Calendario «Ambulatorio Ada»: eliminato, ultima copia di sicurezza',
      'Calendario «Ambulatorio Ada»: eliminato, ultima copia di sicurezza',
    ]);
    expect(mails().map((m, i) => [fileOf(i).FileName, mails()[i]!.Content!.Simple!.Body!.Text!.Data!.includes(fileOf(i).FileName!)])).toEqual([
      ['calendar-last-backup-2026-12-01.xlsx', true],
      ['calendar-last-backup-2026-12-01.xlsx', true],
      ['calendario-ultima-copia-2026-12-01.xlsx', true],
      ['calendario-ultima-copia-2026-12-01.xlsx', true],
    ]);
    expect(mails()[0]!.Content!.Simple!.Body!.Text!.Data).toContain('its 2 appointments, booked and cancelled.');
    // Every appointment, every status, with the names of the calendar's Users, empty for a person not among them.
    const english = await rowsOf(0);
    expect(english[0]!.slice(4, 8)).toEqual(['E-mail', 'First name', 'Last name', 'Status']);
    expect(english.slice(1).map((r) => [r[4], r[5], r[6], r[7]])).toEqual([
      ['alice@example.com', 'Alice', 'Liddell', 'booked'],
      [null, null, null, 'cancelled'],
    ]);
    expect((await rowsOf(2))[0]!.slice(4, 8)).toEqual(['E-mail', 'Nome', 'Cognome', 'Stato']);
    // The whole partition of the appointments: no dates.
    const appt = ddb.commandCalls(QueryCommand).map((c) => c.args[0].input).find((q) => q.ExpressionAttributeValues![':pk'] === `CAL#${FIRST}#APPT`)!;
    expect(appt.KeyConditionExpression).toBe('PK = :pk');
  });

  it('the file is built once per language among the recipients: two files for four mails', async () => {
    await handler(CLOSING);
    const files = mails().map((_, i) => fileOf(i).RawContent);
    expect(files[1]).toBe(files[0]);
    expect(files[3]).toBe(files[2]);
    expect(files[2]).not.toBe(files[0]);
  });

  it("each person is remembered on the calendar's item as soon as SES has taken their mail, one conditional write a person, while the calendar is being deleted", async () => {
    const order: string[] = [];
    ses.on(SendEmailCommand).callsFake((input: { Destination: { ToAddresses: string[] } }) => {
      order.push(`mail ${input.Destination.ToAddresses[0]}`);
      return { MessageId: 'ses-1' };
    });
    ddb.on(TransactWriteCommand).callsFake((input: { TransactItems: { Update: { UpdateExpression: string; ExpressionAttributeValues: Record<string, unknown> } }[] }) => {
      const update = input.TransactItems[0]!.Update;
      order.push(update.UpdateExpression.startsWith('ADD') ? `remember ${[...(update.ExpressionAttributeValues[':person'] as Set<string>)][0]}` : 'mark');
      return {};
    });

    await handler(CLOSING);

    expect(order).toEqual(['mail ada@example.com', 'remember sub-admin', 'mail root1@example.com', 'remember root-1', 'mail root2@example.com', 'remember root-2', 'mail root3@example.com', 'remember root-3', 'mark']);
    expect(updates()[0]).toEqual({
      TableName: 'calendar-test',
      Key: { PK: 'CALENDARS', SK: FIRST },
      UpdateExpression: 'ADD #closingMailedTo :person',
      ConditionExpression: '#state = :deleting',
      ExpressionAttributeNames: { '#state': 'state', '#closingMailedTo': 'closingMailedTo' },
      ExpressionAttributeValues: { ':person': new Set(['sub-admin']), ':deleting': 'deleting' },
    });
  });

  it('a run that failed half way is not sent twice: the next run writes only to the people the item does not name, builds only their languages, then marks and starts the eraser', async () => {
    calendar({ ...DELETING, closingMailedTo: new Set(['sub-admin', 'root-1']) });

    await expect(handler(CLOSING, { awsRequestId: 'inv-2' })).resolves.toEqual({ outcome: 'sent', mailCount: 2, appointmentCount: 2 });

    expect(recipients()).toEqual(['root2@example.com', 'root3@example.com']);
    expect(remembered()).toEqual(['root-2', 'root-3']);
    expect(marks()).toHaveLength(1);
    expect(erasers()).toEqual(STARTED);
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'sent', mailCount: 2, alreadyMailedCount: 2, languages: ['it'] })]);
  });

  it('a run that failed at the last mark, every person already written to: no mail, the mark, the eraser', async () => {
    calendar({ ...DELETING, closingMailedTo: new Set(EVERYBODY) });
    await expect(handler(CLOSING)).resolves.toEqual({ outcome: 'sent', mailCount: 0, appointmentCount: 2 });
    expect([mails(), remembered()]).toEqual([[], []]);
    expect(marks()).toHaveLength(1);
    expect(erasers()).toEqual(STARTED);
  });

  it('the whole of it: SES refuses the third mail, and the retry, reading what the first run remembered, sends the third and the fourth alone', async () => {
    const item: Record<string, unknown> = { ...DELETING };
    ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).callsFake(() => ({ Item: { ...item } }));
    ddb.on(TransactWriteCommand).callsFake((input: { TransactItems: { Update: { UpdateExpression: string; ExpressionAttributeValues: Record<string, unknown> } }[] }) => {
      const update = input.TransactItems[0]!.Update;
      if (update.UpdateExpression.startsWith('ADD')) item.closingMailedTo = new Set([...((item.closingMailedTo as Set<string> | undefined) ?? []), ...(update.ExpressionAttributeValues[':person'] as Set<string>)]);
      else item.closingMailAt = update.ExpressionAttributeValues[':value'];
      return {};
    });
    ses.on(SendEmailCommand).resolvesOnce({ MessageId: 'ses-1' }).resolvesOnce({ MessageId: 'ses-2' }).rejectsOnce(Object.assign(new Error('throttled'), { name: 'TooManyRequestsException' })).resolves({ MessageId: 'ses-3' });

    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: TooManyRequestsException');
    expect(item).not.toHaveProperty('closingMailAt');
    await expect(handler(CLOSING)).resolves.toEqual({ outcome: 'sent', mailCount: 2, appointmentCount: 2 });

    expect(recipients()).toEqual(['ada@example.com', 'root1@example.com', 'root2@example.com', 'root2@example.com', 'root3@example.com']);
    expect(item.closingMailedTo).toEqual(new Set(EVERYBODY));
    expect(item.closingMailAt).toBe(NOW);
    expect(erasers()).toEqual(STARTED);
  });

  it("a person's mail that SES took and whose remembering failed is the one case of a second mail: the run throws, and the retry writes to that person again", async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(new Error('throttled')).resolves({});
    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: Error');
    expect(recipients()).toEqual(['ada@example.com']);
    expect([marks(), erasers()]).toEqual([[], []]);

    await handler(CLOSING);
    expect(recipients()).toEqual(['ada@example.com', 'ada@example.com', 'root1@example.com', 'root2@example.com', 'root3@example.com']);
  });

  it('once every mail is handed to SES the calendar is marked, then the eraser is started with the calendar and the request id', async () => {
    await handler(CLOSING);
    expect(remembered()).toEqual(EVERYBODY);
    expect(marks()).toEqual([
      expect.objectContaining({
        TableName: 'calendar-test',
        Key: { PK: 'CALENDARS', SK: FIRST },
        UpdateExpression: 'SET #closingMailAt = :value',
        ConditionExpression: '#state = :deleting',
        ExpressionAttributeValues: { ':value': NOW, ':deleting': 'deleting' },
      }),
    ]);
    expect(erasers()).toEqual(STARTED);
  });

  it('a person once: an Administrator who is also a super-user gets one mail', async () => {
    superusers(member('sub-admin', 'ada@example.com'), member('root-2', 'root2@example.com', 'it'));
    await expect(handler(CLOSING)).resolves.toMatchObject({ outcome: 'sent', mailCount: 2 });
    expect(recipients()).toEqual(['ada@example.com', 'root2@example.com']);
  });

  it.each(['pending', 'declined'] as const)('an Administrator whose link is %s gets none, and their account is not read', async (state) => {
    ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', state)[0] });
    await expect(handler(CLOSING)).resolves.toMatchObject({ outcome: 'sent', mailCount: 3 });
    expect(recipients()).toEqual(['root1@example.com', 'root2@example.com', 'root3@example.com']);
    expect(accountReads()).not.toContain('sub-admin');
    expect(erasers()).toEqual(STARTED);
  });

  it('an Administrator whose account is gone gets none, and the super-users get theirs', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'sub-admin' }).rejects(notFound());
    await expect(handler(CLOSING)).resolves.toMatchObject({ outcome: 'sent', mailCount: 3 });
    expect(recipients()).toEqual(['root1@example.com', 'root2@example.com', 'root3@example.com']);
  });

  it('DEFAULT_LANGUAGE at it: a recipient with no language gets Italian, and one file serves them all', async () => {
    vi.stubEnv('DEFAULT_LANGUAGE', 'it');
    await handler(CLOSING);
    expect(new Set(subjects())).toEqual(new Set(['Calendario «Ambulatorio Ada»: eliminato, ultima copia di sicurezza']));
    expect(new Set(mails().map((_, i) => fileOf(i).RawContent)).size).toBe(1);
  });

  it('a second closing event, for a calendar whose mail already went, sends no mail and starts the eraser', async () => {
    calendar({ ...DELETING, closingMailAt: '2026-12-01T09:00:00.000Z' });
    await expect(handler(CLOSING, { awsRequestId: 'inv-2' })).resolves.toEqual({ outcome: 'already_sent' });

    expect(mails()).toEqual([]);
    expect(cognito.calls()).toHaveLength(0);
    expect(marks()).toEqual([]);
    expect(erasers()).toEqual(STARTED);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', kind: 'closing', requestId: 'req-delete', invocationId: 'inv-2', calendarId: FIRST, outcome: 'already_sent' })]);
  });

  it("a failure of SES throws, for Lambda's retries, writes no mark and starts no eraser; the error carries its name only", async () => {
    ses.on(SendEmailCommand).resolvesOnce({ MessageId: 'ses-1' }).rejects(Object.assign(new Error('Email address is not verified: root1@example.com'), { name: 'MessageRejected' }));

    await expect(handler(CLOSING, { awsRequestId: 'inv-1' })).rejects.toThrow('The closing of the calendar did not finish: MessageRejected');

    expect(marks()).toEqual([]);
    expect(remembered()).toEqual(['sub-admin']);
    expect(erasers()).toEqual([]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', kind: 'closing', calendarId: FIRST, outcome: 'error', reason: 'MessageRejected', mailCount: 1 })]);
    expect(output.join('')).not.toContain('root1@example.com');
  });

  it('a mark that cannot be written, and an eraser that cannot be started, throw too', async () => {
    ddb.on(TransactWriteCommand).callsFake((input: { TransactItems: { Update: { UpdateExpression: string } }[] }) => {
      if (input.TransactItems[0]!.Update.UpdateExpression.startsWith('SET') && marks().length === 1) throw new Error('throttled');
      return {};
    });
    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: Error');
    expect(erasers()).toEqual([]);
    lambda.on(InvokeCommand).resolves({ StatusCode: 500 });
    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: Error');
    expect(marks()).toHaveLength(2);
  });

  it('nobody to write to, no Administrator who accepted and no super-user: thrown, no mark and no eraser, so no deletion without a backup', async () => {
    ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({});
    superusers();
    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: NoRecipientError');
    expect([mails(), marks(), erasers()]).toEqual([[], [], []]);
  });

  it('without ERASER_FUNCTION nothing is read and no mail is sent: thrown, naming the variable', async () => {
    vi.stubEnv('ERASER_FUNCTION', '');
    await expect(handler(CLOSING)).rejects.toThrow('The closing of the calendar did not finish: MailerSetupError');
    expect([mails(), marks(), partitionsRead()]).toEqual([[], [], []]);
  });

  it.each([
    ['is gone', undefined],
    ['is not being deleted', calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin')],
  ])('a calendar that %s gets nothing: no mail, no mark, no eraser, and no retry', async (_, item) => {
    calendar(item);
    await expect(handler(CLOSING)).resolves.toEqual({ outcome: 'no_calendar' });
    expect([mails(), marks(), erasers()]).toEqual([[], [], []]);
    expect(partitionsRead()).toEqual(['CALENDARS']);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'warn', kind: 'closing', calendarId: FIRST, outcome: 'no_calendar' })]);
  });

  it('a calendar erased by another run while the mails went: the write answers that it is gone, no further mail goes and no eraser is started', async () => {
    const gone = new TransactionCanceledException({ message: 'Transaction cancelled', $metadata: {}, CancellationReasons: [{ Code: 'ConditionalCheckFailed' }] });
    ddb.on(TransactWriteCommand).rejects(gone);
    await expect(handler(CLOSING)).resolves.toEqual({ outcome: 'no_calendar', mailCount: 1, appointmentCount: 2 });
    expect(recipients()).toEqual(['ada@example.com']);
    expect(erasers()).toEqual([]);

    // Gone at the last mark alone: every mail went, and nothing is started.
    ses.resetHistory();
    ddb.on(TransactWriteCommand).callsFake((input: { TransactItems: { Update: { UpdateExpression: string } }[] }) => {
      if (input.TransactItems[0]!.Update.UpdateExpression.startsWith('SET')) throw gone;
      return {};
    });
    await expect(handler(CLOSING)).resolves.toEqual({ outcome: 'no_calendar', mailCount: 4, appointmentCount: 2 });
    expect(erasers()).toEqual([]);
  });

  it('an event that is not one sends nothing and logs only the paths of what is wrong', async () => {
    await expect(handler({ kind: 'closing', calendarId: 'studio', sub: 'ada@example.com' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(mails()).toEqual([]);
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', kind: 'closing', outcome: 'invalid_event', problems: ['calendarId', 'requestId', 'sub'] })]);
    expect(output.join('')).not.toContain('ada@example.com');
  });

  it("writes one log line with the calendar's identifier, the counts, the languages and the message ids; no name, the calendar's neither, and no address", async () => {
    await handler(CLOSING, { awsRequestId: 'inv-1' });

    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', requestId: 'req-delete', invocationId: 'inv-1', kind: 'closing', calendarId: FIRST, outcome: 'sent', mailCount: 4, appointmentCount: 2, languages: ['en', 'it'], sesMessageIds: ['ses-1', 'ses-1', 'ses-1', 'ses-1'] }),
    ]);
    const all = output.join('');
    for (const secret of ['example.com', 'Ada', 'Ambulatorio', 'Alice', 'Liddell', 'Root', 'Radice', 'private note', 'Calendar "', 'Calendario «']) expect(all).not.toContain(secret);
  });
});

// The mail of a failing Anthropic API key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4). The
// calendar of the fixtures is active, its Administrator has accepted and reads English; the
// super-users are root-1, who reads English, and root-2, who reads Italian.
describe('mailer handler, the mail of a failing key', () => {
  const NOW = '2026-12-01T23:30:00.000Z';
  const OWN = { kind: 'key_alert', calendarId: FIRST, reason: 'spend_limit' };
  const PLATFORM = { kind: 'key_alert', calendarId: null, reason: 'refused' };
  const mails = () => ses.commandCalls(SendEmailCommand).map((c) => c.args[0].input);
  const recipients = () => mails().map((m) => m.Destination!.ToAddresses![0]);
  const subjects = () => mails().map((m) => m.Content!.Simple!.Subject!.Data);
  const texts = () => mails().map((m) => m.Content!.Simple!.Body!.Text!.Data!);
  const member = (id: string, email: string, locale?: string) => ({ Username: id, UserStatus: 'CONFIRMED' as const, Attributes: account(id, email, { givenName: 'Root', familyName: 'Radice', locale }).UserAttributes });
  const superusers = (...users: ReturnType<typeof member>[]) => void cognito.on(ListUsersInGroupCommand).resolves({ Users: users });
  const calendar = (item: Record<string, unknown> | undefined) => void ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: FIRST } }).resolves({ Item: item });
  const marks = () => ddb.commandCalls(PutCommand).map((c) => c.args[0].input);
  const givenBack = () => ddb.commandCalls(UpdateCommand).map((c) => c.args[0].input);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
    vi.stubEnv('MAIL_TABLE', 'mail-test');
    ddb.on(PutCommand).resolves({});
    ddb.on(UpdateCommand).resolves({});
    superusers(member('root-1', 'root1@example.com'), member('root-2', 'root2@example.com', 'it'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("a calendar's key at its spending limit: the mark of the key, the reason and the local day is taken, then one mail to the Administrator and to every super-user, each in their own language, with no file", async () => {
    await expect(handler(OWN, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'sent', mailCount: 3 });

    // 23:30 UTC on 1 December is 2 December in Rome.
    expect(marks()).toEqual([expect.objectContaining({ TableName: 'mail-test', Item: expect.objectContaining({ PK: `KEYALERT#${FIRST}`, SK: '2026-12-02#spend_limit', sentAt: NOW }), ConditionExpression: 'attribute_not_exists(PK) OR #state = :failed' })]);
    expect(recipients()).toEqual(['ada@example.com', 'root1@example.com', 'root2@example.com']);
    expect(subjects()).toEqual([
      'Calendar "Ambulatorio Ada": its Anthropic key has no money left to spend',
      'Calendar "Ambulatorio Ada": its Anthropic key has no money left to spend',
      'Calendario «Ambulatorio Ada»: la sua chiave Anthropic non ha più denaro da spendere',
    ]);
    // The fixtures' calendar holds no switch, which reads as on.
    expect(texts()[0]).toContain("The assistant goes on answering in this calendar with the platform's key meanwhile.");
    expect(texts()[2]).toContain("Nel frattempo l'assistente continua a rispondere in questo calendario con la chiave della piattaforma.");
    for (const mail of mails()) expect(mail.Content!.Simple!.Attachments ?? []).toEqual([]);
  });

  it("with the platform's key not allowed the mail says the assistant does not answer; a refused key has its own words", async () => {
    calendar({ ...calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin'), globalKeyAllowed: false });
    await handler({ ...OWN, reason: 'refused' });
    expect(marks()[0]!.Item).toMatchObject({ SK: '2026-12-02#refused' });
    expect(subjects()[0]).toBe('Calendar "Ambulatorio Ada": Anthropic refuses its key');
    expect(texts()[0]).toContain('The assistant does not answer in this calendar until then.');
    expect(texts()[0]).toContain("A new key is saved in the calendar's Settings, under Assistant.");
  });

  it("the platform's key: the super-users alone, no calendar read and none named", async () => {
    await expect(handler(PLATFORM)).resolves.toEqual({ outcome: 'sent', mailCount: 2 });
    expect(marks()[0]!.Item).toMatchObject({ PK: 'KEYALERT#GLOBAL', SK: '2026-12-02#refused' });
    expect(recipients()).toEqual(['root1@example.com', 'root2@example.com']);
    expect(subjects()).toEqual(["The assistant is stopped: Anthropic refuses the platform's key", "L'assistente è fermo: Anthropic rifiuta la chiave della piattaforma"]);
    expect(partitionsRead()).toEqual([]);
    expect(accountReads()).toEqual([]);
  });

  it('the mark is there: nothing is read of anybody and no mail goes', async () => {
    ddb.on(PutCommand).rejects(new ConditionalCheckFailedException({ message: 'there', $metadata: {} }));
    await expect(handler(OWN, { awsRequestId: 'inv-2' })).resolves.toEqual({ outcome: 'already_sent' });
    expect(mails()).toEqual([]);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', kind: 'key_alert', calendarId: FIRST, reason: 'spend_limit', outcome: 'already_sent' })]);
  });

  it('a calendar that is gone, or is being deleted, gets none, and no mark', async () => {
    calendar(undefined);
    await expect(handler(OWN)).resolves.toEqual({ outcome: 'no_calendar' });
    calendar(calendarItem(FIRST, 'Ambulatorio Ada', 'sub-admin', 'deleting'));
    await expect(handler(OWN)).resolves.toEqual({ outcome: 'no_calendar' });
    expect(marks()).toEqual([]);
    expect(mails()).toEqual([]);
  });

  it('an Administrator who has not accepted, or whose account is gone, gets none: the super-users do; an Administrator who is a super-user gets one', async () => {
    ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', 'pending')[0] });
    await expect(handler(OWN)).resolves.toEqual({ outcome: 'sent', mailCount: 2 });
    expect(recipients()).toEqual(['root1@example.com', 'root2@example.com']);

    ses.resetHistory();
    ddb.on(GetCommand, { Key: ADMIN_LINK }).resolves({ Item: linkItems(FIRST, 'sub-admin', 'admin', 'accepted')[0] });
    cognito.on(AdminGetUserCommand, { Username: 'sub-admin' }).rejects(notFound());
    await handler(OWN);
    expect(recipients()).toEqual(['root1@example.com', 'root2@example.com']);

    ses.resetHistory();
    admin();
    superusers(member('sub-admin', 'ada@example.com'), member('root-1', 'root1@example.com'));
    await handler(OWN);
    expect(recipients()).toEqual(['ada@example.com', 'root1@example.com']);
  });

  it('with nobody to write to, the run ends with the mark kept', async () => {
    superusers();
    await expect(handler(PLATFORM)).resolves.toEqual({ outcome: 'no_recipient', mailCount: 0 });
    expect(marks()).toHaveLength(1);
    expect(givenBack()).toEqual([]);
    expect(logLines()[0]).toMatchObject({ level: 'warn', outcome: 'no_recipient' });
  });

  it('a failure before any mail went gives the mark back and is thrown; once a mail has gone the mark stays', async () => {
    ses.on(SendEmailCommand).rejects(Object.assign(new Error('refused ada@example.com'), { name: 'MessageRejected' }));
    await expect(handler(OWN)).rejects.toThrow('The mail of a failing key was not sent: MessageRejected');
    expect(givenBack()).toEqual([expect.objectContaining({ Key: { PK: `KEYALERT#${FIRST}`, SK: '2026-12-02#spend_limit' }, UpdateExpression: 'SET #state = :failed, failedAt = :now' })]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', kind: 'key_alert', calendarId: FIRST, outcome: 'error', mailCount: 0, errorName: 'MessageRejected' })]);
    expect(output.join('')).not.toContain('example.com');

    ddb.resetHistory();
    ses.reset();
    ses.on(SendEmailCommand).resolvesOnce({ MessageId: 'ses-1' }).rejects(new Error('throttled'));
    await expect(handler(OWN)).rejects.toThrow('The mail of a failing key was not sent: Error');
    expect(givenBack()).toEqual([]);

    // A mark that cannot be given back does not hide the failure.
    ddb.resetHistory();
    ses.on(SendEmailCommand).rejects(new Error('throttled'));
    ddb.on(UpdateCommand).rejects(new Error('throttled too'));
    await expect(handler(OWN)).rejects.toThrow('The mail of a failing key was not sent: Error');

    // A failure before the mark gives nothing back.
    ddb.resetHistory();
    ddb.on(PutCommand).rejects(new Error('throttled'));
    await expect(handler(OWN)).rejects.toThrow('The mail of a failing key was not sent: Error');
    expect(givenBack()).toEqual([]);
  });

  it('an event that is not one sends nothing and logs only the paths of what is wrong', async () => {
    await expect(handler({ kind: 'key_alert', calendarId: 'studio', reason: 'rate_limit', sub: 'ada@example.com' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(mails()).toEqual([]);
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', kind: 'key_alert', outcome: 'invalid_event', problems: ['calendarId', 'reason', 'sub'] })]);
    expect(output.join('')).not.toContain('ada@example.com');
  });

  it("writes one log line with the calendar's identifier, the reason, the count, the languages and the message ids; no name, the calendar's neither, and no address", async () => {
    await handler(OWN, { awsRequestId: 'inv-1' });
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', requestId: 'inv-1', invocationId: 'inv-1', kind: 'key_alert', calendarId: FIRST, reason: 'spend_limit', outcome: 'sent', mailCount: 3, languages: ['en', 'it'], sesMessageIds: ['ses-1', 'ses-1', 'ses-1'] }),
    ]);
    const all = output.join('');
    for (const secret of ['example.com', 'Ada', 'Ambulatorio', 'Root', 'Radice', 'Calendar "', 'Calendario «', 'sk-ant']) expect(all).not.toContain(secret);
  });
});
