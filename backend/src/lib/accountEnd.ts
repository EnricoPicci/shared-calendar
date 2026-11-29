import { personHasNoLink } from './calendarDb';
import { deletePerson } from './cognito';

/**
 * Ends the account of a person who has no link left to any calendar
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4), after a removal or a leaving took one
 * away. The links are read again under the person's lock: with one left, of
 * any state, the account stays (`kept`). With none, the account is deleted, unless it is a
 * super-user's (`superuser`) or is already gone (`gone`).
 */
export async function endAccountIfUnlinked(personId: string): Promise<'kept' | 'deleted' | 'superuser' | 'gone'> {
  if (!(await personHasNoLink(personId))) return 'kept';
  return deletePerson(personId);
}
