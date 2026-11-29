import type { PersonResponse, Role } from '@shared-calendar/shared';
import type { PageTexts } from '../texts/texts';
import { fieldsOf, type ProfileFields } from './profile.model';

// "My details" (docs/FRONTEND_ARCHITECTURE.md section 5.1): the person's e-mail address and three
// details as GET /me answers them (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2), turned into the texts of the screen, in
// the page texts handed in. Pure.

/** What the screen shows, one text per line of its list. */
export type MeDetails = { role: string; givenName: string; familyName: string; email: string; address: string };

/**
 * The texts of the screen, for a person the screens show as `role`. A detail the person has not
 * typed yet reads "Not set".
 */
export function meDetails(texts: PageTexts, me: PersonResponse, role: Role): MeDetails {
  const NOT_SET = texts.profile.notSet;
  return {
    role: texts.frame.roles[role],
    givenName: me.givenName ?? NOT_SET,
    familyName: me.familyName ?? NOT_SET,
    email: me.email,
    address: me.address ?? NOT_SET,
  };
}

/** The fields of the Edit dialog, filled with what is held, a detail not typed yet empty. */
export function meFields(me: PersonResponse): ProfileFields {
  return fieldsOf(me);
}
