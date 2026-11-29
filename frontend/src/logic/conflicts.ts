import { localDateOf, type AppointmentConflict } from '@shared-calendar/shared';
import type { PageTexts } from '../texts/texts';
import { offsetChangesOn, rangeText } from './texts';

// The conflicts list (docs/FRONTEND_ARCHITECTURE.md section 5.1): the appointments that a
// change of availability would leave outside it, which the server names when it refuses the
// change (docs/SHARED_CALENDAR_SPEC.md section 6.7), turned into rows ready to draw, in the page
// texts handed in. Pure. The
// rows hold the times of people's appointments, personal data: they are for the page only, never
// for a log (docs/FRONTEND_SERVICES.md section 17.7).

// A row: the appointment's date and time in the calendar's time zone. The server names the
// appointment's person by an identifier only (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5),
// which is not a text for a person to read: a row names nobody.
export type ConflictRow = { date: string; time: string };

// The sentence above the rows, which says how many appointments are in the way, and the rows.
export type ConflictList = { sentence: string; rows: ConflictRow[] };

// The list to draw, by start and then by the person's identifier, or null when the failure names no
// appointment: the failure's own sentence then stands alone. On a day whose UTC offset changes
// a time carries its offset, as in the week (docs/SHARED_CALENDAR_SPEC.md section 16.8).
export function conflictList(texts: PageTexts, conflicts: readonly AppointmentConflict[] | undefined, zone: string): ConflictList | null {
  if (conflicts === undefined || conflicts.length === 0) return null;
  const rows = [...conflicts]
    .sort((a, b) => a.start.localeCompare(b.start) || a.userId.localeCompare(b.userId))
    .map(({ start, end }) => {
      const date = localDateOf(start, zone);
      return { date: texts.dates.shortDate(date), time: rangeText(start, end, zone, offsetChangesOn(date, zone)) };
    });
  return { sentence: texts.availability.inTheWay(rows.length), rows };
}
