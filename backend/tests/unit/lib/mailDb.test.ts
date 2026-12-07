import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { countInvitation, countMailRequest, eraseCalendarMailPage, finishDailyMark, getMailSettings, giveBackKeyAlertMark, mailConfig, MailConfigError, putMailSettings, takeDailyMark, takeKeyAlertMark } from '../../../src/lib/mailDb';

// The calendar every call of these tests names.
const CAL = '00000000000000000000000000';

// The table `mail` (docs/EMAIL_ARCHITECTURE.md section 10.1).
const ddb = mockClient(DynamoDBDocumentClient);
const NOW = '2026-11-25T10:00:00.000Z';

beforeEach(() => {
  ddb.reset();
  vi.stubEnv('MAIL_TABLE', 'mail');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('mailConfig', () => {
  it('answers the table and the time zone', () => {
    expect(mailConfig()).toEqual({ table: 'mail', timeZone: 'Europe/Rome' });
  });

  it('throws MailConfigError without MAIL_TABLE', () => {
    vi.stubEnv('MAIL_TABLE', '');
    expect(() => mailConfig()).toThrow(MailConfigError);
    expect(() => mailConfig()).toThrow('MAIL_TABLE is not set');
  });

  it('throws MailConfigError for a time zone that is not one, or none', () => {
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    expect(() => mailConfig()).toThrow('CALENDAR_TIME_ZONE is not a valid time zone: "Mars/Olympus"');
    delete process.env.CALENDAR_TIME_ZONE;
    expect(() => mailConfig()).toThrow('CALENDAR_TIME_ZONE is not a valid time zone: null');
  });
});

describe('countMailRequest', () => {
  it('adds one to the counter of the sub and the local date, below the limit, kept two days', async () => {
    ddb.on(UpdateCommand).resolves({});

    await expect(countMailRequest('sub-alice', '2026-11-25', NOW)).resolves.toBe(true);

    expect(ddb.commandCalls(UpdateCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Key: { PK: 'QUOTA#sub-alice', SK: '2026-11-25' },
      UpdateExpression: 'SET #count = if_not_exists(#count, :zero) + :one, expiresAt = :expiresAt',
      ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
      ExpressionAttributeNames: { '#count': 'count' },
      ExpressionAttributeValues: { ':zero': 0, ':one': 1, ':limit': 5, ':expiresAt': Date.parse(NOW) / 1000 + 2 * 86_400 },
    });
  });

  it('answers false when the condition fails: the day has its five', async () => {
    ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    await expect(countMailRequest('sub-alice', '2026-11-25', NOW)).resolves.toBe(false);
  });

  it('throws any other failure as it came', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'AccessDeniedException' });
    ddb.on(UpdateCommand).rejects(denied);
    await expect(countMailRequest('sub-alice', '2026-11-25', NOW)).rejects.toBe(denied);
  });

  it('throws MailConfigError, calling nothing, without its table', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    await expect(countMailRequest('sub-alice', '2026-11-25', NOW)).rejects.toBeInstanceOf(MailConfigError);
    expect(ddb.calls()).toHaveLength(0);
  });
});

// A calendar's invitations of the day (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1 and 10.5).
describe('countInvitation', () => {
  it('adds one to the counter of the calendar and the local date, below the 20 of a day, kept two days', async () => {
    ddb.on(UpdateCommand).resolves({});

    await expect(countInvitation(CAL, '2026-11-25', NOW)).resolves.toBe(true);

    expect(ddb.commandCalls(UpdateCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Key: { PK: `INVITES#${CAL}`, SK: '2026-11-25' },
      UpdateExpression: 'SET #count = if_not_exists(#count, :zero) + :one, expiresAt = :expiresAt',
      ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
      ExpressionAttributeNames: { '#count': 'count' },
      ExpressionAttributeValues: { ':zero': 0, ':one': 1, ':limit': 20, ':expiresAt': Date.parse(NOW) / 1000 + 2 * 86_400 },
    });
  });

  it('answers false when the condition fails: the calendar has its twenty', async () => {
    ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    await expect(countInvitation(CAL, '2026-11-25', NOW)).resolves.toBe(false);
  });

  it('throws any other failure as it came', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'AccessDeniedException' });
    ddb.on(UpdateCommand).rejects(denied);
    await expect(countInvitation(CAL, '2026-11-25', NOW)).rejects.toBe(denied);
  });

  it('throws MailConfigError, calling nothing, without its table', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    await expect(countInvitation(CAL, '2026-11-25', NOW)).rejects.toBeInstanceOf(MailConfigError);
    expect(ddb.calls()).toHaveLength(0);
  });
});

