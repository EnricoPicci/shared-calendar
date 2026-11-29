import { AdminGetUserCommand, type AttributeType, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { readLanguage, type Language } from '@shared-calendar/shared';

// The people, in Cognito, the only store of people (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 4). A person signs in with their e-mail address and is named everywhere else by the identifier
// Cognito makes for the account, which is the account's own name in the pool and the `sub` of its
// tokens: every function here takes that identifier.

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
 * (docs/MULTILANGUAGE_ARCHITECTURE.md section 4.1).
 */
export type Person = {
  id: string;
  email: string;
  givenName: string | null;
  familyName: string | null;
  address: string | null;
  language: Language | null;
};

function toPerson(id: string, attributes: AttributeType[] | undefined): Person {
  const value = (name: string) => attributes?.find((attribute) => attribute.Name === name)?.Value || null;
  const email = value('email');
  // The address is the sign-in name: an account without one is a broken directory, an ordinary
  // error (a 500), not a missing person.
  if (email === null) throw new Error('An account has no e-mail address');
  return { id, email, givenName: value('given_name'), familyName: value('family_name'), address: value('address'), language: readLanguage(value('locale')) };
}

/** One person, by identifier: one read of one account. PersonNotFoundError when no account has it. */
export async function getPerson(id: string): Promise<Person> {
  try {
    const result = await cognitoClient.send(new AdminGetUserCommand({ UserPoolId: userPoolId(), Username: id }));
    return toPerson(id, result.UserAttributes);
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
