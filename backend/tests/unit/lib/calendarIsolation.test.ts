import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import * as calendarDb from '../../../src/lib/calendarDb';
import * as mailDb from '../../../src/lib/mailDb';

// Two calendars in one table (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.1 and 10.5): every
// function of the two modules that know the tables, called for calendar A, reads and writes
// partitions of A only, and the same call for calendar B touches none of them. The functions of
// the links, a booking, a change, a cancellation and a removal also touch what belongs to no
// calendar: the list of the calendars, where each has its own item, and the person's own
// partitions, their lock, their links and their booked times, which start with `PERSON#`
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2). A person's partition is never a calendar's:
// the booked times of a person hold the times of every calendar of theirs, and the functions that
// read them for an answer (`readPersonBusy`) take no calendar and are not in this list.
//
// The erasing of a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2) is tried here by the
// partitions it names, as every other function. That it deletes nothing of another calendar, item
// by item, with both calendars full and a person linked to both, is proved on the table in memory:
// ./calendarLife.test.ts for the library's steps, ../handlers/eraser.test.ts for the whole run, the
// table `mail` and the accounts included.
const ddb = mockClient(DynamoDBDocumentClient);
const A = '01M6DMBE008N3QKX5R2D7W9VT4';
const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const TODAY = '2026-11-10';
const NOW = '2026-11-10T09:00:00.000Z';
const ADMIN = { id: 'sub-admin', role: 'admin' } as const;
const ID = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const PERSON = '22222222-2222-4222-8222-222222222222';
const allow = () => null;
const refuse = () => ({ error: 'slot_taken' as const });

