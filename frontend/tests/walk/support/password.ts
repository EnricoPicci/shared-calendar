import { PASSWORD_POLICY, PASSWORD_SYMBOLS, passwordProblems } from '@shared-calendar/shared';
import { words } from './words';

// The conditions a text still misses as a new password, in the words of the list under "New
// password": the same list on the screen "Password" and on "Choose your password".
export const needsOf = (text: string): string[] =>
  passwordProblems(text).map((problem) => {
    if (problem === 'too_short') return words.password.problems.too_short(PASSWORD_POLICY.minimumLength);
    if (problem === 'too_long') return words.password.problems.too_long(PASSWORD_POLICY.maximumLength);
    if (problem === 'no_symbol') return words.password.problems.no_symbol([...PASSWORD_SYMBOLS].join(' '));
    return words.password.problems[problem] as string;
  });
