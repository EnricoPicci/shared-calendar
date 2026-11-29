import { AdminGetUserCommand, CognitoIdentityProviderClient, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { getPerson, peopleByIds, PersonNotFoundError } from '../../../src/lib/cognito';

// The people, read in Cognito by identifier (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 4 and 4.2).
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
const ADA_PERSON = { id: ADA, email: 'ada@example.com', givenName: 'Ada', familyName: 'Rossi', address: 'Via Roma 1\n00100 Roma', language: 'it' };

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
    await expect(getPerson(BOB)).resolves.toEqual({ id: BOB, email: 'bob@example.com', givenName: null, familyName: null, address: null, language: null });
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
