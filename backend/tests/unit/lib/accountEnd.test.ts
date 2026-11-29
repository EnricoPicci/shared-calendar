import { AdminDeleteUserCommand, AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand, CognitoIdentityProviderClient, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { endAccountIfUnlinked } from '../../../src/lib/accountEnd';
import * as calendarDb from '../../../src/lib/calendarDb';
import { tableFake } from './tableFake';

// The end of an account with no link (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4): the links
// on a table in memory, the accounts in a mocked Cognito.
const table = tableFake();
const cognito = mockClient(CognitoIdentityProviderClient);
const A = '01M6DMBE008N3QKX5R2D7W9VT4';
const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const ADA = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const ROOT = { id: '99999999-9999-4999-8999-999999999999', role: 'superuser' } as const;
const NOW = '2026-11-29T09:00:00.000Z';
const account = { UserPoolId: 'eu-west-1_TEST', Username: BOB };

beforeEach(async () => {
  table.reset();
  cognito.reset();
  cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [] });
  cognito.on(AdminUserGlobalSignOutCommand).resolves({});
  cognito.on(AdminDeleteUserCommand).resolves({});
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('USER_POOL_ID', 'eu-west-1_TEST');
  for (const [calendarId, name] of [[A, 'Studio'], [B, 'Piscina']] as const) {
    await calendarDb.createCalendar({ calendarId, name, administratorId: ADA, by: ROOT }, NOW);
    await calendarDb.inviteUser(calendarId, BOB, { id: ADA, role: 'admin' }, NOW);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('endAccountIfUnlinked', () => {
  it('a link left, of any state, in any calendar: kept, and Cognito is not asked anything', async () => {
    await calendarDb.acceptLink(A, BOB, NOW);
    await calendarDb.declineLink(B, BOB, NOW);
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('kept');
    await calendarDb.deleteLink(A, BOB);
    // The declined invitation alone is still a link.
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('kept');
    expect(cognito.calls()).toHaveLength(0);
  });

  it('the last link gone: the person is signed out everywhere and the account is deleted', async () => {
    await calendarDb.deleteLink(A, BOB);
    await calendarDb.deleteLink(B, BOB);
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('deleted');
    expect(cognito.calls().map((call) => [call.args[0].constructor.name, call.args[0].input])).toEqual([
      ['AdminListGroupsForUserCommand', account],
      ['AdminUserGlobalSignOutCommand', account],
      ['AdminDeleteUserCommand', account],
    ]);
  });

  it('a super-user with no link keeps the account; an account already gone is gone', async () => {
    await calendarDb.deleteLink(A, BOB);
    await calendarDb.deleteLink(B, BOB);
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'superuser' }] });
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('superuser');
    cognito.on(AdminListGroupsForUserCommand).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('gone');
    expect(cognito.commandCalls(AdminDeleteUserCommand)).toHaveLength(0);
  });

  it('an invitation that arrives while the links are read keeps the account', async () => {
    await calendarDb.deleteLink(A, BOB);
    await calendarDb.deleteLink(B, BOB);
    table.meanwhile(async () => {
      table.meanwhile(null);
      await calendarDb.inviteUser(B, BOB, { id: ADA, role: 'admin' }, NOW);
    });
    await expect(endAccountIfUnlinked(BOB)).resolves.toBe('kept');
    expect(cognito.calls()).toHaveLength(0);
  });
});
