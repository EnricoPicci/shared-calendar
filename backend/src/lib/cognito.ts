import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminUpdateUserAttributesCommand,
  type AttributeType,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { readLanguage, type Language } from '@shared-calendar/shared';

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

/** The three details a person types about themself. */
export type PersonDetails = { givenName: string; familyName: string; address: string };

/**
 * Stores a person's three details, replacing the stored ones
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2). The caller has checked each by the rules of
 * `shared/`: Cognito checks nothing. PersonNotFoundError when no account has the identifier.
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
          { Name: 'address', Value: details.address },
        ],
      }),
    );
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'UserNotFoundException') throw new PersonNotFoundError();
    throw err;
  }
}
