import type { Page } from 'playwright';

// The screen "Settings" of frontend/index.html (`#settings`): the calendar's settings, the daily
// e-mail and the calendar's name, each a form of its own.
export const SETTINGS = ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays', 'maxFutureAppointmentsPerUser'] as const;
export type Setting = (typeof SETTINGS)[number];

export function settingsScreen(page: Page) {
  const root = page.locator('#settings');
  const form = root.locator('form.settings:not(.daily):not(.naming)');
  return {
    root,
    heading: root.locator('.toolbar h2'),
    form,
    // A setting's field, by its name in the API.
    field: (name: Setting) => form.locator(`input[name=${name}]`),
    noLimit: form.locator('input[name=noLimit]'),
    saved: form.locator('p.saved'),
    failure: form.locator('p.failure'),
    save: form.locator('button.submit'),
  };
}
