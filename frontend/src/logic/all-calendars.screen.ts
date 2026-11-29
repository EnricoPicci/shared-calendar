import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { CalendarsService } from '../services/calendars.service';
import type {
  CreateCalendarFailureReason,
  DeleteCalendarFailureReason,
  RenameCalendarFailureReason,
  ResendAdministratorFailureReason,
} from '../services/calendars.types';
import type { PageTexts } from '../texts/texts';
import { allCalendarRows, calendarNameFor, type AllCalendarRow } from './all-calendars.model';
import { sameRows } from './calendars.model';
import { failureText } from './texts';
import { emailFor } from './users.model';

// "All calendars" (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13), the super-user's screen outside
// every calendar: every calendar read with GET /calendars when the screen is shown; a calendar
// created with the name and the Administrator's address the form holds, after a last look; the
// Administrator's pending invitation sent again, after the same look; a calendar renamed; and a
// calendar deleted, or its deletion started again, with its name typed
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7). The list is read again after every result of
// these, a failure included, and every time `again$` notifies. Shaped like a service: one public
// stream, `void` methods, nothing started by the constructor.

// What the form is filled with: another object only when the form is to be filled again, which is
// after a creation that went, with nothing.
export type CreateFields = { name: string; email: string };

// What the dialog of the last look shows: the look itself (`question`); `sending` while the call is
// under way; then either `answer`, that it went, or `failure`, why it did not, in plain words.
export type LookState = { question: string; sending: boolean; answer: string | null; failure: string | null };

// What the dialog that renames shows: `name`, what its field is filled with when it opens;
// `refusal`, why the name typed was not sent; `saving` while the call is under way; `failure`, why
// it did not go.
export type RenameState = { name: string; saving: boolean; refusal: string | null; failure: string | null };

// What the dialog that deletes shows: the question, which says what the deletion does; `deleting`
// while the call is under way; `failure`, why it did not go.
export type DeleteState = { question: string; deleting: boolean; failure: string | null };

// What the view shows.
// - `rows` is the last list read, null until there is one and after a read that failed; another
//   object only when the list read differs from the one on show. `empty` is the sentence of a list
//   with no row. `unread` is why the list could not be read, in plain words, in its place.
// - `refusals` are why the form was not sent, by field, each until the next "New calendar" or
//   until its field is right.
// - `look`, `rename`, `remove`: the three dialogs, each null while it is closed.
export type AllCalendarsState = {
  loading: boolean;
  unread: string | null;
  rows: readonly AllCalendarRow[] | null;
  empty: string | null;
  fields: CreateFields;
  refusals: { name: string | null; email: string | null };
  look: LookState | null;
  rename: RenameState | null;
  remove: DeleteState | null;
};

// What the screen reads of each write's result: that it went, or why it did not.
export type CreateOutcome = { status: 'success' } | { status: 'failure'; reason: CreateCalendarFailureReason };
export type ResendOutcome = { status: 'success' } | { status: 'failure'; reason: ResendAdministratorFailureReason };
export type RenameOutcome = { status: 'success' } | { status: 'failure'; reason: RenameCalendarFailureReason };
export type DeleteOutcome = { status: 'success' } | { status: 'failure'; reason: DeleteCalendarFailureReason };

// What the screen uses of the CalendarsService: its five calls and their results.
export type AllCalendarsCalls = Pick<CalendarsService, 'listCalendars' | 'listCalendarsResult$' | 'createCalendar' | 'renameCalendar' | 'deleteCalendar' | 'resendAdministratorInvitation'> & {
  createCalendarResult$: Observable<CreateOutcome>;
  resendAdministratorResult$: Observable<ResendOutcome>;
  renameCalendarResult$: Observable<RenameOutcome>;
  deleteCalendarResult$: Observable<DeleteOutcome>;
};

// What the dialog of the last look will send at "Confirm": a calendar to create, or the invitation
// of a calendar's Administrator again.
type Looked = { kind: 'create'; name: string; email: string } | { kind: 'resend'; calendarId: string; email: string };

const NO_REFUSAL = { name: null, email: null };
const NOTHING: AllCalendarsState = { loading: false, unread: null, rows: null, empty: null, fields: { name: '', email: '' }, refusals: NO_REFUSAL, look: null, rename: null, remove: null };

export class AllCalendarsScreen {
  private started = false;
  // What the dialog of the last look is about, and which of its two calls was sent from it and not
  // answered yet: only that one's result is shown there.
  private looked: Looked | null = null;
  private lookAsked: Looked['kind'] | null = null;
  // The calendar the open dialog renames, and the one the open dialog deletes; and whether the
  // call of each was sent from it and not answered yet.
  private renaming: string | null = null;
  private renameAsked = false;
  private removing: string | null = null;
  private removeAsked = false;
  private readonly state = new BehaviorSubject<AllCalendarsState>(NOTHING);
  readonly all$: Observable<AllCalendarsState> = this.state.asObservable();