// One call of each function, by its name, for the calendar given.
const CALLS: Record<string, (calendarId: string) => Promise<unknown>> = {
  getSettings: (c) => calendarDb.getSettings(c),
  putSettings: (c) => calendarDb.putSettings(c, { cancellationNoticeHours: 1, minBookingNoticeHours: 0, bookingHorizonDays: 7, maxFutureAppointmentsPerUser: null }, ADMIN, NOW),
  listTypes: (c) => calendarDb.listTypes(c),
  createType: (c) => calendarDb.createType(c, { typeId: ID, name: 'Visit', nameKey: 'visit' }, NOW, allow),
  renameType: (c) => calendarDb.renameType(c, ID, { name: 'Visit', nameKey: 'visit' }, NOW, allow),
  deleteType: (c) => calendarDb.deleteType(c, ID, TODAY, NOW, allow),
  listPatterns: (c) => calendarDb.listPatterns(c),
  createPattern: (c) => calendarDb.createPattern(c, { patternId: ID, weekday: 1, start: '09:00', end: '10:00', typeId: ID, validFrom: TODAY, validUntil: null }, TODAY, NOW, allow),
  updatePattern: (c) => calendarDb.updatePattern(c, { patternId: ID, weekday: 1, start: '09:00', end: '10:00', typeId: ID, validFrom: TODAY, validUntil: null }, TODAY, NOW, allow),
  deletePattern: (c) => calendarDb.deletePattern(c, ID, TODAY, NOW, allow),
  setOverride: (c) => calendarDb.setOverride(c, TODAY, [], ADMIN, TODAY, NOW, allow),
  deleteOverride: (c) => calendarDb.deleteOverride(c, TODAY, TODAY, NOW, allow),
  createOneOffWindow: (c) => calendarDb.createOneOffWindow(c, { windowId: ID, date: TODAY, start: '09:00', end: '10:00', typeId: ID }, ADMIN, TODAY, NOW, allow),
  deleteOneOffWindow: (c) => calendarDb.deleteOneOffWindow(c, ID, TODAY, NOW, allow),
  readCalendarRange: (c) => calendarDb.readCalendarRange(c, TODAY, TODAY),
  bookAppointment: (c) =>
    calendarDb.bookAppointment(c, { appointmentId: ID, eventId: ID, userId: 'sub-alice', start: NOW, end: NOW, note: null, by: ADMIN }, TODAY, NOW, refuse),
  listAppointments: (c) => calendarDb.listAppointments(c, { upcoming: true }, { owner: null, status: 'all' }, NOW),
  cancelAppointment: (c) => calendarDb.cancelAppointment(c, { appointmentId: ID, eventId: ID, by: ADMIN }, NOW, refuse),
  updateAppointmentNote: (c) => calendarDb.updateAppointmentNote(c, { appointmentId: ID, eventId: ID, by: ADMIN, note: null }, NOW, () => ({ error: 'appointment_not_found' as const })),
  changeAppointment: (c) => calendarDb.changeAppointment(c, { appointmentId: ID, newAppointmentId: ID, eventId: ID, start: NOW, end: NOW, note: undefined, by: ADMIN }, TODAY, NOW, refuse),
  removeUser: (c) => calendarDb.removeUser(c, PERSON, ADMIN, NOW, () => ID),
  withCalendarLock: (c) => calendarDb.withCalendarLock(c, async () => ({ write: [], result: null })),
  readCalendar: (c) => calendarDb.readCalendar(c),
  readLink: (c) => calendarDb.readLink(c, PERSON),
  linksOfCalendar: (c) => calendarDb.linksOfCalendar(c),
  inviteUser: (c) => calendarDb.inviteUser(c, PERSON, ADMIN, NOW),
  acceptLink: (c) => calendarDb.acceptLink(c, PERSON, NOW),
  declineLink: (c) => calendarDb.declineLink(c, PERSON, NOW),
  deleteLink: (c) => calendarDb.deleteLink(c, PERSON),
  getMailSettings: (c) => mailDb.getMailSettings(c),
  putMailSettings: (c) => mailDb.putMailSettings(c, { dailyEnabled: true, dailyHour: 7 }, 'admin', NOW),
  takeDailyMark: (c) => mailDb.takeDailyMark(c, TODAY, 'hour', NOW),
  finishDailyMark: (c) => mailDb.finishDailyMark(c, TODAY, NOW, { state: 'failed' }, NOW),
  takeKeyAlertMark: (c) => mailDb.takeKeyAlertMark(c, TODAY, 'refused', NOW),
  giveBackKeyAlertMark: (c) => mailDb.giveBackKeyAlertMark(c, TODAY, 'refused', NOW),
  countInvitation: (c) => mailDb.countInvitation(c, TODAY, NOW),
  renameCalendar: (c) => calendarDb.renameCalendar(c, 'Nuovo'),
  setPrivacyNotice: (c) => calendarDb.setPrivacyNotice(c, 'A notice'),
  setGlobalKeyAllowed: (c) => calendarDb.setGlobalKeyAllowed(c, false),
  setAssistantKey: (c) => calendarDb.setAssistantKey(c, { endsWith: 'wxyz', setAt: NOW, setBy: { id: PERSON, role: 'admin' }, responsibleAt: NOW }),
  removeAssistantKey: (c) => calendarDb.removeAssistantKey(c),
  markCalendarDeleting: (c) => calendarDb.markCalendarDeleting(c),
  markClosingMailSent: (c) => calendarDb.markClosingMailSent(c, NOW),
  markClosingMailRecipient: (c) => calendarDb.markClosingMailRecipient(c, PERSON),
  eraseCalendarPage: async (c) => {
    for (const kind of calendarDb.ERASE_KINDS) await calendarDb.eraseCalendarPage(c, kind);
  },
  deleteOldPage: async (c) => {
    for (const kind of calendarDb.RETENTION_KINDS) await calendarDb.deleteOldPage(c, kind, NOW);
  },
  eraseLinkUnderPerson: (c) => calendarDb.eraseLinkUnderPerson(c, PERSON),
  eraseLink: (c) => calendarDb.eraseLink(c, PERSON),
  eraseCalendarItself: (c) => calendarDb.eraseCalendarItself(c),
  eraseCalendarMailPage: (c) => mailDb.eraseCalendarMailPage(c),
};

// The functions of the erasing, which refuse a calendar that is not being deleted: for them the
// calendar read is one that is, with an appointment, booked, to erase.
const ERASING = new Set(['eraseCalendarPage', 'eraseLinkUnderPerson', 'eraseLink', 'eraseCalendarItself', 'eraseCalendarMailPage']);
function stubDeleting(): void {
  ddb.on(GetCommand).callsFake((input: { Key: { PK: string; SK: string } }) =>
    input.Key.PK === 'CALENDARS' ? { Item: { ...input.Key, name: 'Studio', nameKey: `studio ${input.Key.SK}`, state: 'deleting', administratorId: 'sub-admin', createdAt: NOW, createdBy: ADMIN } } : {},
  );
  ddb.on(QueryCommand).callsFake((input: { ExpressionAttributeValues: { ':pk': string } }) => {
    const pk = input.ExpressionAttributeValues[':pk'];
    return { Items: [pk.endsWith('#APPT') ? { PK: pk, SK: `${NOW}#${ID}`, userId: PERSON, start: NOW, status: 'booked' } : { PK: pk, SK: TODAY }] };
  });
}
const call = async (name: string, calendarId: string) => {
  if (ERASING.has(name)) stubDeleting();
  await CALLS[name]!(calendarId);
};