const conditionFailed = () => new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
const KEPT_400_DAYS = Date.parse(NOW) / 1000 + 400 * 86_400;

describe('getMailSettings and putMailSettings', () => {
  it('answers the defaults, switched on at 07:00, until the first save, with a consistent read', async () => {
    ddb.on(GetCommand).resolves({});
    await expect(getMailSettings(CAL)).resolves.toEqual({ dailyEnabled: true, dailyHour: 7 });
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toEqual({ TableName: 'mail', Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' }, ConsistentRead: true });
  });

  it('answers the two values saved, never who saved them', async () => {
    ddb.on(GetCommand).resolves({ Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', dailyEnabled: false, dailyHour: 18, updatedAt: NOW, updatedBy: 'sub-admin' } });
    await expect(getMailSettings(CAL)).resolves.toEqual({ dailyEnabled: false, dailyHour: 18 });
  });

  it('saves both values with the moment and the identifier of who saved them, in one write, and answers them', async () => {
    ddb.on(PutCommand).resolves({});
    await expect(putMailSettings(CAL, { dailyEnabled: false, dailyHour: 6 }, 'sub-admin', NOW)).resolves.toEqual({ dailyEnabled: false, dailyHour: 6 });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', dailyEnabled: false, dailyHour: 6, updatedAt: NOW, updatedBy: 'sub-admin' },
    });
  });

  it('calls nothing without its table', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    await expect(getMailSettings(CAL)).rejects.toBeInstanceOf(MailConfigError);
    await expect(putMailSettings(CAL, { dailyEnabled: true, dailyHour: 7 }, 'admin', NOW)).rejects.toBeInstanceOf(MailConfigError);
    expect(ddb.calls()).toHaveLength(0);
  });
});

// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('takeDailyMark (6.2)', () => {
  const AGAIN = '#state = :failed OR (#state = :sending AND startedAt < :staleBefore)';

  it('at the chosen hour: writes the mark sending, if absent or to take again, kept 400 days', async () => {
    ddb.on(PutCommand).resolves({});
    await expect(takeDailyMark(CAL, '2026-11-25', 'hour', NOW)).resolves.toEqual({ taken: true, startedAt: NOW });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Item: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-25', state: 'sending', startedAt: NOW, expiresAt: KEPT_400_DAYS },
      ConditionExpression: `attribute_not_exists(PK) OR ${AGAIN}`,
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: { ':failed': 'failed', ':sending': 'sending', ':staleBefore': '2026-11-25T09:50:00.000Z' },
    });
    expect(ddb.commandCalls(GetCommand)).toHaveLength(0);
  });

  it('at a later hour: takes only a mark to take again, never writes an absent one', async () => {
    ddb.on(PutCommand).resolves({});
    await takeDailyMark(CAL, '2026-11-25', 'retry', NOW);
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.ConditionExpression).toBe(AGAIN);
  });

  it.each([
    [{ Item: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-25', state: 'sent' } }, 'sent'],
    [{ Item: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-25', state: 'sending' } }, 'sending'],
    [{}, null],
  ])('when the condition fails, reads the mark to say what stopped the run: %j', async (read, state) => {
    ddb.on(PutCommand).rejects(conditionFailed());
    ddb.on(GetCommand).resolves(read);
    await expect(takeDailyMark(CAL, '2026-11-25', 'retry', NOW)).resolves.toEqual({ taken: false, state });
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toEqual({ TableName: 'mail', Key: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-25' }, ConsistentRead: true });
  });

  it('throws any other failure as it came', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'AccessDeniedException' });
    ddb.on(PutCommand).rejects(denied);
    await expect(takeDailyMark(CAL, '2026-11-25', 'hour', NOW)).rejects.toBe(denied);
  });
});

// Test names: section numbers are those of docs/EMAIL_ARCHITECTURE.md.
describe('finishDailyMark (6.2)', () => {
  const STARTED = '2026-11-25T09:59:00.000Z';

  it('sent: the message ids and the counts, only while the mark is still this run\'s own', async () => {
    ddb.on(UpdateCommand).resolves({});
    await expect(finishDailyMark(CAL, '2026-11-25', STARTED, { state: 'sent', sesMessageIds: ['m1', 'm2'], appointmentCount: 3, backupCount: 40 }, NOW)).resolves.toBe(true);
    expect(ddb.commandCalls(UpdateCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Key: { PK: 'CAL#00000000000000000000000000#DAILY', SK: '2026-11-25' },
      UpdateExpression: 'SET #state = :state, finishedAt = :now, expiresAt = :expiresAt, sesMessageIds = :ids, appointmentCount = :count, backupCount = :backup',
      ConditionExpression: '#state = :sending AND startedAt = :startedAt',
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: { ':state': 'sent', ':now': NOW, ':expiresAt': KEPT_400_DAYS, ':sending': 'sending', ':startedAt': STARTED, ':ids': ['m1', 'm2'], ':count': 3, ':backup': 40 },
    });
  });

  it('failed: the state and the moment only', async () => {
    ddb.on(UpdateCommand).resolves({});
    await finishDailyMark(CAL, '2026-11-25', STARTED, { state: 'failed' }, NOW);
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.UpdateExpression).toBe('SET #state = :state, finishedAt = :now, expiresAt = :expiresAt');
    expect(input.ExpressionAttributeValues).toEqual({ ':state': 'failed', ':now': NOW, ':expiresAt': KEPT_400_DAYS, ':sending': 'sending', ':startedAt': STARTED });
  });

  it('answers false when another run took the mark meanwhile, and throws any other failure', async () => {
    ddb.on(UpdateCommand).rejects(conditionFailed());
    await expect(finishDailyMark(CAL, '2026-11-25', STARTED, { state: 'failed' }, NOW)).resolves.toBe(false);
    const denied = new Error('denied');
    ddb.on(UpdateCommand).rejects(denied);
    await expect(finishDailyMark(CAL, '2026-11-25', STARTED, { state: 'failed' }, NOW)).rejects.toBe(denied);
  });
});

