// The public surface of the shared package: the API contract, the rules of a person's four
// facts, the person and the calendars they are linked to, the password rule, the privacy
// notice's address, how long what is stored is kept, the
// calendar's contract, time model and rules, the list
// of languages and their ways of writing a date, the assistant's contract and fixed texts, and
// e-mail's contract and texts (docs/FOLDER_STRUCTURE.md section 6). Consumers import from
// '@shared-calendar/shared' only.
export * from './api';
export * from './password';
export * from './person';
export * from './privacy';
export * from './retention';
export * from './roles';
export * from './user';
export * from './assistant/key';
export * from './assistant/limits';
export * from './assistant/schemas';
export * from './assistant/texts';
export * from './assistant/texts.en';
export * from './assistant/texts.it';
export * from './assistant/types';
export * from './calendar/calendars';
export * from './calendar/defaults';
export * from './calendar/rules';
export * from './calendar/schemas';
export * from './calendar/time';
export * from './calendar/types';
export * from './language/formats';
export * from './language/languages';
export * from './mail/limits';
export * from './mail/mask';
export * from './mail/schemas';
export * from './mail/texts';
