import { dateFormats, RETENTION } from '@shared-calendar/shared';
import { OPERATOR } from './operator';
import type { PageTexts } from './texts';

const GENERAL = 'Something went wrong. Please try again.';

// The texts of the page in English. The failures' sentences say what the person can do next; the
// notes beside them say why a sentence reads as it does.
export const PAGE_TEXTS_EN: PageTexts = {
  locale: 'en',
  html: {
    common: {
      cancel: 'Cancel',
      close: 'Close',
      note: 'Note',
      change: 'Change',
      loading: 'Loading…',
      from: 'From',
      to: 'To',
      edit: 'Edit',
      save: 'Save',
      delete: 'Delete',
      back: 'Back',
      confirm: 'Confirm',
      retry: 'Try again',
    },
    frame: { title: 'Shared calendar', signOut: 'Sign out', calendars: 'Calendars', screens: 'Screens', privacy: 'Privacy' },
    // The privacy notice. The operator's name and address are written here, in each language:
    // there is one installation (docs/GDPR_PLAN.md proposal P4). The lengths of keeping are
    // shared/'s RETENTION, which the code that deletes reads too.
    privacy: {
      heading: 'Privacy notice',
      intro: 'This page says which personal data the shared calendar holds about you, what for, for how long, and what you can ask.',
      whoHeading: 'Who holds your data',
      who: `The shared calendar is run by ${OPERATOR.name}, who answers for your account. For anything about your data, write to ${OPERATOR.email}.`,
      keepers: 'Each calendar has an Administrator: the person or the business that invited you. The Administrator answers for the appointments of that calendar, and may add a notice of their own, which you find in that calendar.',
      dataHeading: 'Which data, and what for',
      account: 'Your account: your e-mail address, to sign in and to write to you; your first and last name, so that the Administrators of your calendars know who books; a postal address, only if you type one, which would only serve for an invoice; your language, to write to you in it; your password, stored in a form nobody can read.',
      calendars: 'Your calendars: which calendars you were invited to and which you are in, and your appointments in them, each with its day, time, type and note, who booked it and who cancelled it.',
      technical: 'Technical records: the address your connection comes from (IP), the address asked for and the time, to keep the service safe and working. No cookie is used, nothing is measured for statistics or advertising, and nothing is loaded from another company.',
      groundHeading: 'On what ground',
      ground: 'The data is needed to give you the service you asked for when you accepted an invitation: a calendar in which you book appointments (article 6(1)(b) of the GDPR). No consent is asked because none is needed, and the data is used for nothing else.',
      seenHeading: 'Who sees it',
      seen: 'You see your own details and appointments. Once you accept an invitation, the Administrator of that calendar sees your name, your e-mail address, your postal address if you gave one and your appointments in that calendar, and receives them by e-mail as a file. The other people of a calendar see only that a time is taken, never by whom. Whoever runs the platform can reach the data to keep the service working.',
      suppliersHeading: 'Suppliers, and data outside the European Union',
      suppliers: 'The data is stored, and the e-mails are sent, with Amazon Web Services in Stockholm, in the European Union.',
      assistant: 'The assistant at the bottom of the page is Claude, a service of Anthropic, in the United States. Only when you write to it, your message and what it reads to answer you (your appointments and, for an Administrator, the names and the appointments of the calendar) are sent to Anthropic, under the safeguards the GDPR asks for such a transfer. If you never write to the assistant, nothing is sent. The Administrator of a calendar may have the assistant use an Anthropic account of their own: your conversation is then sent to Anthropic under that account, whose data terms the Administrator chose, and it can include what the assistant reads in your other calendars. The line under the assistant’s heading says when this is so.',
      keptHeading: 'For how long',
      kept: `Your account lasts until you leave your last calendar or are removed from it: it is then deleted. An appointment is deleted ${RETENTION.appointmentMonths} months after its day, and the record of its changes after ${RETENTION.eventDays} days. A conversation with the assistant is deleted after 48 hours, the technical records after 14 days. An e-mail that was sent stays in the mailbox of whoever received it.`,
      rightsHeading: 'Your rights',
      rights: 'You can read and correct your details in "My details", see your appointments and receive them as a file, and leave a calendar: with your last calendar your account is deleted.',
      asking: 'You can also ask for a copy of your data, for its correction or deletion, or for its use to be limited, and you can object to it: write to the address above or, for the appointments of a calendar, to its Administrator. You will have an answer within one month.',
      complaintHeading: 'Complaints',
      complaint: 'If you think your data is handled wrongly, you can complain to the data protection authority of your country. In Italy it is the Garante per la protezione dei dati personali (www.garanteprivacy.it).',
      updated: 'Last updated: 5 December 2026.',
    },
    login: { email: 'E-mail address', password: 'Password', signIn: 'Sign in', language: 'Language' },
    choose: {
      heading: 'Choose your password',
      aboutBefore: 'You signed in as',
      aboutAfter: 'with a temporary password. Choose your own password to go on.',
      submit: 'Choose password',
    },
    forgot: {
      open: 'Forgot your password?',
      heading: 'Choose a new password',
      about: 'Type the e-mail address you sign in with: a code to choose a new password will be sent to it.',
      send: 'Send the code',
      code: 'Code',
      another: 'Send another code',
      back: 'Back to sign in',
    },
    password: {
      heading: 'Password',
      current: 'Current password',
      newPassword: 'New password',
      newPasswordAgain: 'New password again',
      about: 'After the change you are signed out, here and on every other device, and sign in again with the new password.',
      submit: 'Change password',
    },
    reveal: { show: 'Show password', hide: 'Hide password', showKey: 'Show key', hideKey: 'Hide key' },
    week: {
      previous: 'Previous week',
      today: 'Today',
      next: 'Next week',
      mailOpen: 'E-mail…',
      movingBefore: 'Moving:',
      movingAfter: '. Choose a free time.',
      keep: 'Keep the appointment as it is',
      zoneBefore: "Times are in the calendar's time zone,",
      zoneAfter: '.',
      busy: 'busy',
      busyElsewhere: 'you have another appointment',
    },
    book: {
      titleBooking: 'Book an appointment',
      titleChange: 'Change appointment',
      from: 'From:',
      to: 'To:',
      forUser: 'For',
      start: 'Start',
      end: 'End',
      hour: 'Hour',
      minute: 'Minute',
      anywayBooking: 'Book anyway, over the capacity?',
      anywayChange: 'Change anyway, over the capacity?',
      forceBooking: 'Book anyway',
      forceChange: 'Change anyway',
      submit: 'Book',
    },
    mail: { title: 'E-mail the appointments', send: 'Send' },
    appointments: { upcoming: 'Upcoming', history: 'History', show: 'Show' },
    profile: { givenName: 'First name', familyName: 'Last name', email: 'E-mail', address: 'Postal address (optional)' },
    calendars: {
      heading: 'Calendars',
      retryLabel: 'Try again to read your calendars',
      yours: 'Your calendars',
      invitations: 'Invitations',
      open: 'Open',
      accept: 'Accept',
      decline: 'Decline',
      leave: 'Leave this calendar',
      leaveTitle: 'Leave this calendar',
      stay: 'Stay',
    },
    all: {
      heading: 'All calendars',
      retryLabel: 'Try again to read the calendars',
      name: 'Calendar name',
      keeperEmail: "Administrator's e-mail address",
      create: 'New calendar',
      rename: 'Rename',
      renameTitle: 'Rename this calendar',
      deleteAgain: 'Delete again',
      deleteTitle: 'Delete this calendar',
      typedName: "To confirm, type the calendar's name",
    },
    details: {
      heading: 'Your details',
      about: 'Before you go on, type your first name and your last name. A postal address is optional: it would only serve for an invoice. The Administrators of your calendars see what you type.',
    },
    users: {
      heading: 'Users',
      invite: 'Invite',
      retryLabel: 'Try again to read the users',
      resend: 'Send again',
      inviteTitle: 'Send an invitation',
      remove: 'Remove',
      removeTitle: 'Remove from the calendar',
      keep: 'Keep',
    },
    me: {
      heading: 'My details',
      retryLabel: 'Try again to read your details',
      editTitle: 'Edit my details',
      language: 'Language',
    },
    settings: {
      heading: 'Settings',
      retryLabel: 'Try again to read the settings',
      cancellationNotice: 'Cancellation notice',
      minBookingNotice: 'Minimum booking notice',
      bookingHorizon: 'Booking horizon',
      maxUpcoming: 'Maximum upcoming appointments per person',
      noLimit: 'No limit',
      zoneBefore: 'Time zone:',
      zoneAfter: '. It is set when the calendar is installed and cannot be changed here.',
      saved: 'Settings saved.',
      saveName: 'Save name',
      nameSaved: 'Name saved.',
      privacyHeading: 'Privacy notice of this calendar',
      privacyRetryLabel: "Try again to read the calendar's privacy notice",
      privacyAbout: 'A text of your own about the data you keep of the people of this calendar. They read it under every screen of the calendar, and a person you invite reads it before accepting, beside the notice of the platform. Leave it empty to have none.',
      privacyLabel: 'Text',
      savePrivacy: 'Save notice',
      privacySaved: 'Notice saved.',
      assistantHeading: 'Assistant',
      assistantRetryLabel: "Try again to read the assistant's settings",
      assistantKeyLabel: 'Anthropic API key',
      assistantKeyHint: 'It starts with sk-ant-. Once saved, it is never shown again.',
      assistantResponsible:
        'This key belongs to an Anthropic account I answer for. I have read its data terms. Conversations of the people of this calendar, which can include what they read in their other calendars, are sent to Anthropic under this account.',
      saveKey: 'Save the key',
      replaceKey: 'Replace',
      removeKey: 'Remove',
      removeKeyQuestion: 'Remove this key? It is deleted, and cannot be read back: to use it again you will have to type it again.',
      keepKey: 'Keep the key',
      assistantCheckNote: 'This checks that the key is accepted, not that the account has credit.',
      assistantGlobal: "May use the platform's key",
      assistantGlobalIs: "May use the platform's key:",
      assistantGlobalOnly: "Only the platform's operator can change this.",
    },
    calendarPrivacy: {
      open: 'Privacy of this calendar',
      none: 'This calendar has no notice of its own: the privacy notice of the platform says how your data is handled.',
    },
    daily: {
      heading: 'Daily e-mail',
      retryLabel: "Try again to read the daily e-mail's settings",
      enabled: 'Send the daily e-mail',
      hour: 'Hour',
      about: 'Two Excel files: the appointments booked for the next 7 days, and a backup of every appointment from the first day of last month.',
      saved: 'Daily e-mail saved.',
      submit: 'Save daily e-mail',
    },
    availability: {
      heading: 'Availability',
      types: 'Types',
      patterns: 'Weekly patterns',
      singleDate: 'A single date',
      name: 'Name',
      capacity: 'Capacity',
      weekday: 'Weekday',
      validFrom: 'Valid from',
      validUntil: 'Valid until',
      date: 'Date',
      noEnd: 'Leave empty for no end.',
      createType: 'Create type',
      createPattern: 'Create pattern',
      retryTypes: 'Try again to read the types',
      retryPatterns: 'Try again to read the weekly patterns',
      retryDate: 'Try again to read this date',
      asPatterns: 'As the weekly patterns give it',
      asNow: 'As it is now',
      editDay: 'This day only…',
      makeClosed: 'Not available on this day',
      backToPatterns: 'Back to the weekly patterns',
      thisDayOnly: 'This day only',
      add: 'Add',
      discard: 'Discard',
      saveDay: 'Save this day',
      extraWindows: 'Extra windows',
      addWindow: 'Add window',
      ended: 'ended',
      remove: 'Remove',
      editType: 'Edit type',
      changePattern: 'Change pattern',
      confirmTitle: 'Please confirm',
    },
    assistant: {
      toggle: 'Assistant',
      end: 'New conversation',
      processed: "This conversation is processed by Anthropic's Claude.",
      processedOwn: "This conversation is processed by Anthropic's Claude, under the Anthropic account of this calendar's Administrator.",
      message: 'Message',
      send: 'Send',
    },
    detail: { title: 'Appointment', when: 'When', type: 'Type', forUser: 'For', saveNote: 'Save note', cancelAppointment: 'Cancel appointment' },
  },
  frame: {
    roles: { admin: 'Administrator', user: 'User' },
    superuser: 'Super-user',
    nav: { calendars: 'Calendars', week: 'Week', appointments: 'My appointments', settings: 'Settings', users: 'Users', availability: 'Availability', me: 'My details', password: 'Password' },
  },
  failures: {
    general: GENERAL,
    reasons: {
      // Every API call (the transport reasons of docs/FRONTEND_SERVICES.md section 10.2), and the
      // login where it has the same reason.
      network: 'The server cannot be reached. Check the connection and try again.',
      server: 'The server is not answering as it should. Please try again in a moment.',
      unexpected: GENERAL,
      not_signed_in: 'You are not signed in. Please sign in again.',
      session_rejected: 'Your session has ended. Please sign in again.',
      // GET /calendar (docs/FRONTEND_SERVICES.md section 18.1).
      forbidden: 'Your account is not allowed to do this.',
      invalid_request: 'The request was not accepted. Check what you entered and try again.',
      internal_error: 'Something went wrong on the server. Please try again in a moment.',
      // Every route of a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): the calendar is
      // gone, or the person is not in it, and the answer is the same for both.
      calendar_not_found: 'This calendar does not exist, or your account is not in it.',
      // Booking, cancelling, changing and the note (docs/FRONTEND_SERVICES.md section 19.1) and the
      // list of users (docs/FRONTEND_SERVICES.md section 13.1). After a refused booking or change
      // the week is loaded again (docs/FRONTEND_ARCHITECTURE.md section 5.1), which is what the
      // sentence of `slot_taken` says: a time is full when its places are taken, one place or more
      // (docs/SHARED_CALENDAR_SPEC.md R-BOOK-07). `user_busy` is a person's own appointment in the
      // way (docs/SHARED_CALENDAR_SPEC.md R-BOOK-12); a change leaves the old appointment out of
      // that check (docs/SHARED_CALENDAR_SPEC.md R-CHG-01), which is why the sentence points to
      // changing it.
      invalid_json: 'The server could not read the request. Please try again.',
      slot_taken: 'This time is full: there is no place left. The calendar has been refreshed: please choose another time.',
      user_busy: 'You already have an appointment at this time. To move it, change that appointment instead.',
      booking_in_past: 'This time has already passed. Please choose a later one.',
      booking_notice_too_short: 'This time is too soon to be booked. Please choose a later one.',
      booking_beyond_horizon: 'This time is too far ahead to be booked yet. Please choose an earlier one.',
      outside_availability: 'This time is not within the hours open for booking. Please choose another time.',
      appointment_limit_reached: 'You have as many upcoming appointments as the calendar allows. Cancel one to book another.',
      user_not_found: 'This user no longer exists.',
      concurrent_update: 'The calendar was being changed at the same moment. Please try again.',
      appointment_not_found: 'This appointment cannot be found.',
      appointment_not_active: 'This appointment has already been cancelled, or it has ended.',
      cancellation_notice_too_short: 'It is too late to cancel this appointment.',
      // E-mail (docs/EMAIL_ARCHITECTURE.md section 9.1). `mail_unavailable` is the answer of a
      // stack where e-mail is not switched on yet (docs/EMAIL_PLAN.md finding F13).
      mail_limit_reached: 'You have asked for as many e-mails as a day allows. Please try again tomorrow.',
      mail_unavailable: 'E-mail is not available yet.',
      // The invitations (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.2, 9.3 and 9.6): the
      // person's answer to one, and the Administrator's sending of one. `details_required` cannot
      // be met while the page asks for the details first; its sentence says where to type them.
      invitation_not_found: 'This invitation is no longer waiting: it was withdrawn, or it has been answered already.',
      already_invited: 'This address has already been invited to this calendar.',
      not_pending: 'This invitation has been answered already, so it cannot be sent again.',
      details_required: 'Your details are needed first: your first name and your last name. Save them in "My details", then accept.',
      invitation_limit_reached: 'This calendar has sent as many invitations as a day allows. Please try again tomorrow.',
      // A calendar's life (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7 and 9.1): a name another
      // calendar has, whoever renames; the address of a super-user, who cannot accept an
      // invitation; and the name typed before a deletion, which is not the calendar's.
      calendar_name_taken: 'Another calendar has this name already. Choose another name.',
      administrator_not_allowed: "This address is a super-user's, who cannot be a calendar's Administrator. Choose another address.",
      name_mismatch: "The name typed is not this calendar's. Type it as it is shown.",
      // The availability types and the weekly patterns (docs/FRONTEND_SERVICES.md sections 16.1
      // and 17.1). A type is in use as docs/SHARED_CALENDAR_SPEC.md R-TYPE-03 says; two windows of
      // one date may not overlap whatever their types (docs/SHARED_CALENDAR_SPEC.md R-AV-01); and
      // the appointments a change of availability would leave outside it are listed under the
      // sentence of `availability_conflict` (docs/SHARED_CALENDAR_SPEC.md R-AV-03).
      type_name_exists: 'A type with this name exists already. Choose another name.',
      type_in_use: 'This type is in use, so it cannot be deleted. A type is in use while a weekly pattern, a date of today or later or an upcoming appointment uses it.',
      type_not_found: 'This type no longer exists.',
      pattern_not_found: 'This pattern no longer exists.',
      availability_overlap: 'Another window of the same day covers part of these hours, whatever its type. Choose other hours.',
      availability_conflict: 'This would leave booked appointments outside the hours open for booking. Cancel or move them in the week first.',
      limit_reached: 'The calendar cannot hold more of these. Delete one to create another.',
      // A single date: its own windows and its extra windows (docs/FRONTEND_SERVICES.md section
      // 17.1). A date before today, the calendar's today, cannot be changed
      // (docs/SHARED_CALENDAR_SPEC.md R-AV-02): the server says so for a page left open over
      // midnight.
      date_in_past: 'This date is now in the past, so it can no longer be changed.',
      override_not_found: 'This day no longer has windows of its own: the weekly patterns apply.',
      window_not_found: 'This extra window no longer exists.',
      // The assistant (docs/FRONTEND_SERVICES.md section 21.1): the three answers after which the
      // panel reads the conversation again, so that it shows what the server holds; each sentence
      // says so. The three reasons for which the assistant cannot answer and a full conversation
      // have their sentences in shared/, in the conversation's language.
      assistant_busy: 'The assistant was still at work on this conversation. The conversation has been read again: please look at it before going on.',
      proposal_not_found: 'This proposal was no longer waiting for an answer. The conversation has been read again.',
      nothing_to_continue: 'The assistant had nothing left to do. The conversation has been read again.',
      // A change of a proposal refused because its calendar lost the assistant meanwhile
      // (docs/CALENDAR_KEYS_ARCHITECTURE.md section 5).
      assistant_off: 'The assistant is not available for this calendar.',
      // A calendar's own key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8.3): Anthropic refused the
      // key typed, or could not be asked; nothing was saved in either case.
      assistant_key_refused: 'Anthropic does not accept this key. Check that you copied all of it.',
      assistant_unavailable: 'Anthropic could not be reached, so the key was not saved. Please try again in a moment.',
      // The login (docs/FRONTEND_SERVICES.md section 4.3). A wrong password and an unknown address
      // are one reason, so that the sentence does not say which accounts exist.
      invalid_credentials: 'The e-mail address or the password is not correct.',
      too_many_attempts: 'Too many attempts. Please wait a few minutes and try again.',
      password_reset_required: 'Your password must be reset before you can sign in. Please ask the Administrator.',
      challenge: 'This account needs a sign-in step that this page does not offer. Please ask the Administrator.',
      // The first sign-in with a temporary password (docs/FRONTEND_SERVICES.md section 4.9):
      // Cognito's 3 minutes for the new password are over, or Cognito did not take the new password.
      session_expired: 'This took too long. Please sign in again.',
      password_refused: 'This password was not accepted. Please choose another one.',
      // The change of one's own password (docs/FRONTEND_SERVICES.md section 22.3). Its other reasons
      // have the sentences above: `too_many_attempts` is the login's, since a wrong current password
      // counts towards the same lockout at Cognito.
      wrong_current_password: 'The current password is not correct.',
      // A forgotten password (docs/FRONTEND_SERVICES.md section 28.3). A wrong code, an expired one
      // and an address with no account are one reason, so that the sentence does not say which
      // accounts exist. Its other reasons have the sentences above.
      code_refused: 'This code is not correct, or it has expired. Check it, or send another code.',
    },
    // A change is refused with the cancellation's reason when its appointment is too close to be
    // moved by a User (docs/SHARED_CALENDAR_SPEC.md section 8.4): nothing was being cancelled. And
    // a change that meets the limit of upcoming appointments books nothing more: the limit was
    // lowered below what the User already holds (docs/SHARED_CALENDAR_SPEC.md R-SET-03), and the
    // way out is to cancel one, not to give up a booking.
    change: {
      cancellation_notice_too_short: 'It is too late to change this appointment.',
      appointment_limit_reached: 'You have more upcoming appointments than the calendar now allows, so this one cannot be moved. Cancel one first.',
    },
    // The limit met says how many the calendar holds, which depends on what was being created: an
    // availability type (docs/SHARED_CALENDAR_SPEC.md R-TYPE-01), a weekly pattern
    // (docs/SHARED_CALENDAR_SPEC.md R-PAT-04) or an extra window of a date
    // (docs/SHARED_CALENDAR_SPEC.md R-ONE-03).
    typeLimit: (types) => `The calendar can hold ${types} types at most. Delete one to create another.`,
    patternLimit: (patterns) => `The calendar can hold ${patterns} weekly patterns at most. Delete one to create another.`,
    windowLimit: (windows) => `A day can hold ${windows} extra windows at most. Delete one to add another.`,
    // Going back to the weekly patterns chooses no hours: the overlap is between the patterns'
    // hours, which would apply again, and an extra window of the day
    // (docs/SHARED_CALENDAR_SPEC.md section 6.5, the last row of its table).
    patternsBackOverlap: 'The hours the weekly patterns give this day overlap one of its extra windows. Delete that extra window first.',
    // The one thing that can be wrong with a message refused before the request is its length
    // (docs/CONVERSATIONAL_ARCHITECTURE.md section 4.4).
    messageRefused: (length) => `A message can be ${length} characters long at most, and cannot be empty.`,
    // The two dates are what can be wrong with a mail refused before the request
    // (docs/EMAIL_ARCHITECTURE.md section 6.5).
    mailRefused: (days) => `Choose two dates, the first not after the second, at most ${days} days in all.`,
    // `user_busy` is about the User the Administrator booked for, not about the Administrator
    // (docs/SHARED_CALENDAR_SPEC.md R-BOOK-12).
    userBusyForAdmin: 'This User already has an appointment at this time.',
  },
  password: {
    problems: {
      too_short: (minimum) => `At least ${minimum} characters.`,
      too_long: (maximum) => `At most ${maximum} characters.`,
      no_uppercase: 'An upper-case letter, A to Z.',
      no_lowercase: 'A lower-case letter, a to z.',
      no_digit: 'A digit, 0 to 9.',
      no_symbol: (symbols) => `One of these symbols: ${symbols}`,
      blank: 'No space, and no other blank character.',
      same_as_current: 'Not the same as the current password.',
    },
    currentEmpty: 'Type the password you use now.',
    againEmpty: 'Type the new password once more.',
    differ: 'The two new passwords are not the same.',
    changed: 'Password changed.',
  },
  // The first sentence is the same for every address, with an account or without
  // (docs/FRONTEND_ARCHITECTURE.md section 5.1).
  forgot: {
    sent: 'If this address has an account, a code was sent to it by e-mail. Type the code here, with your new password. If you have never signed in, no code is sent: ask your Administrator to send the invitation again.',
    codeEmpty: 'Type the code you received by e-mail.',
    changed: 'Password changed. Sign in with your new password.',
  },
  week: {
    full: 'Full',
    free: 'free',
    placesLeft: (left, capacity) => `${left} of ${capacity} places left`,
    tabLeft: (left) => `${left} left`,
    people: (count) => `${count} people`,
    loadingUsers: 'Loading the users…',
    noUsers: 'There is no User to book for.',
    fullForAdmin: 'This time is full: there is no place left.',
    busyFor: (name, what) => `${name} already has an appointment at this time (${what}).`,
    busyYou: (what) => `You already have an appointment at this time (${what}); open it to change it.`,
  },
  appointment: {
    you: 'You',
    formerUser: 'Former user',
    unnamedUser: 'User without a name',
    noNote: '—',
    removed: 'This appointment was cancelled when its user was removed from the calendar.',
    bookedBy: (by, when) => `Booked by ${by} on ${when}`,
    byYou: 'you',
    bookedByAdmin: (when) => `Booked by the Administrator on ${when}`,
    moved: 'This appointment was moved to another time.',
    cancelled: 'This appointment was cancelled.',
    ended: 'This appointment has ended.',
    until: (when) => `It can be changed or cancelled until ${when}.`,
    tooLate: 'It is too late to change or cancel this appointment.',
  },
  mail: {
    what: {
      admin: 'The whole calendar between the two dates, as an Excel file, to your own e-mail address.',
      user: 'Your appointments between the two dates, as an Excel file, to your own e-mail address.',
    },
    sentTo: (maskedAddress) => `On its way to ${maskedAddress}`,
    sentNoAddress: 'On its way to your e-mail address',
  },
  list: {
    status: { booked: 'Booked', ended: 'Ended', cancelled: 'Cancelled', changed: 'Changed', removed: 'User removed' },
    emptyUpcoming: 'You have no upcoming appointments.',
    emptyHistory: 'There are no appointments in this period.',
    bothDates: 'Choose both dates.',
    firstAfterLast: 'The first date is after the last one.',
    periodTooLong: (days) => `A period can be at most ${days} days long. Choose a shorter one.`,
  },
  // The rules' words are held to the shared schemas by the test of src/logic/profile.model.ts.
  profile: {
    givenName: (longest) => `A first name has 1 to ${longest} characters, on one line.`,
    familyName: (longest) => `A last name has 1 to ${longest} characters, on one line.`,
    email: (longest) => `An e-mail address, such as anna.rossi@example.com, of at most ${longest} characters.`,
    address: (longest) => `A postal address has at most ${longest} characters, on one or more lines. It may be left empty.`,
    notSet: 'Not set',
    languageNotSaved: (why) => `The language was not changed. ${why}`,
  },
  // The state is the link's (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.2). `who` is the
  // person's name once they accepted, their address until then.
  users: {
    status: { pending: 'invited', accepted: 'accepted', declined: 'declined' },
    resend: (who) => `Send the invitation to ${who} again`,
    remove: (who) => `Remove ${who}`,
    inviteQuestion: (email) => `An invitation will be sent to ${email}.`,
    invitedAnswer: (email) => `An invitation was sent to ${email}.`,
    // The route ends an account it made when the invitation could then not be written, so nothing
    // is kept and the same address can be tried again (docs/ARCHITECTURE.md section 4, "Inviting
    // a User").
    inviteFailed: 'The invitation could not be sent, and nothing was kept. Please try again in a moment.',
    noUsers: 'There are no users yet.',
    // Whom, what happens to their appointments (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3),
    // and that there is no way back.
    removeQuestion: (who) => `Remove ${who} from this calendar? Their appointments still to come will be cancelled. This cannot be undone.`,
    withdrawQuestion: (email) => `Withdraw the invitation of ${email}?`,
  },
  calendars: {
    none: 'You have no calendar yet.',
    openLabel: (name) => `Open ${name}`,
    acceptLabel: (name) => `Accept the invitation to ${name}`,
    declineLabel: (name) => `Decline the invitation to ${name}`,
    privacyLabel: (name) => `Privacy of ${name}`,
    leaveLabel: (name) => `Leave ${name}`,
    leaveQuestion: (name) => `Leave ${name}? Your appointments still to come in it will be cancelled. This cannot be undone.`,
    // An account with no calendar left is ended (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4):
    // the person is signed out, and reads why on the sign-in screen.
    accountEnded: 'You left your last calendar, so your account was closed. To come back, ask an Administrator for a new invitation.',
  },
  // `status` in a row is the state of the Administrator's invitation, in the words of the users
  // screen. The question before a deletion says what the server will do
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2): everything of the calendar goes, its Users
  // are not told, and a last backup is e-mailed to its Administrator and to every super-user.
  all: {
    none: 'There are no calendars yet.',
    administrator: (email, status) => `Administrator: ${email} (${status})`,
    noAdministrator: 'No Administrator',
    users: (count) => (count === 1 ? '1 user' : `${count} users`),
    deleting: 'being deleted',
    assistant: { own: 'Assistant: own key', both: "Assistant: own key, then the platform's", platform: "Assistant: the platform's key", off: 'Assistant: off' },
    resendLabel: (name) => `Send the invitation to the Administrator of ${name} again`,
    renameLabel: (name) => `Rename ${name}`,
    deleteLabel: (name) => `Delete ${name}`,
    deleteAgainLabel: (name) => `Start the deletion of ${name} again`,
    createQuestion: (name, email) => `The calendar ${name} will be created, and an invitation to be its Administrator sent to ${email}.`,
    createdAnswer: (name, email) => `The calendar ${name} was created. An invitation was sent to ${email}.`,
    // The route ends an account it made when the calendar could then not be written, so nothing is
    // kept (docs/ARCHITECTURE.md section 4, "A calendar's life").
    createFailed: 'The calendar could not be created, and nothing was kept. Please try again in a moment.',
    resendQuestion: (name, email) => `The invitation to be the Administrator of ${name} will be sent again to ${email}.`,
    resentAnswer: (email) => `The invitation was sent again to ${email}.`,
    deleteQuestion: (name) =>
      `Delete ${name}? Everything it holds will be deleted: its appointments, its availability, its Users. Its Users are not told. A last backup of its appointments is e-mailed to its Administrator and to the super-users. This cannot be undone.`,
    deleteAgainQuestion: (name) => `${name} is being deleted. Start its deletion again? No second e-mail is sent.`,
    nameRefusal: (longest) => `A calendar's name has 1 to ${longest} characters, on one line.`,
  },
  // A refusal names its field in the words of the field's label.
  settings: {
    defaults: 'These are the default settings: nobody has saved them yet.',
    lastSaved: (when) => `Last saved on ${when}`,
    ranges: {
      cancellationNoticeHours: (min, max) => `hours, from ${min} to ${max}`,
      minBookingNoticeHours: (min, max) => `hours, from ${min} to ${max}`,
      bookingHorizonDays: (min, max) => `days, from ${min} to ${max}`,
      maxFutureAppointmentsPerUser: (min, max) => `appointments, from ${min} to ${max}`,
    },
    refusals: {
      cancellationNoticeHours: (min, max) => `Cancellation notice must be a whole number from ${min} to ${max}.`,
      minBookingNoticeHours: (min, max) => `Minimum booking notice must be a whole number from ${min} to ${max}.`,
      bookingHorizonDays: (min, max) => `Booking horizon must be a whole number from ${min} to ${max}.`,
      maxFutureAppointmentsPerUser: (min, max) => `Maximum upcoming appointments per person must be a whole number from ${min} to ${max}.`,
    },
    // The hour is the calendar's (docs/EMAIL_ARCHITECTURE.md section 6.2).
    daily: {
      range: "A whole hour, from 00:00 to 23:00, in the calendar's time zone.",
      rangeIn: (timeZone) => `A whole hour, from 00:00 to 23:00, in the calendar's time zone, ${timeZone}.`,
      refusal: 'The hour must be a whole hour from 00:00 to 23:00, such as 07:00.',
    },
    assistant: {
      states: {
        own: "The assistant answers with this calendar's own key.",
        both: "The assistant answers with this calendar's own key and, if that key fails, with the platform's.",
        platform: "The assistant answers in this calendar with the platform's key.",
        off: "The assistant is not available in this calendar: save a key, or ask the platform's operator.",
      },
      keySet: (ending, since) => `A key is set, ending in …${ending}, since ${since}.`,
      checks: { accepted: 'Anthropic accepts this key.', refused: 'Anthropic refuses this key: replace it.', unknown: 'The key could not be checked now.' },
      allowed: { yes: 'yes', no: 'no' },
      keyRefusal: (shortest, longest) => `An Anthropic API key starts with sk-ant- and has ${shortest} to ${longest} letters, digits, hyphens and underscores.`,
      boxRefusal: 'Tick the box to save the key.',
      keySaved: 'Key saved.',
      keyRemoved: 'Key removed.',
      globalSaved: 'Saved.',
    },
    privacy: {
      count: (used, most) => `${used} of ${most} characters`,
      refusal: (most) => `The notice has at most ${most} characters, and no tab or other special character. Leave it empty to have none.`,
    },
  },
  availability: {
    places: (capacity) => `${capacity} places`,
    editLabel: (what) => `Edit ${what}`,
    changeLabel: (what) => `Change ${what}`,
    deleteLabel: (what) => `Delete ${what}`,
    noTypes: 'There are no types yet.',
    typeNameHint: (longest) => `A name has 1 to ${longest} characters, with no tab in it.`,
    typeCapacityHint: (min, max) => `How many people at the same time: a whole number from ${min} to ${max}.`,
    deleteType: (name) => `Delete the type ${name}? This cannot be undone.`,
    noTypeYet: 'Create a type first: a pattern needs one.',
    endNotLater: 'End must be later than Start.',
    endNotWholeHours: 'End must be a whole number of hours after Start.',
    typeNotChosen: 'Type must be chosen.',
    validFromNotDate: 'Valid from must be a date.',
    validUntilNotDate: 'Valid until must be a date, or left empty.',
    validUntilBefore: 'Valid until must not be before Valid from.',
    noPatterns: 'There are no weekly patterns yet.',
    unknownType: 'Unknown type',
    validFrom: (date) => `from ${date}`,
    validFromTo: (from, to) => `from ${from} to ${to}`,
    deletePattern: (what, validity) => `Delete the pattern ${what}, ${validity}? Its hours will no longer be open for booking. This cannot be undone.`,
    inTheWay: (count) => (count === 1 ? '1 appointment is in the way:' : `${count} appointments are in the way:`),
  },
  date: {
    dateNeeded: 'Choose a date.',
    pastDate: 'A date before today cannot be changed. The week shows what a past day had.',
    zonePending: 'The calendar is still being read. Try again in a moment.',
    draftOpen: 'Save or discard the changes to this day first.',
    noPatternHours: 'The weekly patterns give no hours on this day.',
    patternsNotKnown: 'The weekly patterns could not be read.',
    patternsApply: 'The weekly patterns apply on this day.',
    ownWindows: 'This day has its own windows, in the place of the weekly patterns.',
    notAvailable: 'This day is not available: the weekly patterns do not apply.',
    noExtras: 'This day has no extra windows.',
    deleteExtraLabel: (time, typeName) => `Delete the extra window ${time} ${typeName}`,
    deleteExtraQuestion: (time, typeName, date) =>
      `Delete the extra window ${time} ${typeName} of ${date}? Its hours will no longer be open for booking. This cannot be undone.`,
    closeQuestion: (date) => `Make ${date} not available? No hours of the weekly patterns, and none of its own, will be open for booking on this day. Its extra windows stay.`,
    reopenQuestion: (date) => `Back to the weekly patterns for ${date}? What was set for this day only will be removed. Its extra windows stay.`,
    draftEmpty: 'No window is left: saved like this, the day is not available.',
    removeLabel: (time, typeName) => `Remove ${time} ${typeName}`,
    overlapsDraft: 'Start and End overlap another window of this day. Choose other hours.',
    draftFull: (windows) => `A day can have ${windows} windows of its own at most. Remove one to add another.`,
  },
  assistant: {
    who: { person: 'You', assistant: 'Assistant', notice: 'Notice' },
    done: 'Done',
    notDone: (why) => `Not done. ${why}`,
    unknown: 'It is not known whether this was done. Please check the calendar.',
    remaining: (left) => (left <= 0 ? 'No messages left today' : left === 1 ? '1 message left today' : `${left} messages left today`),
    couldNotFinish: 'The assistant could not finish. Please ask again, in other words.',
  },
  dates: dateFormats('en'),
};
