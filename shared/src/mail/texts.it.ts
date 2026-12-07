import { dateFormats } from '../language/formats';
import type { MailTexts } from './texts';

// The mails and the Excel files in Italian (docs/MULTILANGUAGE_ARCHITECTURE.md section 8), in
// the formal "lei" (docs/MULTILANGUAGE_ARCHITECTURE.md decision L14).

// A local date written short, with its year: "mar 1 dic 2026".
const shortDate = dateFormats('it').shortDateWithYear;

// "1 appuntamento", "3 appuntamenti".
const appointments = (count: number) => `${count} appuntament${count === 1 ? 'o' : 'i'}`;

const STATUSES = { booked: 'prenotato', cancelled: 'annullato' } as const;

export const MAIL_TEXTS_IT: MailTexts = {
  footer: "Questa è un'e-mail automatica. Le risposte arrivano all'Amministratore del calendario.",
  invitation: {
    subject: 'Il suo invito al calendario condiviso',
    hello: 'Buongiorno, ha ricevuto un invito a un calendario condiviso.',
    signIn: { before: 'Acceda da ', address: ' con il suo indirizzo e-mail, ', password: ', e con questa password temporanea: ', after: '.' },
    next: "Le verrà chiesto di scegliere una password sua, poi potrà accettare o rifiutare l'invito. La password temporanea vale una sola volta e scade dopo 7 giorni.",
    privacy: 'Come sono trattati i suoi dati personali: ',
    unexpected: 'Se non si aspettava questa e-mail, la ignori.',
  },
  passwordCode: {
    subject: 'Il suo codice per scegliere una nuova password',
    hello: 'Buongiorno, è stata chiesta una nuova password per il suo account del calendario condiviso.',
    code: { before: 'Il suo codice è ', after: '.' },
    next: 'Lo scriva nella pagina in cui lo ha chiesto, insieme alla nuova password. Il codice vale una sola volta e scade dopo 1 ora.',
    unexpected: 'Se non lo ha chiesto lei, ignori questa e-mail: la sua password resta invariata.',
  },
  daily: ({ name, date, nextCount, backupFrom, nextFile, backupFile }) => ({
    subject: `Calendario «${name}»: prossimi 7 giorni e copia di sicurezza, ${shortDate(date)}`,
    paragraphs: [
      nextCount === 1 ? "Nei prossimi 7 giorni c'è 1 appuntamento." : `Nei prossimi 7 giorni ci sono ${appointments(nextCount)}.`,
      `In allegato: ${nextFile}, gli appuntamenti prenotati da oggi per 7 giorni; ${backupFile}, la copia di sicurezza.`,
      `La copia di sicurezza comprende ogni appuntamento dal ${shortDate(backupFrom)} in poi.`,
    ],
  }),
  calendar: ({ name, from, to, count, file }) => ({
    subject: `Calendario «${name}», dal ${shortDate(from)} al ${shortDate(to)}`,
    paragraphs: [`Il calendario dal ${shortDate(from)} al ${shortDate(to)} contiene ${appointments(count)}, prenotati e annullati.`, `In allegato: ${file}.`],
  }),
  mine: ({ from, to, appointments: lines, file }) => {
    const subject = `I suoi appuntamenti, dal ${shortDate(from)} al ${shortDate(to)}`;
    if (lines.length === 0) return { subject, paragraphs: ['Non ha appuntamenti in questo periodo.', `In allegato: ${file}.`] };
    return {
      subject,
      paragraphs: [`I suoi appuntamenti dal ${shortDate(from)} al ${shortDate(to)}:`, `In allegato: ${file}, lo stesso elenco.`],
      items: lines.map((a) => `${shortDate(a.date)}, ${a.start}–${a.end}, ${a.type}, ${STATUSES[a.status]}`),
    };
  },
  waitingInvitation: ({ page, privacy }) => ({
    subject: 'Un invito la sta aspettando',
    paragraphs: [`Buongiorno, ha ricevuto un invito a un calendario. Acceda da ${page} per accettarlo o rifiutarlo.`, `Come sono trattati i suoi dati personali: ${privacy}`],
  }),
  closing: ({ name, count, file }) => ({
    subject: `Calendario «${name}»: eliminato, ultima copia di sicurezza`,
    paragraphs: [
      `Il calendario «${name}» è stato eliminato, con tutto ciò che conteneva.`,
      `In allegato: ${file}, l'ultima copia di sicurezza: ${count === 1 ? 'il suo appuntamento, prenotato o annullato' : `i suoi ${appointments(count)}, prenotati e annullati`}.`,
    ],
  }),
  keyAlert: (facts) => {
    if (facts.key === 'platform') {
      return facts.reason === 'spend_limit'
        ? {
            subject: "L'assistente è fermo: la chiave Anthropic della piattaforma non ha più denaro da spendere",
            paragraphs: [
              'La chiave API Anthropic della piattaforma ha raggiunto il suo limite di spesa, oppure il suo account ha esaurito il credito.',
              "L'assistente è fermo per tutti i calendari che usano questa chiave.",
              'Risponderà di nuovo quando il limite sarà stato alzato, o il credito acquistato, nella Console di Anthropic.',
            ],
          }
        : {
            subject: "L'assistente è fermo: Anthropic rifiuta la chiave della piattaforma",
            paragraphs: [
              'Anthropic rifiuta la chiave API della piattaforma: è stata revocata, è scaduta, oppure non può usare il modello.',
              "L'assistente è fermo per tutti i calendari che usano questa chiave.",
              'Risponderà di nuovo quando una nuova chiave sarà stata salvata per la piattaforma.',
            ],
          };
    }
    const goesOn = facts.goesOn
      ? "Nel frattempo l'assistente continua a rispondere in questo calendario con la chiave della piattaforma."
      : "Fino ad allora l'assistente non risponde in questo calendario.";
    return facts.reason === 'spend_limit'
      ? {
          subject: `Calendario «${facts.name}»: la sua chiave Anthropic non ha più denaro da spendere`,
          paragraphs: [
            `La chiave API Anthropic del calendario «${facts.name}» ha raggiunto il suo limite di spesa, oppure il suo account ha esaurito il credito.`,
            goesOn,
            "Il limite si alza, o il credito si acquista, nella Console di Anthropic dell'account a cui la chiave appartiene.",
          ],
        }
      : {
          subject: `Calendario «${facts.name}»: Anthropic rifiuta la sua chiave`,
          paragraphs: [
            `Anthropic rifiuta la chiave API del calendario «${facts.name}»: è stata revocata, è scaduta, oppure non può usare il modello.`,
            goesOn,
            "Una nuova chiave si salva nelle Impostazioni del calendario, alla voce Assistente.",
          ],
        };
  },
  statuses: STATUSES,
  reasons: { cancelled: 'annullato', changed: 'spostato', user_removed: 'utente rimosso' },
  headings: {
    date: 'Data',
    start: 'Inizio',
    end: 'Fine',
    type: 'Tipo',
    email: 'E-mail',
    givenName: 'Nome',
    familyName: 'Cognome',
    status: 'Stato',
    cancelReason: 'Motivo dell\'annullamento',
    note: 'Nota',
    bookedAt: 'Prenotato il',
  },
  sheet: 'Appuntamenti',
  files: {
    calendar: (from, to) => `calendario-dal-${from}-al-${to}.xlsx`,
    mine: (from, to) => `miei-appuntamenti-dal-${from}-al-${to}.xlsx`,
    next7Days: (date) => `calendario-prossimi-7-giorni-${date}.xlsx`,
    backup: (from) => `calendario-copia-dal-${from}.xlsx`,
    closing: (date) => `calendario-ultima-copia-${date}.xlsx`,
  },
};
