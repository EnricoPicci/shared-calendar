import { CognitoIdentityProviderClient, ListUsersInGroupCommand } from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';

// Shared by the tests of the handlers that name a person in an answer: the Administrator's
// answers read the Users' first and last names in Cognito, by identifier, once per answer
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5).

export const USER_POOL = 'eu-west-1_TEST';

/** A member of a group as ListUsersInGroup answers it: the `sub` is `sub-<username>` unless given. */
export const member = (username: string, givenName: string, familyName: string, sub = `sub-${username}`) => ({
  Username: username,
  UserCreateDate: new Date('2026-11-01T08:00:00.000Z'),
  UserStatus: 'CONFIRMED' as const,
  Attributes: [
    { Name: 'sub', Value: sub },
    { Name: 'given_name', Value: givenName },
    { Name: 'family_name', Value: familyName },
    { Name: 'email', Value: `${username}@example.com` },
    { Name: 'address', Value: 'Via Roma 1' },
  ],
});

export const ALICE_USER = { userId: 'sub-alice', givenName: 'Alice', familyName: 'Rossi' };
export const BOB_USER = { userId: 'sub-bob', givenName: 'Bob', familyName: 'Bianchi' };
const USERS = [member('alice', 'Alice', 'Rossi'), member('bob', 'Bob', 'Bianchi')];
const ADMINS = [member('admin', 'Ada', 'Admin')];

/**
 * The mocked Cognito with alice and bob in group `user` and admin in group `admin`. `reset` puts
 * that directory back and sets the pool's variable; `listings` counts the reads of group `user`,
 * one per answer that names people.
 */
export function directory() {
  const cognito = mockClient(CognitoIdentityProviderClient);
  const reset = (users: object[] = USERS, admins: object[] = ADMINS) => {
    cognito.reset();
    cognito.on(ListUsersInGroupCommand, { GroupName: 'user' }).resolves({ Users: users });
    cognito.on(ListUsersInGroupCommand, { GroupName: 'admin' }).resolves({ Users: admins });
    vi.stubEnv('USER_POOL_ID', USER_POOL);
  };
  const listings = (group: 'user' | 'admin' = 'user') => cognito.commandCalls(ListUsersInGroupCommand).filter((call) => call.args[0].input.GroupName === group).length;
  return { cognito, reset, listings };
}
