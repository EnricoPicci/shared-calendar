import { calendarPartition } from '../../../src/lib/calendarKeys';

// The keys of a calendar's items (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.1).
describe('calendarPartition', () => {
  const A = '01M6DMBE008N3QKX5R2D7W9VT4';
  const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';

  it('puts the calendar first, then the kind of item', () => {
    expect(calendarPartition(A, 'APPT')).toBe(`CAL#${A}#APPT`);
    expect(calendarPartition(A, 'APPTID#01M70NR5E0Q7R2C9T5XH3KD8MV')).toBe(`CAL#${A}#APPTID#01M70NR5E0Q7R2C9T5XH3KD8MV`);
  });

  it('two calendars never share a partition, whatever the kind; one calendar keeps its kinds apart', () => {
    for (const kind of ['LOCK', 'SETTINGS', 'TYPE', 'PATTERN', 'OVERRIDE', 'WINDOW', 'APPT', 'EVENT', 'DAILY']) {
      expect(calendarPartition(A, kind)).not.toBe(calendarPartition(B, kind));
      expect(calendarPartition(A, kind).startsWith(`CAL#${B}#`)).toBe(false);
    }
    expect(calendarPartition(A, 'TYPE')).not.toBe(calendarPartition(A, 'PATTERN'));
  });
});
