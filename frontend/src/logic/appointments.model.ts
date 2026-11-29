import { addDays, CALENDAR_LIMITS, localDateOf, type Appointment } from '@shared-calendar/shared';
import type { ListTexts, PageTexts } from '../texts/texts';
import { offsetChangesOn, rangeText } from './texts';

// The list of "My appointments" ready to draw (docs/FRONTEND_ARCHITECTURE.md section 5.1): the
// appointments as the API answers them (docs/SHARED_CALENDAR_SPEC.md section 11.5) turned into
// rows of texts, the period of the history (its default and its own checks) and the sentences
// of the list. Pure: the page texts, "now" and the calendar's time zone are arguments.

// What an appointment is at "now". "ended" is derived from the clock, never stored
// (docs/SHARED_CALENDAR_SPEC.md section 8.1).
export type AppointmentKind = 'booked' | 'ended' | 'cancelled' | 'changed' | 'removed';

export type AppointmentRow = {
  appointmentId: string;
  date: string; // "Mon 23 Nov"
  time: string; // "10:00–11:00"; with the offsets on a day the clocks change
  typeName: string;
  note: string; // empty when there is none
  kind: AppointmentKind;
  status: string; // the kind in words
};

// A cancelled appointment says why when it was moved to another time
// (docs/SHARED_CALENDAR_SPEC.md decision D19) and when its User was removed from the calendar, or
// left it (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3); an explicit cancellation is
// "cancelled". A booked one has ended when its end is not after "now".
function kindOf(appointment: Appointment, now: Date): AppointmentKind {
  if (appointment.status === 'cancelled') {
    if (appointment.cancelReason === 'changed') return 'changed';
    return appointment.cancelReason === 'user_removed' ? 'removed' : 'cancelled';
  }
  return Date.parse(appointment.end) <= now.getTime() ? 'ended' : 'booked';
}

// One row per appointment, in the order given, which is the server's: by start.
export function appointmentRows(texts: PageTexts, appointments: readonly Appointment[], now: Date, zone: string): AppointmentRow[] {
  return appointments.map((appointment) => {
    const kind = kindOf(appointment, now);
    return {
      appointmentId: appointment.appointmentId,
      date: texts.dates.shortDate(appointment.date),
      time: rangeText(appointment.start, appointment.end, zone, offsetChangesOn(appointment.date, zone)),
      typeName: appointment.typeName,
      note: appointment.note ?? '',
      kind,
      status: texts.list.status[kind],
    };
  });
}

// The two lists of the screen: the appointments still to come, and all of those of a period,
// whatever became of them (docs/SHARED_CALENDAR_SPEC.md R-VIEW-01).
export type Mode = 'upcoming' | 'history';

export function emptyText(texts: ListTexts, mode: Mode): string {
  return mode === 'upcoming' ? texts.emptyUpcoming : texts.emptyHistory;
}

// The period of the history: two local dates, both included.
export type Period = { from: string; to: string };

// How many days a period holds before the history opens on another one: these, ending today.
const DEFAULT_PERIOD_DAYS = 30;

// The period the history opens on: the 30 days that end today, today in the calendar's zone.
export function defaultPeriod(now: Date, zone: string): Period {
  const to = localDateOf(now.toISOString(), zone);
  return { from: addDays(to, 1 - DEFAULT_PERIOD_DAYS), to };
}

// Why a period typed in the form is not asked for, in plain words, or null when it can be: a
// date missing (an empty field), the first date after the last, or more days than one list may
// hold (docs/SHARED_CALENDAR_SPEC.md section 11.2). Whatever else is wrong with a date is the
// service's and the server's to say.
export function periodRefusal(texts: ListTexts, from: string, to: string): string | null {
  if (from === '' || to === '') return texts.bothDates;
  if (from > to) return texts.firstAfterLast;
  const days = CALENDAR_LIMITS.appointmentListDays;
  if (to > addDays(from, days - 1)) return texts.periodTooLong(days);
  return null;
}
