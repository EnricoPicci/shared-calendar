import {
  calendarMailText,
  closingMailText,
  dailyMailText,
  EXCEL_COLUMNS,
  invitationMailText,
  keyAlertMailText,
  mailTexts,
  mineMailText,
  passwordCodeMailText,
  SUPPORTED_LANGUAGES,
  waitingInvitationMailText,
  type Language,
} from '../../src/index';

const MAIL_FOOTER = mailTexts('en').footer;

// Test names: the section number is that of docs/EMAIL_ARCHITECTURE.md.
describe('the texts of the mails (6.6)', () => {
  it('words the daily mail, with the footer last', () => {
    const mail = dailyMailText('en', { name: 'Studio Ada', date: '2026-11-26', nextCount: 1, backupFrom: '2026-10-01', nextFile: 'next-7-days.xlsx', backupFile: 'backup.xlsx' });
    expect(mail.subject).toBe('Calendar "Studio Ada": next 7 days and backup, Thu 26 Nov 2026');
    expect(mail.text).toBe(
      'The next 7 days hold 1 appointment.\n\n' +
        'Attached: next-7-days.xlsx, the appointments booked from today for 7 days; backup.xlsx, the backup.\n\n' +
        'The backup covers every appointment from Thu 1 Oct 2026 onwards.\n\n' +
        `${MAIL_FOOTER}\n`,
    );
    expect(mail.html.split('\n')).toHaveLength(4);
    expect(mail.html).toContain("<p>This is an automatic e-mail. Replies reach the calendar&#39;s Administrator.</p>");
  });

  it('words the calendar for the Administrator, the count in the plural', () => {
    const mail = calendarMailText('en', { name: 'Studio Ada', from: '2026-12-01', to: '2026-12-07', count: 12, file: 'calendar.xlsx' });
    expect(mail.subject).toBe('Calendar "Studio Ada", Tue 1 Dec 2026 to Mon 7 Dec 2026');
    expect(mail.text).toContain('holds 12 appointments, booked and cancelled.');
    expect(mail.text).toContain('Attached: calendar.xlsx.');
  });

  it("lists a User's appointments in the body", () => {
    const mail = mineMailText('en', {
      from: '2026-12-01',
      to: '2026-12-07',
      file: 'my-appointments.xlsx',
      appointments: [
        { date: '2026-12-01', start: '10:00', end: '11:00', type: 'Visit', status: 'booked' },
        { date: '2026-12-03', start: '09:00', end: '09:30', type: 'Call <short>', status: 'cancelled' },
      ],
    });
    expect(mail.subject).toBe('Your appointments, Tue 1 Dec 2026 to Mon 7 Dec 2026');
    expect(mail.text).toBe(
      'Your appointments from Tue 1 Dec 2026 to Mon 7 Dec 2026:\n\n' +
        '- Tue 1 Dec 2026, 10:00–11:00, Visit, booked\n- Thu 3 Dec 2026, 09:00–09:30, Call <short>, cancelled\n\n' +
        'Attached: my-appointments.xlsx, the same list.\n\n' +
        `${MAIL_FOOTER}\n`,
    );
    expect(mail.html).toContain('<ul><li>Tue 1 Dec 2026, 10:00–11:00, Visit, booked</li><li>Thu 3 Dec 2026, 09:00–09:30, Call &lt;short&gt;, cancelled</li></ul>');
  });

  it('says when a User has no appointment in the period', () => {
    const mail = mineMailText('en', { from: '2026-12-01', to: '2026-12-01', file: 'my-appointments.xlsx', appointments: [] });
    expect(mail.text.startsWith('You have no appointments in this period.\n\nAttached: my-appointments.xlsx.')).toBe(true);
    expect(mail.html).not.toContain('<ul>');
  });

  // The two subjects that name the calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2).
  describe("a calendar's name in a subject", () => {
    const DAILY = { date: '2026-11-26', nextCount: 1, backupFrom: '2026-10-01', nextFile: 'next.xlsx', backupFile: 'backup.xlsx' };
    const RANGE = { from: '2026-12-01', to: '2026-12-07', count: 1, file: 'calendar.xlsx' };

    it('is kept as typed, with its quotes, its comma and its letters of any alphabet, in both languages', () => {
      const name = 'Studio "Ada, Élise & Żółć" «日本»';
      expect(dailyMailText('en', { name, ...DAILY }).subject).toBe(`Calendar "${name}": next 7 days and backup, Thu 26 Nov 2026`);
      expect(dailyMailText('it', { name, ...DAILY }).subject).toBe(`Calendario «${name}»: prossimi 7 giorni e copia di sicurezza, gio 26 nov 2026`);
      expect(calendarMailText('en', { name, ...RANGE }).subject).toBe(`Calendar "${name}", Tue 1 Dec 2026 to Mon 7 Dec 2026`);
      expect(calendarMailText('it', { name, ...RANGE }).subject).toBe(`Calendario «${name}», dal mar 1 dic 2026 al lun 7 dic 2026`);
    });

    it('the longest name a calendar may have is whole in the subject', () => {
      const name = 'è'.repeat(60);
      expect(dailyMailText('it', { name, ...DAILY }).subject).toContain(`«${name}»`);
      expect(calendarMailText('en', { name, ...RANGE }).subject).toContain(`"${name}"`);
    });

    it('no line break and no control character of a name gets into a subject: each run of them is one space', () => {
      const name = 'Studio\r\nBcc: someone@example.com\u2028two\u2029three\tfour\u0000five';
      for (const language of SUPPORTED_LANGUAGES) {
        for (const subject of [dailyMailText(language, { name, ...DAILY }).subject, calendarMailText(language, { name, ...RANGE }).subject, closingMailText(language, { name, count: 1, file: 'last.xlsx' }).subject]) {
          expect(subject).not.toMatch(/[\p{Cc}\p{Zl}\p{Zp}]/u);
          expect(subject).toContain('Studio Bcc: someone@example.com two three four five');
        }
      }
    });

    it("the mail of a User's own appointments names no calendar", () => {
      expect(mineMailText('en', { from: '2026-12-01', to: '2026-12-07', file: 'mine.xlsx', appointments: [] }).subject).toBe('Your appointments, Tue 1 Dec 2026 to Mon 7 Dec 2026');
    });
  });

  it('escapes the characters HTML gives a meaning', () => {
    const mail = calendarMailText('en', { name: 'Studio Ada', from: '2026-12-01', to: '2026-12-01', count: 0, file: 'a&b"c.xlsx' });
    expect(mail.html).toContain('Attached: a&amp;b&quot;c.xlsx.');
  });
});

