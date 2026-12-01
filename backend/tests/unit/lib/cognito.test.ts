import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminListGroupsForUserCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  ListUsersInGroupCommand,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { createInvitedPerson, deletePerson, findPersonByEmail, getPerson, isSuperuserAccount, listSuperusers, peopleByIds, PersonNotFoundError, resendCognitoInvitation } from '../../../src/lib/cognito';

// The people, read in Cognito by identifier (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 4 and
// 4.2), and the two calls of an invitation, which start from the address
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1 and 5.3).
const cognito = mockClient(CognitoIdentityProviderClient);
const POOL = 'eu-west-1_TEST';
const ADA = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CARL = '33333333-3333-4333-8333-333333333333';

const notFound = () => new UserNotFoundException({ message: 'User does not exist.', $metadata: {} });
const attributes = (email: string, rest: Record<string, string> = {}) => [
  { Name: 'sub', Value: 'the-sub' },
  { Name: 'email', Value: email },
  { Name: 'email_verified', Value: 'true' },
  ...Object.entries(rest).map(([Name, Value]) => ({ Name, Value })),
];
const ADA_ATTRIBUTES = attributes('ada@example.com', { given_name: 'Ada', family_name: 'Rossi', address: 'Via Roma 1\n00100 Roma', locale: 'it' });
const ADA_PERSON = { id: ADA, email: 'ada@example.com', givenName: 'Ada', familyName: 'Rossi', address: 'Via Roma 1\n00100 Roma', language: 'it', signedIn: true };

beforeEach(() => {
  cognito.reset();
  cognito.on(AdminGetUserCommand).rejects(notFound());
  cognito.on(AdminGetUserCommand, { Username: ADA }).resolves({ UserAttributes: ADA_ATTRIBUTES });
  cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({ UserAttributes: attributes('bob@example.com') });
  vi.stubEnv('USER_POOL_ID', POOL);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPerson', () => {
  it('reads one account by its identifier: the address, the three details and the language', async () => {
    await expect(getPerson(ADA)).resolves.toEqual(ADA_PERSON);
    expect(cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input)).toEqual([{ UserPoolId: POOL, Username: ADA }]);
  });

  it('answers null for each detail not typed yet, and for no language', async () => {
    await expect(getPerson(BOB)).resolves.toEqual({ id: BOB, email: 'bob@example.com', givenName: null, familyName: null, address: null, language: null, signedIn: true });
  });

  it('an empty attribute is a detail not typed; a word that is not a language of the calendar is no language', async () => {
    cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({ UserAttributes: attributes('bob@example.com', { given_name: '', locale: 'fr' }) });
    await expect(getPerson(BOB)).resolves.toMatchObject({ givenName: null, language: null });
  });

  it('throws PersonNotFoundError when no account has the identifier', async () => {
    const failure = await getPerson(CARL).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(PersonNotFoundError);
    expect(failure).toMatchObject({ name: 'PersonNotFoundError', message: 'No account has this identifier' });
  });

  it('an account without an address, or with no attribute at all, is an ordinary error, not a missing person', async () => {
    cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({ UserAttributes: [{ Name: 'given_name', Value: 'Bob' }] });
    const failure = await getPerson(BOB).catch((err: unknown) => err);
    expect(failure).not.toBeInstanceOf(PersonNotFoundError);
    expect((failure as Error).message).toBe('An account has no e-mail address');
    cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({});
    await expect(getPerson(BOB)).rejects.toThrow('An account has no e-mail address');
  });

  it('throws any other failure as it came, a failure that is no object too', async () => {
    cognito.on(AdminGetUserCommand, { Username: ADA }).rejects(new Error('boom'));
    await expect(getPerson(ADA)).rejects.toThrow('boom');
    cognito.on(AdminGetUserCommand, { Username: ADA }).callsFake(() => Promise.reject(null));
    await expect(getPerson(ADA)).rejects.toBeNull();
  });

  it('fails clearly, calling nothing, when USER_POOL_ID is not set', async () => {
    vi.stubEnv('USER_POOL_ID', '');
    await expect(getPerson(ADA)).rejects.toThrow('USER_POOL_ID is not set');
    expect(cognito.calls()).toHaveLength(0);
  });
});

describe('signedIn', () => {
  it("is false only while the account waits for its first sign-in, with the temporary password of Cognito's invitation", async () => {
    cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({ UserAttributes: attributes('bob@example.com'), UserStatus: 'FORCE_CHANGE_PASSWORD' });
    await expect(getPerson(BOB)).resolves.toMatchObject({ signedIn: false });
    for (const status of ['CONFIRMED', 'RESET_REQUIRED'] as const) {
      cognito.on(AdminGetUserCommand, { Username: BOB }).resolves({ UserAttributes: attributes('bob@example.com'), UserStatus: status });
      await expect(getPerson(BOB)).resolves.toMatchObject({ signedIn: true });
    }
  });
});

