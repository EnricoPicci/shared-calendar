import { addDays, localDateOf } from '../../../../shared/src/calendar/time.ts';
import { datesFor } from '../dates.ts';

// The day of the walk and the dates that follow from it, by the rules of docs/FRONTEND_WALK.md
// section 1 ("Dates"), in the calendar's time zone: the local stack leaves it at Europe/Rome.
export const ZONE = 'Europe/Rome';
const todayInRome = (): string => localDateOf(new Date().toISOString(), ZONE);

export const TODAY = todayInRome();
export const DATES = datesFor(TODAY);
export { addDays };

// The two calendars of the seed, by their identifiers.
export const ADA = '00000000000000000000000000';
export const BRUNO = '00000000000000000000000001';

// The tag of the run: every address, name and note the walk writes carries it. The runner
// (run.mjs) names one for the whole run; a file run by hand makes its own.
export const TAG = process.env.WALK_TAG ?? `w${Date.now().toString(36).slice(-5)}`;

// A file that was walking when the calendar's day changed has dates of two days in it: its
// result is "run again", not "no".
export function useOneDay(): void {
  afterAll(() => {
    if (todayInRome() !== TODAY) throw new Error(`The calendar's day changed during this file (it began on ${TODAY}): run it again.`);
  });
}

// The date a text of the page stands for ("Tue 8 Dec"), among the days around today: the way
// back from the words to the date, to tell whether a list is in the order of its dates.
export function dateWritten(text: string, write: (date: string) => string): string {
  for (let days = -400; days <= 400; days += 1) {
    if (write(addDays(TODAY, days)) === text) return addDays(TODAY, days);
  }
  throw new Error(`"${text}" is no date within 400 days of today.`);
}
