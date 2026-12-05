import type { Locator, Page } from 'playwright';

// The screen "Settings" of frontend/index.html (`#settings`): the calendar's settings, the daily
// e-mail, the calendar's assistant, the calendar's name and the calendar's own privacy notice, each
// a part of its own.
export const SETTINGS = ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays', 'maxFutureAppointmentsPerUser'] as const;
export type Setting = (typeof SETTINGS)[number];

export function settingsScreen(page: Page) {
  const root = page.locator('#settings');
  const form = root.locator('form.settings:not(.daily):not(.naming):not(.noticing):not(.keying):not(.globalling)');
  const daily = root.locator('form.settings.daily');
  const naming = root.locator('form.settings.naming');
  const noticing = root.locator('form.settings.noticing');
  const assistant = root.locator('section.assistant-part');
  const keying = assistant.locator('form.settings.keying');
  const globalling = assistant.locator('form.settings.globalling');
  const marked = async (field: Locator): Promise<boolean> => (await field.getAttribute('aria-invalid')) === 'true';
  return {
    root,
    heading: root.locator('.toolbar h2'),
    // The names of the form's fields, the range under each, and the refusals that say something.
    labels: form.locator('.field > label:not(.check) > span'),
    ranges: form.locator('p.range'),
    refusal: (name: Setting) => form.locator('.field').filter({ has: page.locator(`input[name=${name}]`) }).locator('p.refusal'),
    // Whether a field is marked as in fault.
    marked,
    noLimitLabel: form.locator('label.check span'),
    zone: form.locator('p.about').first(),
    lastSaved: form.locator('p.last-saved'),
    // The headings of the parts under the calendar's settings.
    parts: root.locator('h3'),
    // The part "Daily e-mail".
    daily: {
      part: root.locator('section.daily-mail'),
      form: daily,
      // What the part says in place of its fields when e-mail is switched off, and the button of a reading that failed.
      unavailable: root.locator('section.daily-mail p.unavailable'),
      retry: root.locator('section.daily-mail button.retry'),
      enabled: daily.locator('input[name=dailyEnabled]'),
      enabledLabel: daily.locator('label.check span'),
      hour: daily.locator('input[name=dailyHour]'),
      hourLabel: daily.locator('.field label span'),
      range: daily.locator('p.range'),
      refusal: daily.locator('p.refusal'),
      about: daily.locator('p.about'),
      failure: daily.locator('p.failure'),
      saved: daily.locator('p.saved'),
      save: daily.locator('button.submit'),
    },
    // The part "Assistant": the sentence of the calendar's state; the key that is set, what
    // Anthropic says of it, its two buttons and the question of "Remove"; the form of a key; and
    // whether the platform's key may be used, a line for the Administrator, a box for a super-user.
    assistant: {
      part: assistant,
      meaning: assistant.locator('p.meaning'),
      keySet: assistant.locator('.key-set'),
      which: assistant.locator('p.which'),
      check: assistant.locator('p.check'),
      checkNote: assistant.locator('.key-set p.about'),
      replace: assistant.locator('button.replace'),
      askRemove: assistant.locator('button.ask-remove'),
      asking: assistant.locator('.asking'),
      question: assistant.locator('.asking p.question'),
      keep: assistant.locator('button.keep'),
      remove: assistant.locator('button.remove'),
      form: keying,
      key: keying.locator('input[name=assistantKey]'),
      keyLabel: keying.locator('.secret label span'),
      hint: keying.locator('p.hint'),
      keyRefusal: keying.locator('p.key-refusal'),
      responsible: keying.locator('input[name=responsible]'),
      responsibleLabel: keying.locator('label.check span'),
      boxRefusal: keying.locator('p.box-refusal'),
      save: keying.locator('button.submit'),
      cancel: keying.locator('button.cancel'),
      failure: assistant.locator('p.failure'),
      saved: assistant.locator('p.saved'),
      globalRead: assistant.locator('p.global-read'),
      globalOnly: assistant.locator('p.global-only'),
      globalForm: globalling,
      allowed: globalling.locator('input[name=globalKeyAllowed]'),
      allowedLabel: globalling.locator('label.check span'),
      saveGlobal: globalling.locator('button.submit'),
    },
    // The part "Calendar name".
    naming: {
      form: naming,
      name: naming.locator('input[name=calendarName]'),
      label: naming.locator('label span'),
      refusal: naming.locator('p.refusal'),
      failure: naming.locator('p.failure'),
      saved: naming.locator('p.saved'),
      save: naming.locator('button.submit'),
    },
    // The part "Privacy notice of this calendar".
    noticing: {
      about: root.locator('section.privacy-notice-part p.about'),
      form: noticing,
      text: noticing.locator('textarea[name=privacyNotice]'),
      label: noticing.locator('label span'),
      count: noticing.locator('p.count'),
      refusal: noticing.locator('p.refusal'),
      failure: noticing.locator('p.failure'),
      saved: noticing.locator('p.saved'),
      save: noticing.locator('button.submit'),
    },
    form,
    // A setting's field, by its name in the API.
    field: (name: Setting) => form.locator(`input[name=${name}]`),
    noLimit: form.locator('input[name=noLimit]'),
    saved: form.locator('p.saved'),
    failure: form.locator('p.failure'),
    save: form.locator('button.submit'),
  };
}
