import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { MeService } from '../services/me.service';
import type { AnswerInvitationFailureReason, InvitationAnswer, LeaveCalendarFailureReason } from '../services/me.types';
import type { PageTexts } from '../texts/texts';
import { calendarLists, sameRows, type CalendarRow, type InvitationRow } from './calendars.model';
import { failureText } from './texts';

// "Calendars" (docs/FRONTEND_ARCHITECTURE.md section 5.1), the screen outside every calendar
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13): the person's calendars with their role in
// each, and the invitations that wait, read with GET /me when the screen is shown, after every
// answer to an invitation and every leaving, a failed one included, and every time the page
// becomes visible. An invitation is accepted or declined at once; a calendar is left after a
// question. Shaped like a service: one public stream, `void` methods, nothing started by the
// constructor.

// What the dialog that asks before a leaving shows: the question, with the calendar's name;
// `leaving` while the call is under way; `failure`, why it did not go, in plain words.
export type LeaveState = { question: string; leaving: boolean; failure: string | null };

// What the view shows.
// - `calendars` and `invitations` are the lists of the last read, null until there is one and
//   after a read that failed; each another object only when it differs from the one on show.
//   `unread` is why the read failed, in plain words, in their place.
// - `none` is the sentence of a person with no calendar, null for anybody else and for a
//   super-user, who is linked to none.
// - `answering` while an answer to an invitation is under way: the buttons of the invitations are
//   off. `failure` is why the last answer did not go, until the next one.
// - `leave`: the dialog that asks, null while it is closed.
export type CalendarsState = {
  loading: boolean;
  unread: string | null;
  calendars: readonly CalendarRow[] | null;
  none: string | null;
  invitations: readonly InvitationRow[] | null;
  answering: boolean;
  failure: string | null;
  leave: LeaveState | null;
};

// What the screen reads of an answer's result and of a leaving's: that it went, or why not. A
// leaving that ended the account carries no person.
export type AnswerOutcome = { status: 'success' } | { status: 'failure'; reason: AnswerInvitationFailureReason };
export type LeaveOutcome = { status: 'success'; me: object | null } | { status: 'failure'; reason: LeaveCalendarFailureReason };

// What the screen uses of the MeService: the read, the answer to an invitation and the leaving,
// with their results.
export type CalendarsCalls = Pick<MeService, 'getMe' | 'meResult$' | 'answerInvitation' | 'leaveCalendar'> & {
  answerInvitationResult$: Observable<AnswerOutcome>;
  leaveCalendarResult$: Observable<LeaveOutcome>;
};

const NOTHING: CalendarsState = { loading: false, unread: null, calendars: null, none: null, invitations: null, answering: false, failure: null, leave: null };

export class CalendarsScreen {
  private started = false;
  // Whether the answer under way, and the leaving under way, were asked for since this start.
  private answerAsked = false;
  private leaveAsked = false;
  // The calendar the open dialog asks about.
  private leavingId: string | null = null;
  private readonly state = new BehaviorSubject<CalendarsState>(NOTHING);
  readonly calendars$: Observable<CalendarsState> = this.state.asObservable();

  // `visible$` notifies each time the page becomes visible again: nothing here reads the
  // document by itself (docs/FRONTEND_ARCHITECTURE.md section 5, rule 1).
  constructor(
    private readonly me: CalendarsCalls,
    private readonly visible$: Observable<unknown>,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // who the person is, and from then on takes the answers and the leavings, until the
  // subscription returned ends, which forgets everything.
  start(): Subscription {
    // A result stream hands its last result to a new subscriber at once: that one came before
    // this start and is not heard.
    let live = false;
    const subscription = this.me.meResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'failure') {
        // Lists that could not be read again are not left on show as if they were the present ones.
        this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason), calendars: null, invitations: null, none: null });
        return;
      }
      const read = calendarLists(this.texts, result.me);
      // The same rows as on show keep the same object, so that the view redraws nothing.
      const shown = this.state.getValue();
      const calendars = shown.calendars !== null && sameRows(shown.calendars, read.calendars) ? shown.calendars : read.calendars;
      const invitations = shown.invitations !== null && sameRows(shown.invitations, read.invitations) ? shown.invitations : read.invitations;
      const none = calendars.length === 0 && !result.me.superuser ? this.texts.calendars.none : null;
      this.patch({ loading: false, unread: null, calendars, invitations, none });
    });
    subscription.add(
      this.me.answerInvitationResult$.subscribe((result) => {
        if (!live || !this.answerAsked) return;
        this.answerAsked = false;
        this.patch({ answering: false, failure: result.status === 'failure' ? failureText(this.texts.failures, result.reason) : null });
        this.read();
      }),
    );
    subscription.add(
      this.me.leaveCalendarResult$.subscribe((result) => {
        if (!live || !this.leaveAsked) return;
        this.leaveAsked = false;
        const leave = this.state.getValue().leave;
        if (result.status === 'failure') {
          if (leave !== null) this.patch({ leave: { ...leave, leaving: false, failure: failureText(this.texts.failures, result.reason) } });
        } else {
          this.leavingId = null;
          this.patch({ leave: null });
          // The account ended with its last calendar: the person is being signed out, and nothing
          // is left to read.
          if (result.me === null) return;
        }
        this.read();
      }),
    );
    subscription.add(
      this.visible$.subscribe(() => {
        if (live) this.read();
      }),
    );
    subscription.add(() => {
      this.started = false;
      this.answerAsked = false;
      this.leaveAsked = false;
      this.leavingId = null;
      this.state.next(NOTHING);
    });
    live = true;
    this.started = true;
    this.read();
    return subscription;
  }

  // Reads again after a read that failed: the way to try again.
  retry(): void {
    if (this.started) this.read();
  }

  // "Accept" or "Decline" on an invitation: sent at once. An answer under way is not followed by
  // another.
  answer(calendarId: string, answer: InvitationAnswer): void {
    if (!this.started || this.state.getValue().answering) return;
    this.answerAsked = true;
    this.patch({ answering: true, failure: null });
    this.me.answerInvitation(calendarId, answer);
  }

  // "Leave this calendar" on a row: the dialog opens with its question. Nothing for the calendar's
  // Administrator, whose row offers no leaving.
  askLeave(row: CalendarRow): void {
    if (!this.started || row.leaveLabel === null) return;
    this.leavingId = row.calendarId;
    this.leaveAsked = false;
    this.patch({ leave: { question: this.texts.calendars.leaveQuestion(row.name), leaving: false, failure: null } });
  }

  // "Leave this calendar" in the dialog: the leaving is sent, once.
  confirmLeave(): void {
    const leave = this.state.getValue().leave;
    if (!this.started || this.leavingId === null || leave === null || leave.leaving) return;
    this.leaveAsked = true;
    this.patch({ leave: { ...leave, leaving: true, failure: null } });
    this.me.leaveCalendar(this.leavingId);
  }

  // "Stay" or the Escape key: the dialog closes. A leaving already sent goes on, and the lists are
  // read again at its result, but the dialog does not open again for it.
  closeLeave(): void {
    if (!this.started) return;
    this.leavingId = null;
    this.patch({ leave: null });
  }

  private read(): void {
    this.patch({ loading: true });
    this.me.getMe();
  }

  private patch(change: Partial<CalendarsState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