// Every partition key a call sent to DynamoDB: of a key, of an item, of a query, of each item of a
// transaction.
function partitions(): string[] {
  const of = (input: { Key?: { PK?: unknown }; Item?: { PK?: unknown }; ExpressionAttributeValues?: Record<string, unknown> }) =>
    [input.Key?.PK, input.Item?.PK, input.ExpressionAttributeValues?.[':pk']].filter((pk): pk is string => typeof pk === 'string');
  const single = [GetCommand, PutCommand, UpdateCommand, QueryCommand, DeleteCommand].flatMap((command) => ddb.commandCalls(command as typeof GetCommand).flatMap((call) => of(call.args[0].input)));
  const transacted = ddb
    .commandCalls(TransactWriteCommand)
    .flatMap((call) => call.args[0].input.TransactItems ?? [])
    .flatMap((item) => [item.Put, item.Update, item.Delete, item.ConditionCheck].flatMap((part) => (part ? of(part) : [])));
  return [...single, ...transacted];
}

// A partition of some calendar: one of its kinds, or its invitations of a day or the marks of the
// mails of its failing key in the table `mail`.
// The others belong to no calendar: a person's (`PERSON#…`), or the list of the calendars.
// A calendar's name is its own too: the erasing deletes the name of the calendar it erases.
const ofACalendar = (pk: string) => pk.startsWith('CAL#') || pk.startsWith('INVITES#') || pk.startsWith('KEYALERT#') || pk.startsWith('CALNAME#');
const ofCalendar = (pk: string, calendarId: string) => pk.startsWith(`CAL#${calendarId}#`) || pk === `INVITES#${calendarId}` || pk === `KEYALERT#${calendarId}` || pk === `CALNAME#studio ${calendarId.toLowerCase()}` || pk === `CALNAME#studio ${calendarId}`;

beforeEach(() => {
  ddb.reset();
  ddb.onAnyCommand().resolves({});
  vi.stubEnv('CALENDAR_TABLE', 'calendar');
  vi.stubEnv('MAIL_TABLE', 'mail');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('two calendars in one table', () => {
  it('every function that takes a calendar is tried here', () => {
    const takesCalendar = (module: object) =>
      Object.entries(module)
        .filter(([, value]) => typeof value === 'function' && /^(async )?(function \w*)?\(?calendarId\b/.test(String(value)))
        .map(([name]) => name);
    expect([...takesCalendar(calendarDb), ...takesCalendar(mailDb)].sort()).toEqual(Object.keys(CALLS).sort());
  });

  it.each(Object.keys(CALLS))('%s for calendar A touches no partition of a calendar but those of A', async (name) => {
    await call(name, A);
    const touched = partitions();
    expect(touched.length).toBeGreaterThan(0);
    for (const pk of touched.filter(ofACalendar)) expect(ofCalendar(pk, A), pk).toBe(true);
  });

  it.each(Object.keys(CALLS))('%s for calendar B touches no partition of a calendar that the same call for A touched', async (name) => {
    await call(name, A);
    const ofA = new Set(partitions());
    ddb.resetHistory();
    await call(name, B);
    const ofB = partitions();
    expect(ofB.length).toBe(ofA.size > 0 ? ofB.length : -1);
    for (const pk of ofB.filter(ofACalendar)) expect(ofA.has(pk), pk).toBe(false);
  });

  it('the writes that take a person\'s lock name the person\'s partitions and those of their calendar, and no other', async () => {
    for (const name of ['bookAppointment', 'changeAppointment', 'removeUser', 'inviteUser']) {
      ddb.resetHistory();
      await CALLS[name]!(A);
      const touched = partitions();
      expect(touched.some((pk) => pk.startsWith('PERSON#')), name).toBe(name !== 'changeAppointment');
      for (const pk of touched) expect(pk.startsWith(`CAL#${A}#`) || pk.startsWith('PERSON#') || pk === 'CALENDARS', `${name}: ${pk}`).toBe(true);
    }
  });
});