describe('findPersonByEmail', () => {
  it('reads the account by the address in the place of its name, and answers the person with the identifier Cognito names', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'ada@example.com' }).resolves({ Username: ADA, UserAttributes: ADA_ATTRIBUTES, UserStatus: 'CONFIRMED' });
    await expect(findPersonByEmail('ada@example.com')).resolves.toEqual(ADA_PERSON);
    expect(cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input)).toEqual([{ UserPoolId: POOL, Username: 'ada@example.com' }]);
  });

  it('an account that has never signed in is found too, and says so', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'bob@example.com' }).resolves({ Username: BOB, UserAttributes: attributes('bob@example.com'), UserStatus: 'FORCE_CHANGE_PASSWORD' });
    await expect(findPersonByEmail('bob@example.com')).resolves.toMatchObject({ id: BOB, signedIn: false });
  });

  it('answers null when no account has the address', async () => {
    await expect(findPersonByEmail('nobody@example.com')).resolves.toBeNull();
  });

  it('an answer with no name, and any other failure, are thrown, a failure that is no object too', async () => {
    cognito.on(AdminGetUserCommand, { Username: 'ada@example.com' }).resolves({ UserAttributes: ADA_ATTRIBUTES });
    await expect(findPersonByEmail('ada@example.com')).rejects.toThrow('Cognito answered an account with no name');
    cognito.on(AdminGetUserCommand, { Username: 'ada@example.com' }).rejects(new Error('boom'));
    await expect(findPersonByEmail('ada@example.com')).rejects.toThrow('boom');
    cognito.on(AdminGetUserCommand, { Username: 'ada@example.com' }).callsFake(() => Promise.reject(null));
    await expect(findPersonByEmail('ada@example.com')).rejects.toBeNull();
  });
});

describe('createInvitedPerson', () => {
  it('makes the account with the address, verified, no password and no detail, has Cognito e-mail its invitation, and answers the new identifier', async () => {
    cognito.on(AdminCreateUserCommand).resolves({ User: { Username: CARL } });
    await expect(createInvitedPerson('carl@example.com')).resolves.toBe(CARL);
    expect(cognito.commandCalls(AdminCreateUserCommand).map((call) => call.args[0].input)).toEqual([
      {
        UserPoolId: POOL,
        Username: 'carl@example.com',
        DesiredDeliveryMediums: ['EMAIL'],
        UserAttributes: [
          { Name: 'email', Value: 'carl@example.com' },
          { Name: 'email_verified', Value: 'true' },
        ],
      },
    ]);
  });

  it('throws when Cognito answers no name, when the address got its account a moment ago, and on any other failure', async () => {
    cognito.on(AdminCreateUserCommand).resolves({});
    await expect(createInvitedPerson('carl@example.com')).rejects.toThrow('Cognito made an account and answered no name');
    const taken = Object.assign(new Error('User account already exists'), { name: 'UsernameExistsException' });
    cognito.on(AdminCreateUserCommand).rejects(taken);
    await expect(createInvitedPerson('carl@example.com')).rejects.toBe(taken);
  });
});

describe('resendCognitoInvitation', () => {
  it("asks Cognito to send its invitation again, by the address, with no attribute and no password", async () => {
    cognito.on(AdminCreateUserCommand).resolves({ User: { Username: BOB } });
    await expect(resendCognitoInvitation('bob@example.com')).resolves.toBeUndefined();
    expect(cognito.commandCalls(AdminCreateUserCommand).map((call) => call.args[0].input)).toEqual([
      { UserPoolId: POOL, Username: 'bob@example.com', MessageAction: 'RESEND', DesiredDeliveryMediums: ['EMAIL'] },
    ]);
  });

  it('throws any failure as it came', async () => {
    cognito.on(AdminCreateUserCommand).rejects(new Error('boom'));
    await expect(resendCognitoInvitation('bob@example.com')).rejects.toThrow('boom');
  });
});

describe('peopleByIds', () => {
  it('answers the people by identifier, one read an identifier, each identifier once', async () => {
    const people = await peopleByIds([ADA, BOB, ADA]);
    expect([...people.keys()]).toEqual([ADA, BOB]);
    expect(people.get(ADA)).toEqual(ADA_PERSON);
    expect(cognito.commandCalls(AdminGetUserCommand)).toHaveLength(2);
  });

  it('leaves out an identifier no account has', async () => {
    const people = await peopleByIds([CARL, BOB]);
    expect([...people.keys()]).toEqual([BOB]);
  });

  it('answers nobody, reading nothing, for no identifier', async () => {
    expect((await peopleByIds([])).size).toBe(0);
    expect(cognito.calls()).toHaveLength(0);
  });

  it('throws any other failure', async () => {
    cognito.on(AdminGetUserCommand, { Username: BOB }).rejects(new Error('boom'));
    await expect(peopleByIds([ADA, BOB])).rejects.toThrow('boom');
  });
});

