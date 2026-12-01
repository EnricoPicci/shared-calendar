import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminListGroupsForUserCommand,
  AdminUpdateUserAttributesCommand,
  AdminUserGlobalSignOutCommand,
  type AttributeType,
  CognitoIdentityProviderClient,
  ListUsersInGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { readLanguage, type Language } from '@shared-calendar/shared';
import { SUPERUSER_GROUP } from './access';

// The people, in Cognito, the only store of people (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 4). A person signs in with their e-mail address and is named everywhere else by the identifier
// Cognito makes for the account, which is the account's own name in the pool and the `sub` of its
// tokens: every function here takes that identifier, but the two an invitation needs, which start
// from the address typed.

/** No account has the identifier. */
export class PersonNotFoundError extends Error {
  constructor() {
    super('No account has this identifier');
    this.name = 'PersonNotFoundError';
  }
}

// Built once per container and reused across invocations. COGNITO_ENDPOINT points at
// cognito-local; in the cloud the template sets it to '' and the SDK default applies.
export const cognitoClient = new CognitoIdentityProviderClient({
  endpoint: process.env.COGNITO_ENDPOINT || undefined,
});

function userPoolId(): string {
  const id = process.env.USER_POOL_ID;
  if (!id) throw new Error('USER_POOL_ID is not set');
  return id;
}

/**
 * A person as Cognito holds them: the address they sign in with, the three details they type
 * themself (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2), each null until typed, and their
 * language, null when the account holds none or a word that is not a language of the calendar
 * (docs/MULTILANGUAGE_ARCHITECTURE.md section 4.1). `signedIn` is false while the account still
 * waits for its first sign-in, with the temporary password of Cognito's invitation.
 */
export type Person = {
  id: string;
  email: string;
  givenName: string | null;
  familyName: string | null;
  address: string | null;
  language: Language | null;
  signedIn: boolean;
};

// The state Cognito gives an account made by an invitation until its person has chosen a password.
const WAITING_FOR_FIRST_SIGN_IN = 'FORCE_CHANGE_PASSWORD';

function toPerson(id: string, attributes: AttributeType[] | undefined, status: string | undefined): Person {
  const value = (name: string) => attributes?.find((attribute) => attribute.Name === name)?.Value || null;
  const email = value('email');
  // The address is the sign-in name: an account without one is a broken directory, an ordinary
  // error (a 500), not a missing person.
  if (email === null) throw new Error('An account has no e-mail address');
  return {
    id,
    email,
    givenName: value('given_name'),
    familyName: value('family_name'),
    address: value('address'),
    language: readLanguage(value('locale')),
    signedIn: status !== WAITING_FOR_FIRST_SIGN_IN,
  };
}

/** One person, by identifier: one read of one account. PersonNotFoundError when no account has it. */
export async function getPerson(id: string): Promise<Person> {
  try {
    const result = await cognitoClient.send(new AdminGetUserCommand({ UserPoolId: userPoolId(), Username: id }));
    return toPerson(id, result.UserAttributes, result.UserStatus);
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') throw new PersonNotFoundError();
    throw err;
  }
}

/**
 * The people some identifiers name, by identifier: one read an identifier, at the same time. An
 * identifier no account has is left out, so that an answer is not refused for an account that
 * went a moment ago; any other failure is thrown.
 */
export async function peopleByIds(ids: Iterable<string>): Promise<Map<string, Person>> {
  const found = await Promise.all(
    [...new Set(ids)].map((id) =>
      getPerson(id).catch((err: unknown) => {
        if (err instanceof PersonNotFoundError) return null;
        throw err;
      }),
    ),
  );
  return new Map(found.filter((person): person is Person => person !== null).map((person) => [person.id, person]));
}

/**
 * The person who signs in with an address, or null when no account has it. Cognito takes the
 * address in the place of the account's name and answers the identifier
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 14.1). The address is given as the API takes every
 * address, trimmed and in lower case.
 */
export async function findPersonByEmail(email: string): Promise<Person | null> {
  try {
    const result = await cognitoClient.send(new AdminGetUserCommand({ UserPoolId: userPoolId(), Username: email }));
    if (!result.Username) throw new Error('Cognito answered an account with no name');
    return toPerson(result.Username, result.UserAttributes, result.UserStatus);
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') return null;
    throw err;
  }
}

/**
 * Makes the account of an invited person (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1): the
 * address, verified since an Administrator typed it and the invitation proves it, no password and
 * no detail. Cognito makes a temporary password and e-mails its invitation. Answers the new
 * account's identifier. An address that got its account a moment ago is thrown, as any failure.
 */
