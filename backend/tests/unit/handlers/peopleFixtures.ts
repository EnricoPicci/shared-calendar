import { AdminGetUserCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';

// Shared by the tests of the handlers that name a person in an answer: the Administrator's
// answers read the first and last names of the calendar's Users in Cognito, by identifier, once
// per answer (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5). Who the Users are comes from the
// links of ./accessFixtures.

export const USER_POOL = 'eu-west-1_TEST';

/** An account as AdminGetUser answers it: its name in the pool is the person's identifier. */
export const account = (id: string, givenName: string, familyName: string, email = `${id.replace(/^sub-/, '')}@example.com`) => ({
  Username: id,
  UserStatus: 'CONFIRMED' as const,
  UserAttributes: [
    { Name: 'sub', Value: id },
    { Name: 'given_name', Value: givenName },
    { Name: 'family_name', Value: familyName },
    { Name: 'email', Value: email },
    { Name: 'address', Value: 'Via Roma 1' },
  ],
});

export const ALICE_USER = { userId: 'sub-alice', givenName: 'Alice', familyName: 'Rossi' };
export const BOB_USER = { userId: 'sub-bob', givenName: 'Bob', familyName: 'Bianchi' };
const ACCOUNTS = [account('sub-alice', 'Alice', 'Rossi'), account('sub-bob', 'Bob', 'Bianchi'), account('sub-admin', 'Ada', 'Admin')];

const noAccount = () => Object.assign(new Error('User does not exist.'), { name: 'UserNotFoundException' });

/**
 * The mocked Cognito with the accounts of alice, bob and admin; any other identifier has no
 * account. `reset` puts that directory back and sets the pool's variable; `reads` lists the
 * identifiers read, one read per User of the calendar in an answer that names people.
 */
export function directory() {
  const cognito = mockClient(CognitoIdentityProviderClient);
  const reset = (accounts: ReturnType<typeof account>[] = ACCOUNTS) => {
    cognito.reset();
    cognito.on(AdminGetUserCommand).rejects(noAccount());
    for (const one of accounts) cognito.on(AdminGetUserCommand, { Username: one.Username }).resolves(one);
    vi.stubEnv('USER_POOL_ID', USER_POOL);
  };
  const reads = () => cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input.Username);
  return { cognito, reset, reads };
}
