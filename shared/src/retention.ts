// How long the application keeps what it stores about people, in one place, so that the code
// that deletes and the privacy notice that says so cannot disagree (docs/GDPR_ANALYSIS.md
// section 6, G2 and G3).
//
// - `appointmentMonths`: an appointment, booked or cancelled, is deleted this many months after
//   its day.
// - `eventDays`: a calendar event, the copy of an appointment written at each change of it, is
//   deleted this many days after the change.
// - `helloDays`: a Hello World message is deleted this many days after it was written.
export const RETENTION = { appointmentMonths: 24, eventDays: 60, helloDays: 7 } as const;
