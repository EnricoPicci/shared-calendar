import type { Locator, Page } from 'playwright';

// The screen "My appointments" of frontend/index.html (`#appointments`): the two modes, the
// period of the history, and the list, one row an appointment.
export function appointmentsScreen(page: Page) {
  const root = page.locator('#appointments');
  const period = root.locator('form.period');
  const rows = root.locator('ul.list button.row');
  const parts = (row: Locator) => Object.assign(row, {
    date: row.locator('.date'),
    time: row.locator('.time'),
    type: row.locator('.type-name'),
    note: row.locator('.note'),
    status: row.locator('.status'),
  });
  return {
    root,
    upcoming: root.locator('button.upcoming'),
    history: root.locator('button.history'),
    loading: root.locator('.toolbar .loading'),
    // Which mode is the one chosen: "upcoming" or "history".
    chosen: async (): Promise<string> => ((await root.locator('button.upcoming').getAttribute('aria-pressed')) === 'true' ? 'upcoming' : 'history'),
    period: { form: period, from: period.locator('input[name=from]'), to: period.locator('input[name=to]'), show: period.locator('button.submit'), refusal: period.locator('p.refusal') },
    failure: root.locator('p.failure'),
    empty: root.locator('p.empty'),
    rows,
    dates: root.locator('ul.list button.row .date'),
    notes: root.locator('ul.list button.row .note'),
    statuses: root.locator('ul.list button.row .status'),
    // A row by its place, by its note, or by what it says became of the appointment.
    row: (index: number) => parts(rows.nth(index)),
    rowWithNote: (note: string) => parts(rows.filter({ has: page.locator('.note', { hasText: new RegExp(`^${escape(note)}$`) }) })),
    rowsThatSay: (status: string) => parts(rows.filter({ has: page.locator('.status', { hasText: new RegExp(`^${escape(status)}$`) }) })),
  };
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