// The end of an account with no link left (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4).
describe('deletePerson', () => {
  const account = { UserPoolId: POOL, Username: BOB };
  const sent = () => cognito.calls().map((call) => [call.args[0].constructor.name, call.args[0].input]);

  beforeEach(() => {
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [] });
    cognito.on(AdminUserGlobalSignOutCommand).resolves({});
    cognito.on(AdminDeleteUserCommand).resolves({});
  });

  it('skips the sign-out, and nothing else, where the local emulator has none (SKIP_GLOBAL_SIGN_OUT)', async () => {
    vi.stubEnv('SKIP_GLOBAL_SIGN_OUT', 'true');
    await expect(deletePerson(BOB)).resolves.toBe('deleted');
    expect(sent().map(([name]) => name)).toEqual(['AdminListGroupsForUserCommand', 'AdminDeleteUserCommand']);
  });

  it('reads the groups, signs the person out everywhere, then deletes the account, in this order, by identifier', async () => {
    await expect(deletePerson(BOB)).resolves.toBe('deleted');
    expect(sent()).toEqual([
      ['AdminListGroupsForUserCommand', account],
      ['AdminUserGlobalSignOutCommand', account],
      ['AdminDeleteUserCommand', account],
    ]);
  });

  it('an account in no group at all, or in another group, is deleted', async () => {
    cognito.on(AdminListGroupsForUserCommand).resolves({});
    await expect(deletePerson(BOB)).resolves.toBe('deleted');
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'testers' }] });
    await expect(deletePerson(BOB)).resolves.toBe('deleted');
    expect(cognito.commandCalls(AdminDeleteUserCommand)).toHaveLength(2);
  });

  it('a super-user is never deleted, nor signed out: the groups are read and nothing else is sent', async () => {
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'testers' }, { GroupName: 'superuser' }] });
    await expect(deletePerson(BOB)).resolves.toBe('superuser');
    expect(sent()).toEqual([['AdminListGroupsForUserCommand', account]]);
  });

  it.each([
    ['at the read of the groups', AdminListGroupsForUserCommand, 1],
    ['at the sign-out', AdminUserGlobalSignOutCommand, 2],
    ['at the deletion', AdminDeleteUserCommand, 3],
  ] as const)('an account that is not there %s is gone', async (_name, command, calls) => {
    cognito.on(command as typeof AdminDeleteUserCommand).rejects(notFound());
    await expect(deletePerson(BOB)).resolves.toBe('gone');
    expect(cognito.calls()).toHaveLength(calls);
  });

  it('any other failure is thrown as it is, and a failed sign-out deletes nothing', async () => {
    cognito.on(AdminUserGlobalSignOutCommand).rejects(new Error('boom'));
    await expect(deletePerson(BOB)).rejects.toThrow('boom');
    expect(cognito.commandCalls(AdminDeleteUserCommand)).toHaveLength(0);
  });
});

describe('isSuperuserAccount', () => {
  it('is true for a member of the group superuser, read by the identifier, whatever other group the account is in', async () => {
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'testers' }, { GroupName: 'superuser' }] });
    await expect(isSuperuserAccount(BOB)).resolves.toBe(true);
    expect(cognito.calls().map((call) => [call.args[0].constructor.name, call.args[0].input])).toEqual([['AdminListGroupsForUserCommand', { UserPoolId: POOL, Username: BOB }]]);
  });

  it('is false for an account in no group, in another group, or that is not there', async () => {
    cognito.on(AdminListGroupsForUserCommand).resolves({});
    await expect(isSuperuserAccount(BOB)).resolves.toBe(false);
    cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'testers' }] });
    await expect(isSuperuserAccount(BOB)).resolves.toBe(false);
    cognito.on(AdminListGroupsForUserCommand).rejects(notFound());
    await expect(isSuperuserAccount(BOB)).resolves.toBe(false);
  });

  it('throws any other failure as it came, a failure that is no object too', async () => {
    cognito.on(AdminListGroupsForUserCommand).rejects(new Error('boom'));
    await expect(isSuperuserAccount(BOB)).rejects.toThrow('boom');
    cognito.on(AdminListGroupsForUserCommand).callsFake(() => Promise.reject(null));
    await expect(isSuperuserAccount(BOB)).rejects.toBeNull();
  });
});