// The mails and the files in every language of the calendar (docs/MULTILANGUAGE_ARCHITECTURE.md
// section 8).
describe('the mails and the files in each language', () => {
  const LINES = [
    { date: '2026-12-01', start: '10:00', end: '11:00', type: 'Visit <b>', status: 'booked' as const },
    { date: '2026-12-03', start: '09:00', end: '09:30', type: 'Call', status: 'cancelled' as const },
  ];
  const mails = (language: Language) => [
    dailyMailText(language, { name: 'Studio Rossi', date: '2026-11-26', nextCount: 1, backupFrom: '2026-10-01', nextFile: 'a&b.xlsx', backupFile: 'backup.xlsx' }),
    dailyMailText(language, { name: 'Studio Rossi', date: '2026-11-26', nextCount: 4, backupFrom: '2026-10-01', nextFile: 'next.xlsx', backupFile: 'backup.xlsx' }),
    calendarMailText(language, { name: 'Studio Rossi', from: '2026-12-01', to: '2026-12-07', count: 1, file: 'calendar.xlsx' }),
    calendarMailText(language, { name: 'Studio Rossi', from: '2026-12-01', to: '2026-12-07', count: 12, file: 'calendar.xlsx' }),
    mineMailText(language, { from: '2026-12-01', to: '2026-12-07', file: 'mine.xlsx', appointments: LINES }),
    mineMailText(language, { from: '2026-12-01', to: '2026-12-07', file: 'mine.xlsx', appointments: [] }),
    waitingInvitationMailText(language, { page: 'https://calendar.example.com/?a&b' }),
    closingMailText(language, { name: 'Studio <b> Rossi', count: 1, file: 'last.xlsx' }),
    closingMailText(language, { name: 'Studio Rossi', count: 12, file: 'last.xlsx' }),
    keyAlertMailText(language, { key: 'own', reason: 'spend_limit', name: 'Studio <b> Rossi', goesOn: true }),
    keyAlertMailText(language, { key: 'own', reason: 'refused', name: 'Studio Rossi', goesOn: false }),
    keyAlertMailText(language, { key: 'platform', reason: 'spend_limit' }),
    keyAlertMailText(language, { key: 'platform', reason: 'refused' }),
  ];
  // The HTML read back as text: the tags gone, the entities written out, a list item as the plain text writes it.
  const readBack = (html: string) =>
    html
      .replace(/<li>/g, '\n- ')
      .replace(/<\/p>\n?/g, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  const words = (text: string) => text.replace(/\s+/g, ' ').trim();

  describe.each(SUPPORTED_LANGUAGES)('%s', (language) => {
    it('every mail has a subject and a body; the HTML says what the plain text says, marked with the language, its values escaped', () => {
      for (const mail of mails(language)) {
        expect(mail.subject).not.toBe('');
        expect(mail.text.endsWith(`${mailTexts(language).footer}\n`)).toBe(true);
        expect(mail.html.startsWith(`<div lang="${language}"><p>`)).toBe(true);
        expect(mail.html).not.toMatch(/<b>|a&b/);
        expect(words(readBack(mail.html))).toBe(words(mail.text));
      }
    });

    it('every text of the files is there; the sheet\'s name within Excel\'s 31 characters; the file names in plain letters, digits and "-"', () => {
      const texts = mailTexts(language);
      for (const text of [...Object.values(texts.headings), ...Object.values(texts.statuses), ...Object.values(texts.reasons), texts.sheet]) expect(text).not.toBe('');
      expect(Object.keys(texts.headings)).toEqual([...EXCEL_COLUMNS]);
      expect(texts.sheet.length).toBeLessThanOrEqual(31);
      const names = [texts.files.calendar('2026-12-01', '2026-12-07'), texts.files.mine('2026-12-01', '2026-12-07'), texts.files.next7Days('2026-11-26'), texts.files.backup('2026-10-01')];
      for (const name of names) expect(name).toMatch(/^[a-z0-9-]+\.xlsx$/);
      expect(new Set(names).size).toBe(4);
    });
  });


  it('the reasons of a cancellation, each with its word in both languages: a User removed from the calendar is "user removed", "utente rimosso"', () => {
    expect(mailTexts('en').reasons).toEqual({ cancelled: 'cancelled', changed: 'changed', user_removed: 'user removed' });
    expect(mailTexts('it').reasons).toEqual({ cancelled: 'annullato', changed: 'spostato', user_removed: 'utente rimosso' });
  });

  it('Italian: one and several, the dates in Italian, the list of a User\'s appointments with its statuses', () => {
    const [one, four, calendarOne, calendarMany, mine, none, waiting, closedOne, closedMany] = mails('it');
    expect(waiting!.subject).toBe('Un invito la sta aspettando');
    expect(waiting!.text.startsWith('Buongiorno, ha ricevuto un invito a un calendario. Acceda da https://calendar.example.com/?a&b per accettarlo o rifiutarlo.\n\n')).toBe(true);
    expect(closedOne!.text).toContain("In allegato: last.xlsx, l'ultima copia di sicurezza: il suo appuntamento, prenotato o annullato.");
    expect(closedMany!.subject).toBe('Calendario «Studio Rossi»: eliminato, ultima copia di sicurezza');
    expect(closedMany!.text).toContain('i suoi 12 appuntamenti, prenotati e annullati.');
    expect(one!.text.startsWith("Nei prossimi 7 giorni c'è 1 appuntamento.\n\n")).toBe(true);
    expect(four!.text.startsWith('Nei prossimi 7 giorni ci sono 4 appuntamenti.\n\n')).toBe(true);
    expect(one!.subject).toBe('Calendario «Studio Rossi»: prossimi 7 giorni e copia di sicurezza, gio 26 nov 2026');
    expect(calendarOne!.text).toContain('contiene 1 appuntamento, prenotati e annullati.');
    expect(calendarMany!.subject).toBe('Calendario «Studio Rossi», dal mar 1 dic 2026 al lun 7 dic 2026');
    expect(mine!.text).toContain('- mar 1 dic 2026, 10:00–11:00, Visit <b>, prenotato\n- gio 3 dic 2026, 09:00–09:30, Call, annullato');
    expect(none!.text.startsWith('Non ha appuntamenti in questo periodo.')).toBe(true);
    expect(mailTexts('it').files.mine('2026-12-01', '2026-12-07')).toBe('miei-appuntamenti-dal-2026-12-01-al-2026-12-07.xlsx');
  });
});

// The invitation, which the invitation function answers to Cognito (docs/MULTILANGUAGE_ARCHITECTURE.md section 7).
describe('the invitation', () => {
  const FACTS = { username: '{username}', password: '{####}', page: 'https://calendar.example.com' };

  it('in English: the invitation to a shared calendar, the link, the two placeholders in one sentence, no line "Username" and no footer', () => {
    const mail = invitationMailText('en', FACTS);
    expect(mail.subject).toBe('Your invitation to the shared calendar');
    expect(mail.html).toBe(
      '<div lang="en"><p>Hello, you have been invited to a shared calendar.</p>\n' +
        '<p>Sign in at <a href="https://calendar.example.com">https://calendar.example.com</a> with your e-mail address, {username}, and this temporary password: {####}.</p>\n' +
        '<p>You will be asked to choose your own password, then you can accept or decline the invitation. The temporary password works once and expires in 7 days.</p>\n' +
        '<p>If you did not expect this e-mail, ignore it.</p>\n' +
        '<p>How your personal data is handled: <a href="https://calendar.example.com#/privacy">https://calendar.example.com#/privacy</a></p></div>',
    );
    expect(mail.html).not.toContain('Username');
    expect(mail.html).not.toContain('Administrator');
  });

  it.each(SUPPORTED_LANGUAGES)('%s: each placeholder once, the body within 20 000 characters and the subject within 140, marked with its language', (language) => {
    const mail = invitationMailText(language, FACTS);
    expect(mail.html.split('{username}')).toHaveLength(2);
    expect(mail.html.split('{####}')).toHaveLength(2);
    expect(mail.html.length).toBeLessThanOrEqual(20_000);
    expect(mail.subject.length).toBeGreaterThan(0);
    expect(mail.subject.length).toBeLessThanOrEqual(140);
    expect(mail.html.startsWith(`<div lang="${language}">`)).toBe(true);
  });

  it('in Italian, with the "lei"', () => {
    const mail = invitationMailText('it', FACTS);
    expect(mail.subject).toBe('Il suo invito al calendario condiviso');
    expect(mail.html).toBe(
      '<div lang="it"><p>Buongiorno, ha ricevuto un invito a un calendario condiviso.</p>\n' +
        '<p>Acceda da <a href="https://calendar.example.com">https://calendar.example.com</a> con il suo indirizzo e-mail, {username}, e con questa password temporanea: {####}.</p>\n' +
        "<p>Le verrà chiesto di scegliere una password sua, poi potrà accettare o rifiutare l&#39;invito. La password temporanea vale una sola volta e scade dopo 7 giorni.</p>\n" +
        '<p>Se non si aspettava questa e-mail, la ignori.</p>\n' +
        '<p>Come sono trattati i suoi dati personali: <a href="https://calendar.example.com#/privacy">https://calendar.example.com#/privacy</a></p></div>',
    );
  });

  it('a page address with markup is written as text', () => {
    expect(invitationMailText('en', { ...FACTS, page: 'https://x.example/"><b>' }).html).toContain('href="https://x.example/&quot;&gt;&lt;b&gt;"');
  });
});

// The code of a forgotten password, which the invitation function answers to Cognito
// (docs/ARCHITECTURE.md section 6.11).
describe('the code of a forgotten password', () => {
  it('in English: the code in one sentence, how long it lasts, no link and no footer', () => {
    const mail = passwordCodeMailText('en', { code: '{####}' });
    expect(mail.subject).toBe('Your code to choose a new password');
    expect(mail.html).toBe(
      '<div lang="en"><p>Hello, a new password was asked for your account of the shared calendar.</p>\n' +
        '<p>Your code is {####}.</p>\n' +
        '<p>Type it in the page where you asked for it, with your new password. The code works once and expires in 1 hour.</p>\n' +
        '<p>If you did not ask for it, ignore this e-mail: your password stays as it is.</p></div>',
    );
    expect(mail.html).not.toContain('<a ');
  });

  it.each(SUPPORTED_LANGUAGES)('%s: the code once, the body within 20 000 characters and the subject within 140, marked with its language', (language) => {
    const mail = passwordCodeMailText(language, { code: '{####}' });
    expect(mail.html.split('{####}')).toHaveLength(2);
    expect(mail.html.length).toBeLessThanOrEqual(20_000);
    expect(mail.subject.length).toBeGreaterThan(0);
    expect(mail.subject.length).toBeLessThanOrEqual(140);
    expect(mail.html.startsWith(`<div lang="${language}">`)).toBe(true);
  });

  it('in Italian, with the "lei"', () => {
    const mail = passwordCodeMailText('it', { code: '{####}' });
    expect(mail.subject).toBe('Il suo codice per scegliere una nuova password');
    expect(mail.html).toContain('<p>Il suo codice è {####}.</p>');
  });
});

// The two mails of several calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.5).
describe('the invitation to a person who has an account, and the closing mail', () => {
  it('the invitation says that one is waiting and where to sign in, and names no calendar and no inviter', () => {
    const mail = waitingInvitationMailText('en', { page: 'https://calendar.example.com' });
    expect(mail.subject).toBe('An invitation is waiting for you');
    expect(mail.text).toBe(`Hello, you have been invited to a calendar. Sign in at https://calendar.example.com to accept or decline.\n\nHow your personal data is handled: https://calendar.example.com#/privacy\n\n${MAIL_FOOTER}\n`);
    expect(mail.html.split('\n')).toHaveLength(3);
    expect(waitingInvitationMailText('it', { page: 'https://calendar.example.com' }).text).toContain('Come sono trattati i suoi dati personali: https://calendar.example.com#/privacy');
  });

  it('the closing mail names the calendar in its subject and its file in its body, one appointment and several', () => {
    const mail = closingMailText('en', { name: 'Studio Rossi', count: 1, file: 'calendar-last-backup-2026-12-01.xlsx' });
    expect(mail.subject).toBe('Calendar "Studio Rossi": deleted, last backup');
    expect(mail.text).toBe(
      'The calendar "Studio Rossi" has been deleted, with everything it held.\n\n' +
        'Attached: calendar-last-backup-2026-12-01.xlsx, the last backup: its 1 appointment, booked and cancelled.\n\n' +
        `${MAIL_FOOTER}\n`,
    );
    expect(closingMailText('en', { name: 'Studio Rossi', count: 3, file: 'f.xlsx' }).text).toContain('its 3 appointments, booked and cancelled.');
  });

  it('the Italian closing mail names the calendar between «» in its subject and its body, one appointment and several', () => {
    const mail = closingMailText('it', { name: 'Studio Rossi', count: 1, file: 'calendario-ultima-copia-2026-12-01.xlsx' });
    expect(mail.subject).toBe('Calendario «Studio Rossi»: eliminato, ultima copia di sicurezza');
    expect(mail.text).toContain('Il calendario «Studio Rossi» è stato eliminato, con tutto ciò che conteneva.\n\n');
    expect(mail.text).toContain("In allegato: calendario-ultima-copia-2026-12-01.xlsx, l'ultima copia di sicurezza: il suo appuntamento, prenotato o annullato.");
    expect(closingMailText('it', { name: 'Studio Rossi', count: 3, file: 'f.xlsx' }).text).toContain('i suoi 3 appuntamenti, prenotati e annullati.');
  });

  it('a name with quotes and letters of other alphabets is whole in the closing subject, in both languages', () => {
    const name = 'Studio "Ada" «Ωmega», 東京';
    expect(closingMailText('en', { name, count: 0, file: 'f.xlsx' }).subject).toBe(`Calendar "${name}": deleted, last backup`);
    expect(closingMailText('it', { name, count: 0, file: 'f.xlsx' }).subject).toBe(`Calendario «${name}»: eliminato, ultima copia di sicurezza`);
  });

  it.each(SUPPORTED_LANGUAGES)("%s: the closing file's name holds the date, in plain letters, digits and \"-\", and is no other file's", (language) => {
    const { files } = mailTexts(language);
    expect(files.closing('2026-12-01')).toMatch(/^[a-z0-9-]+-2026-12-01\.xlsx$/);
    expect([files.backup('2026-12-01'), files.next7Days('2026-12-01')]).not.toContain(files.closing('2026-12-01'));
  });
});

// The mail of a failing Anthropic API key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4).
describe('the mail of a failing key', () => {
  it("a calendar's key at its spending limit: the calendar's name, what happened, whether the assistant goes on, where it is mended", () => {
    const mail = keyAlertMailText('en', { key: 'own', reason: 'spend_limit', name: 'Studio Rossi', goesOn: true });
    expect(mail.subject).toBe('Calendar "Studio Rossi": its Anthropic key has no money left to spend');
    expect(mail.text).toBe(
      'The Anthropic API key of the calendar "Studio Rossi" has reached its spending limit, or its account has run out of credit.\n\n' +
        "The assistant goes on answering in this calendar with the platform's key meanwhile.\n\n" +
        'The limit is raised, or credit is bought, in the Anthropic Console of the account the key belongs to.\n\n' +
        `${MAIL_FOOTER}\n`,
    );
    expect(keyAlertMailText('en', { key: 'own', reason: 'spend_limit', name: 'Studio Rossi', goesOn: false }).text).toContain('The assistant does not answer in this calendar until then.');
  });

  it("a calendar's key refused: its own words, and where a new key is saved", () => {
    const mail = keyAlertMailText('en', { key: 'own', reason: 'refused', name: 'Studio Rossi', goesOn: false });
    expect(mail.subject).toBe('Calendar "Studio Rossi": Anthropic refuses its key');
    expect(mail.text).toContain('Anthropic refuses the API key of the calendar "Studio Rossi": it was revoked, it expired, or it may not use the model.');
    expect(mail.text).toContain('The assistant does not answer in this calendar until then.');
    expect(mail.text).toContain("A new key is saved in the calendar's Settings, under Assistant.");
  });

  it("the platform's key: no calendar is named, and the assistant is stopped for every calendar that uses it", () => {
    const limit = keyAlertMailText('en', { key: 'platform', reason: 'spend_limit' });
    expect(limit.subject).toBe("The assistant is stopped: the platform's Anthropic key has no money left to spend");
    expect(limit.text).toContain('The assistant is stopped for every calendar that uses this key.');
    const refused = keyAlertMailText('en', { key: 'platform', reason: 'refused' });
    expect(refused.subject).toBe("The assistant is stopped: Anthropic refuses the platform's key");
    expect(refused.text).toContain('It answers again once a new key is saved for the platform.');
  });

  it('in Italian, the four mails', () => {
    const own = keyAlertMailText('it', { key: 'own', reason: 'spend_limit', name: 'Studio Rossi', goesOn: true });
    expect(own.subject).toBe('Calendario «Studio Rossi»: la sua chiave Anthropic non ha più denaro da spendere');
    expect(own.text).toContain("Nel frattempo l'assistente continua a rispondere in questo calendario con la chiave della piattaforma.");
    const refused = keyAlertMailText('it', { key: 'own', reason: 'refused', name: 'Studio Rossi', goesOn: false });
    expect(refused.subject).toBe('Calendario «Studio Rossi»: Anthropic rifiuta la sua chiave');
    expect(refused.text).toContain("Fino ad allora l'assistente non risponde in questo calendario.");
    expect(keyAlertMailText('it', { key: 'platform', reason: 'spend_limit' }).subject).toBe("L'assistente è fermo: la chiave Anthropic della piattaforma non ha più denaro da spendere");
    expect(keyAlertMailText('it', { key: 'platform', reason: 'refused' }).subject).toBe("L'assistente è fermo: Anthropic rifiuta la chiave della piattaforma");
  });

  it('no line break of a name gets into the subject', () => {
    expect(keyAlertMailText('en', { key: 'own', reason: 'refused', name: 'Studio\r\nBcc: x', goesOn: true }).subject).toBe('Calendar "Studio Bcc: x": Anthropic refuses its key');
  });
});
