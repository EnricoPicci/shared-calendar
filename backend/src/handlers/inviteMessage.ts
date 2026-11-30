import { invitationMailText, passwordCodeMailText, readLanguage, type Language } from '@shared-calendar/shared';
import type { CustomMessageTriggerEvent } from 'aws-lambda';
import { log } from '../lib/logger';

// Cognito's "custom message" trigger (docs/MULTILANGUAGE_ARCHITECTURE.md section 7): before it
// e-mails one of the two mails this pool sends, Cognito asks this function for the subject and
// the body.
//
// The invitation, to a person Cognito has just made an account for, or sent again: the words of
// shared/src/mail/texts.ts (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.5), which name no
// calendar, since Cognito hands over the account, not the reason it was made. The username and
// the temporary password go in as the placeholders Cognito hands over, which it fills in
// afterwards: in a pool where a person signs in with their e-mail address, the username's
// placeholder prints that address, and the password never passes through here. Should this
// function fail, the creation fails, and the route answers an error and keeps nothing.
//
// The code of a forgotten password, to a person who asked the sign-in screen for one
// (docs/ARCHITECTURE.md section 6.11): the words around the code's placeholder, which Cognito
// fills in afterwards, so the code never passes through here either.
//
// The language is the person's own; an invited person has none yet, so their invitation is in the
// installation's (DEFAULT_LANGUAGE, docs/MULTILANGUAGE_ARCHITECTURE.md section 4.3). Any other
// kind of message is answered untouched, so Cognito sends its own; the pool sends no other.
//
// It touches no AWS service. One log line per call: the kind of message and the language's code,
// never an attribute, an address or a text.

// The installation's language; English when it is unset, as on the local stack.
const defaultLanguage = (): Language => readLanguage(process.env.DEFAULT_LANGUAGE) ?? 'en';

export const handler = async (event: CustomMessageTriggerEvent): Promise<CustomMessageTriggerEvent> => {
  const source = event.triggerSource;
  if (source !== 'CustomMessage_AdminCreateUser' && source !== 'CustomMessage_ForgotPassword') {
    log('info', { requestId: 'unknown', source, outcome: 'untouched' });
    return event;
  }
  const language = readLanguage(event.request.userAttributes.locale) ?? defaultLanguage();
  const { subject, html } =
    source === 'CustomMessage_ForgotPassword'
      ? passwordCodeMailText(language, { code: event.request.codeParameter })
      : invitationMailText(language, {
          username: event.request.usernameParameter ?? '{username}',
          password: event.request.codeParameter,
          page: process.env.PAGE_ADDRESS ?? '',
        });
  event.response.emailSubject = subject;
  event.response.emailMessage = html;
  log('info', { requestId: 'unknown', source, language, outcome: 'worded' });
  return event;
};
