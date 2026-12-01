import type { Locator, Page } from 'playwright';

// The screen "Availability" of frontend/index.html (`#availability`): the types, the weekly
// patterns, a single date, and the three dialogs of the screen.
export function availabilityScreen(page: Page) {
  const root = page.locator('#availability');
  const types = root.locator('section.types');
  const createType = types.locator('form.create-type');
  const patterns = root.locator('section.patterns');
  const createPattern = patterns.locator('form.create-pattern');
  const date = root.locator('section.one-date');
  const rename = root.locator('dialog.rename');
  const change = root.locator('dialog.change');
  const remove = root.locator('dialog.delete');
  const exactly = (words: string): RegExp => new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  // The four lists of a start and an end, and what they hold: "05:00", "07:00".
  const clock = (within: Locator) => ({
    start: within.locator('select[name=start-hour]'),
    startMinute: within.locator('select[name=start-minute]'),
    end: within.locator('select[name=end-hour]'),
    endMinute: within.locator('select[name=end-minute]'),
    endMinutes: within.locator('select[name=end-minute] option'),
    startHours: within.locator('select[name=start-hour] option'),
    startMinutes: within.locator('select[name=start-minute] option'),
    endHours: within.locator('select[name=end-hour] option'),
    // The two groups of lists, "Start" and "End", and the colon between an hour and its minute.
    groups: within.locator('fieldset.clock'),
    colons: within.locator('fieldset.clock span[aria-hidden=true]'),
    times: async (): Promise<string[]> => {
      const value = (name: string): Promise<string> => within.locator(`select[name=${name}]`).inputValue();
      return [`${await value('start-hour')}:${await value('start-minute')}`, `${await value('end-hour')}:${await value('end-minute')}`];
    },
  });
  // The fields of a pattern, in the form that creates one and in the dialog that changes one.
  const patternFields = (within: Locator) => ({
    weekday: within.locator('select[name=weekday]'),
    weekdayNames: within.locator('select[name=weekday] option'),
    ...clock(within),
    type: within.locator('select[name=typeId]'),
    typeHint: within.locator('p.type-hint'),
    validFrom: within.locator('input[name=validFrom]'),
    validUntil: within.locator('input[name=validUntil]'),
    // The refusals that say something, and the fields marked as in fault.
    refusals: within.locator('p.refusal:not(:empty)'),
    marked: within.locator('[aria-invalid=true]'),
    failure: within.locator('p.failure'),
    conflicts: { box: within.locator('.conflicts'), count: within.locator('.conflicts-count'), rows: within.locator('.conflicts-list li') },
    submit: within.locator('button.submit'),
  });
  // A window of a day, in any of the lists of a single date.
  const windowRows = (list: Locator) => {
    const rows = list.locator('li.window-row');
    return Object.assign(rows, {
      // The rows as words: "09:00 – 13:00 Studio".
      // Read in one look: the page draws the list again whenever the day is read again.
      inWords: (): Promise<string[]> =>
        rows.evaluateAll((all) => all.map((row) => `${row.querySelector('.time')?.textContent ?? ''} ${row.querySelector('.type-name')?.textContent ?? ''}`.trim())),
      at: (time: string) => {
        const row = rows.filter({ has: page.locator('.time', { hasText: exactly(time) }) });
        return Object.assign(row, { remove: row.locator('button.remove'), delete: row.locator('button.ask-delete') });
      },
    });
  };
  const draft = date.locator('.draft');
  const extras = date.locator('.extras');
  return {
    root,
    loading: root.locator('.toolbar .loading'),
    // The headings of the three parts.
    parts: root.locator('section > h3'),
    types: {
      rows: types.locator('ul.list li.type-row'),
      // What the part says in the place of an empty list.
      empty: types.locator('p.empty'),
      names: types.locator('ul.list li.type-row .name'),
      // A type's row, by its name.
      row: (name: string) => {
        const row = types.locator('ul.list li.type-row').filter({ has: page.locator('.name', { hasText: exactly(name) }) });
        return Object.assign(row, { name: row.locator('.name'), places: row.locator('.places'), edit: row.locator('button.ask-rename'), delete: row.locator('button.ask-delete') });
      },
      create: {
        form: createType,
        name: createType.locator('input[name=name]'),
        nameLabel: createType.locator('label span').first(),
        nameHint: createType.locator('p.name-hint'),
        capacity: createType.locator('input[name=capacity]'),
        capacityLabel: createType.locator('label span').nth(1),
        capacityHint: createType.locator('p.capacity-hint'),
        nameRefusal: createType.locator('.field').first().locator('p.refusal'),
        capacityRefusal: createType.locator('.field').nth(1).locator('p.refusal'),
        failure: createType.locator('p.failure'),
        submit: createType.locator('button.submit'),
      },
    },
    patterns: {
      // The weekdays that have a pattern, and every pattern's row.
      weekdays: patterns.locator('.groups section.pattern-group h4'),
      rows: patterns.locator('.groups li.pattern-row'),
      // The "Change" of the first pattern, whichever it is.
      firstChange: patterns.locator('.groups li.pattern-row button.ask-change').first(),
      validities: patterns.locator('.groups li.pattern-row .validity'),
      // The patterns of a weekday, by its name, and one of them by its hours ("05:00 – 07:00").
      of: (weekday: string) => patterns.locator('.groups section.pattern-group').filter({ has: page.locator('h4', { hasText: exactly(weekday) }) }).locator('li.pattern-row'),
      row: (weekday: string, time: string) => {
        const row = patterns
          .locator('.groups section.pattern-group')
          .filter({ has: page.locator('h4', { hasText: exactly(weekday) }) })
          .locator('li.pattern-row')
          .filter({ has: page.locator('.time', { hasText: exactly(time) }) });
        return Object.assign(row, {
          time: row.locator('.time'),
          type: row.locator('.type-name'),
          validity: row.locator('.validity'),
          ended: row.locator('.ended'),
          change: row.locator('button.ask-change'),
          delete: row.locator('button.ask-delete'),
        });
      },
      create: { form: createPattern, ...patternFields(createPattern) },
    },
    // The dialog "Edit type".
    editing: {
      dialog: rename,
      title: rename.locator('h3'),
      name: rename.locator('input[name=name]'),
      capacity: rename.locator('input[name=capacity]'),
      capacityRefusal: rename.locator('.field').nth(1).locator('p.refusal'),
      failure: rename.locator('p.failure'),
      close: rename.locator('button.close'),
      save: rename.locator('button.submit'),
    },
    // The dialog "Change pattern".
    changing: { dialog: change, title: change.locator('h3'), close: change.locator('button.close'), ...patternFields(change) },
    // The dialog "Please confirm".
    confirming: {
      dialog: remove,
      title: remove.locator('h3'),
      question: remove.locator('p.question'),
      failure: remove.locator('p.error'),
      conflicts: { box: remove.locator('.conflicts'), count: remove.locator('.conflicts-count'), rows: remove.locator('.conflicts-list li') },
      keep: remove.locator('button.keep'),
      confirm: remove.locator('button.submit'),
    },
    // The part "A single date".
    date: {
      part: date,
      field: date.locator('form.choose input[name=date]'),
      refusal: date.locator('form.choose p.refusal'),
      show: date.locator('form.choose button.submit'),
      shown: date.locator('.shown'),
      inWords: date.locator('.date-words'),
      // As the weekly patterns give it.
      given: Object.assign(windowRows(date.locator('ul.given-rows')), { none: date.locator('.given p.none') }),
      // As it is now.
      now: {
        which: date.locator('.as-now p.which'),
        rows: windowRows(date.locator('ul.own-rows')),
        edit: date.locator('.as-now button.edit'),
        close: date.locator('.as-now button.make-closed'),
        back: date.locator('.as-now button.back'),
      },
      // The box "This day only".
      draft: {
        box: draft,
        heading: draft.locator('h4'),
        empty: draft.locator('p.draft-empty'),
        rows: windowRows(draft.locator('ul.draft-rows')),
        ...clock(draft.locator('form.add-draft')),
        type: draft.locator('form.add-draft select[name=typeId]'),
        refusals: draft.locator('form.add-draft p.refusal:not(:empty)'),
        marked: draft.locator('form.add-draft [aria-invalid=true]'),
        startRefusal: draft.locator('form.add-draft .field').first().locator('p.refusal'),
        add: draft.locator('form.add-draft button.submit'),
        failure: draft.locator('p.save-failure'),
        conflicts: { box: draft.locator('.conflicts'), count: draft.locator('.conflicts-count'), rows: draft.locator('.conflicts-list li') },
        discard: draft.locator('button.discard'),
        save: draft.locator('button.save'),
      },
      // The extra windows.
      extras: {
        none: extras.locator('p.none'),
        rows: windowRows(extras.locator('ul.extra-rows')),
        ...clock(extras.locator('form.add-window')),
        type: extras.locator('form.add-window select[name=typeId]'),
        refusals: extras.locator('form.add-window p.refusal:not(:empty)'),
        failure: extras.locator('form.add-window p.failure'),
        add: extras.locator('form.add-window button.submit'),
      },
    },
  };
}
