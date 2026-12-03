import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { SSMClient } from '@aws-sdk/client-ssm';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import type { HttpResponse } from '../../../src/lib/http';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, eventOf, linkItems, ROOT } from './personFixtures';

// The gate's rule for a calendar being deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2,
// step 1), played on every handler the lint rule of the gate is switched on for (eslint.config.js,
// GATED_HANDLERS): each answers `404 calendar_not_found` to a super-user, to the calendar's
// Administrator and to its User, and sends nothing to the table but the gate's reads, to Cognito,
// to Lambda or to Parameter Store. The one exception is the deletion itself, which a super-user may ask again.
const root = new URL('../../../../', import.meta.url);
const { GATED_HANDLERS } = (await import(/* @vite-ignore */ new URL('eslint.config.js', root).href)) as { GATED_HANDLERS: string[] };
const names = GATED_HANDLERS.map((file) => file.slice(file.lastIndexOf('/') + 1, -'.ts'.length)).sort();

const table = tableFake();
const cognito = mockClient(CognitoIdentityProviderClient);
const lambda = mockClient(LambdaClient);
const ssm = mockClient(SSMClient);

const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
// Every path field a route of a calendar has, so that a handler that checks its whole path before
// the gate finds it well made.
const PATH = {
  calendarId: X,
  userId: BOB,
  appointmentId: '01M70NR5E0Q7R2C9T5XH3KD8MV',
  typeId: '01M70NR5E0Q7R2C9T5XH3KD8MV',
  patternId: '01M70NR5E0Q7R2C9T5XH3KD8MV',
  windowId: '01M70NR5E0Q7R2C9T5XH3KD8MV',
  date: '2027-01-11',
};
type Handler = (event: APIGatewayProxyEventV2) => Promise<HttpResponse>;
const handlerOf = async (name: string) => ((await import(`../../../src/handlers/${name}.ts`)) as { handler: Handler }).handler;
const ask = async (name: string, sub: string, groups: string[] = []) => (await handlerOf(name))(eventOf(`ANY ${name}`, { sub, groups }, { body: { name: 'Studio Ada' }, pathParameters: PATH }));

beforeEach(() => {
  table.reset();
  [calendarItem(X, 'Studio Ada', ADA, 'deleting'), ...linkItems(X, ADA, 'admin', 'accepted'), ...linkItems(X, BOB, 'user', 'accepted')].forEach((item) => table.put(item));
  cognito.reset();
  lambda.reset();
  ssm.reset();
  vi.stubEnv('CALENDAR_KEYS_PATH', '/shared-calendar-test/calendar-anthropic-keys');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('MAIL_TABLE', 'mail');
  vi.stubEnv('MAIL_STAGE', 'on');
  vi.stubEnv('MAILER_FUNCTION', 'mailer');
  vi.stubEnv('USER_POOL_ID', 'eu-west-1_TEST');
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a calendar being deleted, on every gated handler', () => {
  it('the list holds the three routes of a calendar’s life', () => {
    expect(names).toEqual(expect.arrayContaining(['renameCalendar', 'deleteCalendar', 'inviteAdministrator']));
    expect(names.length).toBeGreaterThan(25);
  });

  it.each(names.filter((name) => name !== 'deleteCalendar'))('%s answers 404 calendar_not_found to a super-user, having read the calendar and nothing else', async (name) => {
    const response = await ask(name, ROOT, ['superuser']);
    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.body ?? '')).toEqual(NO_CALENDAR);
    expect(table.ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key)).toEqual([{ PK: 'CALENDARS', SK: X }]);
    expect(table.transactions()).toEqual([]);
    expect(cognito.calls()).toHaveLength(0);
    expect(lambda.calls()).toHaveLength(0);
    expect(ssm.calls()).toHaveLength(0);
  });

  it.each(names)('%s answers 404 calendar_not_found to the calendar’s Administrator and to its User', async (name) => {
    for (const sub of [ADA, BOB]) {
      const response = await ask(name, sub);
      expect(response.statusCode).toBe(404);
      expect(JSON.parse(response.body ?? '')).toEqual(NO_CALENDAR);
    }
    expect(table.transactions()).toEqual([]);
    expect(cognito.calls()).toHaveLength(0);
    expect(lambda.calls()).toHaveLength(0);
    expect(ssm.calls()).toHaveLength(0);
  });

  it('deleteCalendar alone lets a super-user in: the deletion asked again', async () => {
    lambda.onAnyCommand().resolves({ StatusCode: 202 });
    const response = await ask('deleteCalendar', ROOT, ['superuser']);
    expect(response.statusCode).toBe(202);
    expect(JSON.parse(response.body ?? '')).toEqual({ state: 'deleting' });
  });
});
