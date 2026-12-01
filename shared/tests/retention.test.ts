import { RETENTION, retentionCuts } from '../src';

describe('RETENTION', () => {
  it('keeps an appointment 24 months, a calendar event 60 days and a Hello World message a week', () => {
    expect(RETENTION).toEqual({ appointmentMonths: 24, eventDays: 60, helloDays: 7 });
  });
});

describe('retentionCuts', () => {
  const ROME = 'Europe/Rome';

  it('appointments: before the midnight, on the calendar\'s clock, that starts the day 24 months before today', () => {
    // Noon in Rome on 1 December 2026: the first day kept is 1 December 2024, winter time.
    expect(retentionCuts('2026-12-01T11:00:00.000Z', ROME).appointmentsBefore).toBe('2024-11-30T23:00:00.000Z');
    // A summer day: the midnight is two hours before UTC's.
    expect(retentionCuts('2026-07-15T10:00:00.000Z', ROME).appointmentsBefore).toBe('2024-07-14T22:00:00.000Z');
  });

  it('today is the calendar\'s day, not UTC\'s: half past midnight in Rome is already the next day', () => {
    expect(retentionCuts('2026-07-14T21:59:00.000Z', ROME).appointmentsBefore).toBe('2024-07-13T22:00:00.000Z');
    expect(retentionCuts('2026-07-14T22:30:00.000Z', ROME).appointmentsBefore).toBe('2024-07-14T22:00:00.000Z');
    expect(retentionCuts('2026-07-14T22:30:00.000Z', 'America/New_York').appointmentsBefore).toBe('2024-07-14T04:00:00.000Z');
  });

  it('on the days the clocks change, the cut is still the local midnight of the day 24 months before', () => {
    // 29 March 2026 and 25 October 2026, the days of the change in Rome, at 02:30 UTC.
    expect(retentionCuts('2026-03-29T02:30:00.000Z', ROME).appointmentsBefore).toBe('2024-03-28T23:00:00.000Z');
    expect(retentionCuts('2026-10-25T02:30:00.000Z', ROME).appointmentsBefore).toBe('2024-10-24T22:00:00.000Z');
    // Today is ordinary, and the day 24 months before was a day of the change: 31 March 2024.
    expect(retentionCuts('2026-03-31T10:00:00.000Z', ROME).appointmentsBefore).toBe('2024-03-30T23:00:00.000Z');
  });

  it('a day the month of 24 months before does not have is that month\'s last: nothing goes early', () => {
    // 29 February 2028: February 2026 ends on the 28th.
    expect(retentionCuts('2028-02-29T10:00:00.000Z', ROME).appointmentsBefore).toBe('2026-02-27T23:00:00.000Z');
    // January: the year before last, with no month borrowed.
    expect(retentionCuts('2027-01-31T10:00:00.000Z', ROME).appointmentsBefore).toBe('2025-01-30T23:00:00.000Z');
  });

  it('events: 60 days of 24 hours before now, whatever the zone', () => {
    expect(retentionCuts('2026-12-01T11:07:30.250Z', ROME).eventsBefore).toBe('2026-10-02T11:07:30.250Z');
    expect(retentionCuts('2026-12-01T11:07:30.250Z', 'Asia/Tokyo').eventsBefore).toBe('2026-10-02T11:07:30.250Z');
  });
});