export async function createInvitedPerson(email: string): Promise<string> {
  const result = await cognitoClient.send(
    new AdminCreateUserCommand({
      UserPoolId: userPoolId(),
      Username: email,
      DesiredDeliveryMediums: ['EMAIL'],
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'email_verified', Value: 'true' },
      ],
    }),
  );
  const id = result.User?.Username;
  if (!id) throw new Error('Cognito made an account and answered no name');
  return id;
}

/**
 * Has Cognito send its invitation again, with a new temporary password, to an account that still
 * waits for its first sign-in (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.3). Cognito takes the
 * address here, not the identifier.
 */
export async function resendCognitoInvitation(email: string): Promise<void> {
  await cognitoClient.send(new AdminCreateUserCommand({ UserPoolId: userPoolId(), Username: email, MessageAction: 'RESEND', DesiredDeliveryMediums: ['EMAIL'] }));
}

/**
 * Every super-user: the members of the group `superuser`, read a page at a time to the end, each
 * as a person. The closing mail of a deleted calendar goes to each of them
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 2).
 */
export async function listSuperusers(): Promise<Person[]> {
  const people: Person[] = [];
  let next: string | undefined;
  do {
    const page = await cognitoClient.send(new ListUsersInGroupCommand({ UserPoolId: userPoolId(), GroupName: SUPERUSER_GROUP, NextToken: next }));
    for (const user of page.Users ?? []) {
      if (!user.Username) throw new Error('Cognito answered an account with no name');
      people.push(toPerson(user.Username, user.Attributes, user.UserStatus));
    }
    next = page.NextToken;
  } while (next);
  return people;
}

/**
 * Whether an account is a super-user's: a member of the group `superuser`, read in Cognito by the
 * identifier. False for an account that is in no group, in another one, or is not there. Asked
 * before a person is made a calendar's Administrator, which a super-user cannot be: the token of
 * the caller says nothing of somebody else's account.
 */
export async function isSuperuserAccount(id: string): Promise<boolean> {
  try {
    const { Groups } = await cognitoClient.send(new AdminListGroupsForUserCommand({ UserPoolId: userPoolId(), Username: id }));
    return Groups?.some((group) => group.GroupName === SUPERUSER_GROUP) ?? false;
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') return false;
    throw err;
  }
}

/** The three details a person types about themself; the postal address is null when they give none. */
export type PersonDetails = { givenName: string; familyName: string; address: string | null };

/**
 * Stores a person's three details, replacing the stored ones
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2). The caller has checked each by the rules of
 * `shared/`: Cognito checks nothing. No postal address is written as an empty value, which is how
 * Cognito is told to take an attribute away, and which every read here answers as null.
 * PersonNotFoundError when no account has the identifier.
 */
export async function updatePersonDetails(id: string, details: PersonDetails): Promise<void> {
  try {
    await cognitoClient.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: userPoolId(),
        Username: id,
        UserAttributes: [
          { Name: 'given_name', Value: details.givenName },
          { Name: 'family_name', Value: details.familyName },
          { Name: 'address', Value: details.address ?? '' },
        ],
      }),
    );
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') throw new PersonNotFoundError();
    throw err;
  }
}

/**
 * Deletes a person's account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4): the groups are
 * read first, and a member of the super-users' group is never deleted (`superuser`, nothing done);
 * anyone else is signed out everywhere, so that the tokens to renew a session stop working, and
 * then the account is deleted (`deleted`). An account that is not there, at any of the three
 * calls, is `gone`: somebody deleted it first, and the end is the same.
 *
 * SKIP_GLOBAL_SIGN_OUT exists only because the local Cognito emulator (cognito-local 5.3.0) does
 * not implement AdminUserGlobalSignOut and answers "Unsupported": no account could ever be ended
 * on the local stack. scripts/local-seed.sh sets it to 'true' for sam local only; template.yaml
 * leaves it empty, so in the cloud the sign-out always runs. Never set it in the cloud: the tokens
 * of an ended account would keep renewing sessions until they expire.
 */
export async function deletePerson(id: string): Promise<'deleted' | 'superuser' | 'gone'> {
  const account = { UserPoolId: userPoolId(), Username: id };
  try {
    const { Groups } = await cognitoClient.send(new AdminListGroupsForUserCommand(account));
    if (Groups?.some((group) => group.GroupName === SUPERUSER_GROUP)) return 'superuser';
    if (process.env.SKIP_GLOBAL_SIGN_OUT !== 'true') await cognitoClient.send(new AdminUserGlobalSignOutCommand(account));
    await cognitoClient.send(new AdminDeleteUserCommand(account));
    return 'deleted';
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') return 'gone';
    throw err;
  }
}