describe('client endpoint', () => {
  afterEach(() => {
    vi.resetModules();
  });

  it('uses COGNITO_ENDPOINT when it is set', async () => {
    vi.stubEnv('COGNITO_ENDPOINT', 'http://cognito:9229');
    vi.resetModules();
    const { cognitoClient } = await import('../../../src/lib/cognito');
    const endpoint = await cognitoClient.config.endpoint?.();
    expect(endpoint?.hostname).toBe('cognito');
    expect(endpoint?.port).toBe(9229);
  });

  it('leaves the SDK default when COGNITO_ENDPOINT is empty, as in the cloud', async () => {
    vi.stubEnv('COGNITO_ENDPOINT', '');
    vi.resetModules();
    const { cognitoClient } = await import('../../../src/lib/cognito');
    expect(cognitoClient.config.endpoint).toBeUndefined();
  });
});

describe('updatePersonDetails', () => {
  // This block reads what it needs itself, so that it stands whatever the head of the file imports.
  const load = async () => ({ ...(await import('@aws-sdk/client-cognito-identity-provider')), ...(await import('../../../src/lib/cognito')) });
  const DETAILS = { givenName: 'Ada', familyName: 'Verdi', address: 'Piazza Duomo 1\n20100 Milano' };

  it('writes the three details on the account of the identifier, and nothing else', async () => {
    const { AdminUpdateUserAttributesCommand, updatePersonDetails } = await load();
    cognito.on(AdminUpdateUserAttributesCommand).resolves({});
    await expect(updatePersonDetails(ADA, DETAILS)).resolves.toBeUndefined();
    expect(cognito.commandCalls(AdminUpdateUserAttributesCommand).map((call) => call.args[0].input)).toEqual([
      {
        UserPoolId: POOL,
        Username: ADA,
        UserAttributes: [
          { Name: 'given_name', Value: 'Ada' },
          { Name: 'family_name', Value: 'Verdi' },
          { Name: 'address', Value: 'Piazza Duomo 1\n20100 Milano' },
        ],
      },
    ]);
    expect(cognito.calls()).toHaveLength(1);
  });

  it('writes no postal address as an empty value, which takes the attribute away at Cognito', async () => {
    const { AdminUpdateUserAttributesCommand, updatePersonDetails } = await load();
    cognito.on(AdminUpdateUserAttributesCommand).resolves({});
    await updatePersonDetails(ADA, { ...DETAILS, address: null });
    expect(cognito.commandCalls(AdminUpdateUserAttributesCommand)[0]!.args[0].input.UserAttributes).toContainEqual({ Name: 'address', Value: '' });
  });

  it('throws PersonNotFoundError when no account has the identifier', async () => {
    const { AdminUpdateUserAttributesCommand, updatePersonDetails, PersonNotFoundError: NotFound } = await load();
    cognito.on(AdminUpdateUserAttributesCommand).rejects(notFound());
    await expect(updatePersonDetails(CARL, DETAILS)).rejects.toBeInstanceOf(NotFound);
  });

  it('throws any other failure as it is', async () => {
    const { AdminUpdateUserAttributesCommand, updatePersonDetails, PersonNotFoundError: NotFound } = await load();
    cognito.on(AdminUpdateUserAttributesCommand).rejects(new Error('boom'));
    const failure = await updatePersonDetails(ADA, DETAILS).catch((err: unknown) => err);
    expect(failure).not.toBeInstanceOf(NotFound);
    expect((failure as Error).message).toBe('boom');
  });
});

// The recipients of a closing mail (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
describe('listSuperusers', () => {
  it('reads the group superuser a page at a time to the end, each member as a person', async () => {
    cognito
      .on(ListUsersInGroupCommand)
      .resolvesOnce({ Users: [{ Username: ADA, Attributes: ADA_ATTRIBUTES, UserStatus: 'CONFIRMED' }], NextToken: 'page-2' })
      .resolvesOnce({ Users: [{ Username: BOB, Attributes: attributes('bob@example.com'), UserStatus: 'FORCE_CHANGE_PASSWORD' }] });

    await expect(listSuperusers()).resolves.toEqual([ADA_PERSON, { id: BOB, email: 'bob@example.com', givenName: null, familyName: null, address: null, language: null, signedIn: false }]);

    expect(cognito.commandCalls(ListUsersInGroupCommand).map((call) => call.args[0].input)).toEqual([
      { UserPoolId: POOL, GroupName: 'superuser', NextToken: undefined },
      { UserPoolId: POOL, GroupName: 'superuser', NextToken: 'page-2' },
    ]);
  });

  it('a group with nobody is an empty list', async () => {
    cognito.on(ListUsersInGroupCommand).resolves({});
    await expect(listSuperusers()).resolves.toEqual([]);
  });

  it('a member without a name, and any failure of Cognito, are thrown', async () => {
    cognito.on(ListUsersInGroupCommand).resolvesOnce({ Users: [{ Attributes: ADA_ATTRIBUTES }] }).rejects(new Error('throttled'));
    await expect(listSuperusers()).rejects.toThrow('Cognito answered an account with no name');
    await expect(listSuperusers()).rejects.toThrow('throttled');
  });
});