  // `again$` notifies each time the list is to be read again, the page becoming visible above all:
  // nothing here reads the document by itself (docs/FRONTEND_ARCHITECTURE.md section 5, rule 1).
  constructor(
    private readonly calendars: AllCalendarsCalls,
    private readonly again$: Observable<unknown>,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // the list, and from then on takes the writes, until the subscription returned ends, which
  // forgets everything. After a failed write the server may still have applied it, so the list is
  // read again then too.
  start(): Subscription {
    // A result stream hands its last result to a new subscriber at once: that one came before
    // this start and is not heard.
    let live = false;
    const subscription = this.calendars.listCalendarsResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'failure') {
        // A list that could not be read again is not left on show as if it were the present one.
        this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason), rows: null, empty: null });
        return;
      }
      const read = allCalendarRows(this.texts, result.calendars);
      // The same rows as on show keep the same object, so that the view redraws nothing.
      const shown = this.state.getValue().rows;
      const rows = shown !== null && sameRows(shown, read) ? shown : read;
      this.patch({ loading: false, unread: null, rows, empty: rows.length === 0 ? this.texts.all.none : null });
    });
    subscription.add(
      this.calendars.createCalendarResult$.subscribe((result) => {
        if (!live) return;
        // Once the calendar is created the form is emptied; on a failure what was typed stays.
        if (result.status === 'success') this.patch({ fields: { name: '', email: '' } });
        this.answered('create', result);
        this.read();
      }),
    );
    subscription.add(
      this.calendars.resendAdministratorResult$.subscribe((result) => {
        if (!live) return;
        this.answered('resend', result);
        this.read();
      }),
    );
    subscription.add(
      this.calendars.renameCalendarResult$.subscribe((result) => {
        if (!live) return;
        const rename = this.state.getValue().rename;
        if (this.renameAsked && rename !== null) {
          this.renameAsked = false;
          if (result.status === 'success') this.closeRename();
          else this.patch({ rename: { ...rename, saving: false, failure: failureText(this.texts.failures, result.reason) } });
        }
        this.read();
      }),
    );
    subscription.add(
      this.calendars.deleteCalendarResult$.subscribe((result) => {
        if (!live) return;
        const remove = this.state.getValue().remove;
        if (this.removeAsked && remove !== null) {
          this.removeAsked = false;
          if (result.status === 'success') this.closeDelete();
          else this.patch({ remove: { ...remove, deleting: false, failure: failureText(this.texts.failures, result.reason) } });
        }
        this.read();
      }),
    );
    subscription.add(
      this.again$.subscribe(() => {
        if (live) this.read();
      }),
    );
    subscription.add(() => {
      this.started = false;
      this.looked = null;
      this.lookAsked = null;
      this.renaming = null;
      this.renameAsked = false;
      this.removing = null;
      this.removeAsked = false;
      this.state.next(NOTHING);
    });
    live = true;
    this.started = true;
    this.read();
    return subscription;
  }

  // Reads the list again after a read that failed: the way to try again.
  retry(): void {
    if (this.started) this.read();
  }

  // At every change of the form: a refused field is checked again, so that its refusal goes once it
  // is right.
  typed(name: string, email: string): void {
    const { refusals } = this.state.getValue();
    if (!this.started || (refusals.name === null && refusals.email === null)) return;
    const checked = this.check(name, email);
    this.patch({ refusals: { name: refusals.name === null ? null : checked.refusals.name, email: refusals.email === null ? null : checked.refusals.email } });
  }

  // "New calendar", with the name and the address as the form holds them. A field that does not
  // follow its rule is said under it and nothing is sent; otherwise the dialog of the last look
  // opens with both, as the shared rules make them, and the calendar is created only at "Confirm".
  create(name: string, email: string): void {
    if (!this.started) return;
    const checked = this.check(name, email);
    this.patch({ refusals: checked.refusals });
    if (checked.name === null || checked.email === null) return;
    this.ask({ kind: 'create', name: checked.name, email: checked.email }, this.texts.all.createQuestion(checked.name, checked.email));
  }

  // "Send again" on a row whose Administrator's invitation waits: the dialog of the last look opens
  // with the calendar and the address.
  resend(row: AllCalendarRow): void {
    if (this.started && row.resendLabel !== null) this.ask({ kind: 'resend', calendarId: row.calendarId, email: row.email }, this.texts.all.resendQuestion(row.name, row.email));
  }

  // "Confirm" in the dialog of the last look: the creation or the resend is sent, once.
  confirm(): void {
    const looked = this.looked;
    const look = this.state.getValue().look;
    if (!this.started || looked === null || look === null || look.sending || look.answer !== null) return;
    this.lookAsked = looked.kind;
    this.patch({ look: { ...look, sending: true, failure: null } });
    if (looked.kind === 'create') this.calendars.createCalendar(looked.name, looked.email);
    else this.calendars.resendAdministratorInvitation(looked.calendarId);
  }

  // "Back", "Close" or the Escape key: the dialog closes. A call already sent goes on, and the list
  // is read again at its result, but the dialog does not open again for it.
  closeLook(): void {
    if (!this.started) return;
    this.looked = null;
    this.lookAsked = null;
    this.patch({ look: null });
  }

  // "Rename" on a row: the dialog opens with the calendar's name. Nothing for a calendar being
  // deleted, whose row offers no rename.
  askRename(row: AllCalendarRow): void {
    if (!this.started || row.renameLabel === null) return;
    this.renaming = row.calendarId;
    this.renameAsked = false;
    this.patch({ rename: { name: row.name, saving: false, refusal: null, failure: null } });
  }

  // "Save" in the dialog that renames, with the name as its field holds it. A name that does not
  // follow its rule is said under the field and nothing is sent.
  rename(name: string): void {
    const rename = this.state.getValue().rename;
    if (!this.started || this.renaming === null || rename === null || rename.saving) return;
    const checked = calendarNameFor(this.texts.all, name);
    if ('refusal' in checked) {
      this.patch({ rename: { ...rename, refusal: checked.refusal, failure: null } });
      return;
    }
    this.renameAsked = true;
    this.patch({ rename: { ...rename, saving: true, refusal: null, failure: null } });
    this.calendars.renameCalendar(this.renaming, checked.name);
  }

  // "Cancel" or the Escape key: the dialog closes. A rename already sent goes on.
  closeRename(): void {
    if (!this.started) return;
    this.renaming = null;
    this.renameAsked = false;
    this.patch({ rename: null });
  }

  // "Delete" on a row, or "Delete again" on a calendar being deleted: the dialog opens with what
  // the deletion does, or with what starting it again does.
  askDelete(row: AllCalendarRow): void {
    if (!this.started) return;
    this.removing = row.calendarId;
    this.removeAsked = false;
    const question = row.deleting ? this.texts.all.deleteAgainQuestion(row.name) : this.texts.all.deleteQuestion(row.name);
    this.patch({ remove: { question, deleting: false, failure: null } });
  }

  // "Delete" in the dialog, with the name as typed. The server compares it with the calendar's
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2); a text that is no name at all is answered
  // here as a wrong name is, and nothing is sent.
  confirmDelete(typed: string): void {
    const remove = this.state.getValue().remove;
    if (!this.started || this.removing === null || remove === null || remove.deleting) return;
    const checked = calendarNameFor(this.texts.all, typed);
    if ('refusal' in checked) {
      this.patch({ remove: { ...remove, failure: failureText(this.texts.failures, 'name_mismatch') } });
      return;
    }
    this.removeAsked = true;
    this.patch({ remove: { ...remove, deleting: true, failure: null } });
    this.calendars.deleteCalendar(this.removing, checked.name);
  }

  // "Keep" or the Escape key: the dialog closes. A deletion already sent goes on.
  closeDelete(): void {
    if (!this.started) return;
    this.removing = null;
    this.removeAsked = false;
    this.patch({ remove: null });
  }

  // The form's two fields against their rules: each as its rule makes it, or null with its refusal.
  private check(name: string, email: string): { name: string | null; email: string | null; refusals: AllCalendarsState['refusals'] } {
    const named = calendarNameFor(this.texts.all, name);
    const addressed = emailFor(this.texts.profile, email);
    return {
      name: 'name' in named ? named.name : null,
      email: 'email' in addressed ? addressed.email : null,
      refusals: { name: 'refusal' in named ? named.refusal : null, email: 'refusal' in addressed ? addressed.refusal : null },
    };
  }

  private ask(looked: Looked, question: string): void {
    this.looked = looked;
    this.lookAsked = null;
    this.patch({ look: { question, sending: false, answer: null, failure: null } });
  }

  // The result of a creation or a resend, shown in the dialog that sent it, if it is still open.
  // The answer is the same whatever the address: it says that an invitation went, never whether the
  // address had an account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
  private answered(kind: Looked['kind'], result: CreateOutcome | ResendOutcome): void {
    const look = this.state.getValue().look;
    const looked = this.looked;
    if (this.lookAsked !== kind || looked === null || look === null) return;
    this.lookAsked = null;
    if (result.status === 'success') {
      const answer = looked.kind === 'create' ? this.texts.all.createdAnswer(looked.name, looked.email) : this.texts.all.resentAnswer(looked.email);
      this.patch({ look: { ...look, sending: false, answer } });
    } else {
      // A creation the server failed says that nothing was kept; any other failure, its own sentence.
      const failure = kind === 'create' && result.reason === 'internal_error' ? this.texts.all.createFailed : failureText(this.texts.failures, result.reason);
      this.patch({ look: { ...look, sending: false, failure } });
    }
  }

  private read(): void {
    this.patch({ loading: true });
    this.calendars.listCalendars();
  }

  private patch(change: Partial<AllCalendarsState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