// The mark of the mail of a failing key (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 6.4 and 9).
describe('the mark of the mail of a failing key', () => {
  it('is taken in one conditional write, for a calendar and for the platform, kept 400 days: absent, or given back', async () => {
    ddb.on(PutCommand).resolves({});
    await expect(takeKeyAlertMark(CAL, '2026-11-25', 'spend_limit', NOW)).resolves.toBe(true);
    await expect(takeKeyAlertMark(null, '2026-11-25', 'refused', NOW)).resolves.toBe(true);
    const [own, platform] = ddb.commandCalls(PutCommand).map((call) => call.args[0].input);
    expect(own).toEqual({
      TableName: 'mail',
      Item: { PK: `KEYALERT#${CAL}`, SK: '2026-11-25#spend_limit', state: 'sent', sentAt: NOW, expiresAt: Math.floor(Date.parse(NOW) / 1000) + 400 * 24 * 60 * 60 },
      ConditionExpression: 'attribute_not_exists(PK) OR #state = :failed',
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: { ':failed': 'failed' },
    });
    expect(platform!.Item).toMatchObject({ PK: 'KEYALERT#GLOBAL', SK: '2026-11-25#refused' });
  });

  it('is not taken when it is there, and any other failure is thrown', async () => {
    ddb.on(PutCommand).rejects(new ConditionalCheckFailedException({ message: 'there', $metadata: {} }));
    await expect(takeKeyAlertMark(CAL, '2026-11-25', 'spend_limit', NOW)).resolves.toBe(false);
    ddb.on(PutCommand).rejects(new Error('throttled'));
    await expect(takeKeyAlertMark(CAL, '2026-11-25', 'spend_limit', NOW)).rejects.toThrow('throttled');
  });

  it('is given back as failed, by an update of the item', async () => {
    ddb.on(UpdateCommand).resolves({});
    await giveBackKeyAlertMark(null, '2026-11-25', 'spend_limit', NOW);
    expect(ddb.commandCalls(UpdateCommand)[0]!.args[0].input).toEqual({
      TableName: 'mail',
      Key: { PK: 'KEYALERT#GLOBAL', SK: '2026-11-25#spend_limit' },
      UpdateExpression: 'SET #state = :failed, failedAt = :now',
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: { ':failed': 'failed', ':now': NOW },
    });
  });
});

