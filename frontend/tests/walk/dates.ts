// The dates of the walk that follow from the day it is walked on, by the rules of
// docs/FRONTEND_WALK.md section 1 ("Dates"), with the calendar's own arithmetic. No clock here:
// the caller gives today's date.
import { addDays, weekdayOf } from '../../../shared/src/calendar/time.ts';

// From a day taken as today: its place in its week (0 for Monday, 6 for Sunday, as the columns of
// the week are counted); the Monday of its week; next week's Monday and Sunday; the walk's date,
// the first Wednesday at least 35 days after it; and how many presses of "next week" lead from
// the week of today to the walk's week.
export type WalkDates = { todayIndex: number; monday: string; nextMonday: string; nextSunday: string; walkDate: string; walkWeeks: number };

export function datesFor(today: string): WalkDates {
  const todayIndex = weekdayOf(today) - 1;
  const monday = addDays(today, -todayIndex);
  const from = addDays(today, 35);
  const walkDate = addDays(from, (3 - weekdayOf(from) + 7) % 7);
  const walkWeeks = (Date.parse(walkDate) - Date.parse(addDays(monday, 2))) / (7 * 86400000);
  return { todayIndex, monday, nextMonday: addDays(monday, 7), nextSunday: addDays(monday, 13), walkDate, walkWeeks };
}

// The first day of the month before a date's month: the first date of the daily mail's backup.
export function firstOfMonthBefore(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`;
}
