import { RETENTION } from '../src';

describe('RETENTION', () => {
  it('keeps an appointment 24 months, a calendar event 60 days and a Hello World message a week', () => {
    expect(RETENTION).toEqual({ appointmentMonths: 24, eventDays: 60, helloDays: 7 });
  });
});