// The erasing of a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
describe('eraseCalendarMailPage', () => {
  const partition = (pk: string) => ({ ExpressionAttributeValues: { ':pk': pk } });
  const deletes = () => ddb.commandCalls(DeleteCommand).map((call) => call.args[0].input);

  beforeEach(() => {
    ddb.on(QueryCommand).resolves({ Items: [] });
    ddb.on(DeleteCommand).resolves({});
  });

  it('nothing of the calendar: its four partitions read, each consistently and a page at most, nothing deleted', async () => {
    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 0, more: false });
    expect(ddb.commandCalls(QueryCommand).map((call) => call.args[0].input)).toEqual(
      [`CAL#${CAL}#SETTINGS`, `CAL#${CAL}#DAILY`, `INVITES#${CAL}`, `KEYALERT#${CAL}`].map((pk) => ({ TableName: 'mail', KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': pk }, ConsistentRead: true, Limit: 25 })),
    );
    expect(deletes()).toEqual([]);
  });

  it('the first partition that holds something: its items read are deleted, each by its key, and more is answered', async () => {
    ddb.on(QueryCommand, partition(`CAL#${CAL}#DAILY`)).resolves({ Items: [{ PK: `CAL#${CAL}#DAILY`, SK: '2026-11-24', state: 'sent' }, { PK: `CAL#${CAL}#DAILY`, SK: '2026-11-25', state: 'failed' }] });
    ddb.on(QueryCommand, partition(`INVITES#${CAL}`)).resolves({ Items: [{ PK: `INVITES#${CAL}`, SK: '2026-11-25', count: 3 }] });

    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 2, more: true });

    expect(deletes()).toEqual([
      { TableName: 'mail', Key: { PK: `CAL#${CAL}#DAILY`, SK: '2026-11-24' } },
      { TableName: 'mail', Key: { PK: `CAL#${CAL}#DAILY`, SK: '2026-11-25' } },
    ]);
    // The invitations' counts wait for the next call.
    expect(ddb.commandCalls(QueryCommand)).toHaveLength(2);
  });

  it('the settings, then the counts of invitations, a call each', async () => {
    // What the table holds, read again at every call: a delete takes its item away.
    const held = [{ PK: `CAL#${CAL}#SETTINGS`, SK: 'SETTINGS', dailyEnabled: true }, { PK: `INVITES#${CAL}`, SK: '2026-11-25', count: 3 }];
    ddb.on(QueryCommand).callsFake((input: { ExpressionAttributeValues: { ':pk': string } }) => ({ Items: held.filter((item) => item.PK === input.ExpressionAttributeValues[':pk']) }));
    ddb.on(DeleteCommand).callsFake((input: { Key: { PK: string } }) => void held.splice(held.findIndex((item) => item.PK === input.Key.PK), 1));

    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 1, more: true });
    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 1, more: true });
    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 0, more: false });
    expect(deletes().map((input) => input.Key)).toEqual([{ PK: `CAL#${CAL}#SETTINGS`, SK: 'SETTINGS' }, { PK: `INVITES#${CAL}`, SK: '2026-11-25' }]);
  });

  it('the marks of the mails of its failing key go last', async () => {
    ddb.on(QueryCommand, partition(`KEYALERT#${CAL}`)).resolves({ Items: [{ PK: `KEYALERT#${CAL}`, SK: '2026-11-25#refused', state: 'sent' }] });
    await expect(eraseCalendarMailPage(CAL)).resolves.toEqual({ deleted: 1, more: true });
    expect(deletes()).toEqual([{ TableName: 'mail', Key: { PK: `KEYALERT#${CAL}`, SK: '2026-11-25#refused' } }]);
  });

  it('a delete that fails is thrown', async () => {
    ddb.on(QueryCommand, partition(`CAL#${CAL}#DAILY`)).resolves({ Items: [{ PK: `CAL#${CAL}#DAILY`, SK: '2026-11-24' }] });
    ddb.on(DeleteCommand).rejects(new Error('throttled'));
    await expect(eraseCalendarMailPage(CAL)).rejects.toThrow('throttled');
  });
});
