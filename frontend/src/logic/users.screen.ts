import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { UsersService } from '../services/users.service';
import type { InviteUserFailureReason, ResendInvitationFailureReason } from '../services/users.types';
import type { PageTexts } from '../texts/texts';
import { failureText } from './texts';
import { emailFor, sameRow, userRows, type UserRow } from './users.model';

// The users screen (docs/FRONTEND_ARCHITECTURE.md section 5.1): the Users of the calendar read
// when the screen is shown; a person invited by the address the form holds, after a last look at
// that address; a pending invitation sent again, after the same look; the address checked before
// any call, and the list read again after every invitation, resend and removal and every time the
// page becomes visible. Shaped like a service: one public stream, `void` methods, nothing started
// by the constructor.

// What the form is filled with: another object only when the form is to be filled again, which is
// after an invitation that went, with nothing.
export type InviteField = { email: string };

// What the invitation's dialog shows: the last look at the address (`question`); `sending` while
// the invitation or the resend is under way; then either `answer`, where the invitation went, or
// `failure`, why it did not go, in plain words.
export type InviteState = { question: string; sending: boolean; answer: string | null; failure: string | null };

// What the users view shows.
// - `rows` is the last list read, null until there is one and after a read that failed;
//   another object only when the list read differs from the one on show. `empty` is the
//   sentence of a list with no row. `unread` is why the list could not be read, in plain
//   words, in its place.
// - `refusal` is why the address was not sent. It lasts until the next "Invite", or until the
//   field is right.
// - `invite`: the invitation's dialog, null while it is closed.
export type UsersState = {
  loading: boolean;
  unread: string | null;
  rows: readonly UserRow[] | null;
  empty: string | null;
  field: InviteField;
  refusal: string | null;
  invite: InviteState | null;
};

// What the screen reads of an invitation's result: that it went, or why it did not.
export type InviteOutcome = { status: 'success' } | { status: 'failure'; reason: InviteUserFailureReason };
// What the screen reads of a resend's result: that it went, or why it did not.
export type ResendOutcome = { status: 'success' } | { status: 'failure'; reason: ResendInvitationFailureReason };

// What the screen uses of the UsersService: the read of the list, the invitation, the resend, and
// the results of the four calls. The removal itself is called by the view, from its dialog.
export type UsersCalls = Pick<UsersService, 'listUsers' | 'listUsersResult$' | 'inviteUser' | 'resendInvitation'> & {
  inviteUserResult$: Observable<InviteOutcome>;
  resendInvitationResult$: Observable<ResendOutcome>;
  removeUserResult$: Observable<unknown>;
};

// What the invitation's dialog will send at "Confirm": an invitation to an address, or the
// invitation of a person again.
type Invitation = { kind: 'invite'; email: string } | { kind: 'resend'; userId: string; email: string };

const NOTHING: UsersState = { loading: false, unread: null, rows: null, empty: null, field: { email: '' }, refusal: null, invite: null };

export class UsersScreen {
  private started = false;
  // What the invitation's dialog shows the look for, and which of the two calls was sent from it
  // and not answered yet: only that one's result is shown there.
  private invitation: Invitation | null = null;
  private inviteAsked: Invitation['kind'] | null = null;
  private readonly state = new BehaviorSubject<UsersState>(NOTHING);
  readonly users$: Observable<UsersState> = this.state.asObservable();

  // `visible$` notifies each time the page becomes visible again: nothing here reads the
  // document by itself (docs/FRONTEND_ARCHITECTURE.md section 5, rule 1).
  constructor(
    private readonly users: UsersCalls,
    private readonly visible$: Observable<unknown>,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // the list, and from then on takes the invitations, until the subscription returned ends. Until
  // then it also reads the list again:
  // - at every result of an invitation, a resend or a removal, a failure included: after a failed
  //   write the server may still have applied it (docs/SHARED_CALENDAR_SPEC.md section 16.3), and
  //   a removal answered "no such user" means the list on show is old;
  // - every time the page becomes visible.
  // The end of the subscription forgets everything: the next start reads again.
  start(): Subscription {
    // A result stream hands its last result to a new subscriber at once: that one came before
    // this start, perhaps a list the book dialog of the week asked for, and is not heard.
    let live = false;
    const subscription = this.users.listUsersResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'failure') {
        // A list that could not be read again is not left on show as if it were the present one.
        this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason), rows: null, empty: null });
        return;
      }
      const read = userRows(this.texts.users, result.users);
      // The same users as on show keep the same object, so that the view redraws nothing.
      const shown = this.state.getValue().rows;
      const same = shown !== null && shown.length === read.length && read.every((row, i) => sameRow(row, shown[i]!));
      const rows = same ? shown : read;
      this.patch({ loading: false, unread: null, rows, empty: rows.length === 0 ? this.texts.users.noUsers : null });
    });
    subscription.add(
      this.users.inviteUserResult$.subscribe((result) => {
        if (!live) return;
        // Once the invitation went the form is emptied; on a failure what was typed stays.
        if (result.status === 'success') this.patch({ field: { email: '' } });
        this.answered('invite', result);
        this.read();
      }),
    );
    subscription.add(
      this.users.resendInvitationResult$.subscribe((result) => {
        if (!live) return;
        this.answered('resend', result);
        this.read();
      }),
    );
    const again = () => {
      if (live) this.read();
    };
    subscription.add(this.users.removeUserResult$.subscribe(again));
    subscription.add(this.visible$.subscribe(again));
    subscription.add(() => {
      this.started = false;
      this.invitation = null;
      this.inviteAsked = null;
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

  // At every change of the form: a refused address is checked again, so that its refusal goes once
  // it is right.
  typed(email: string): void {
    if (!this.started || this.state.getValue().refusal === null) return;
    const checked = emailFor(this.texts.profile, email);
    this.patch({ refusal: 'refusal' in checked ? checked.refusal : null });
  }

  // "Invite", with the address as the form holds it. A text that is no address is said under the
  // field and nothing is sent; otherwise the invitation's dialog opens with the address, as the
  // shared rule makes it, and the person is invited only at "Confirm"
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1).
  invite(email: string): void {
    if (!this.started) return;
    const checked = emailFor(this.texts.profile, email);
    if ('refusal' in checked) {
      this.patch({ refusal: checked.refusal });
      return;
    }
    this.patch({ refusal: null });
    this.ask({ kind: 'invite', email: checked.email });
  }

  // "Send again" on a row whose invitation waits: the invitation's dialog opens with the person's
  // address.
  resend(row: UserRow): void {
    if (this.started && row.status === 'pending') this.ask({ kind: 'resend', userId: row.userId, email: row.email });
  }

  // "Confirm" in the invitation's dialog: the invitation or the resend is sent, once.
  confirm(): void {
    const invitation = this.invitation;
    const invite = this.state.getValue().invite;
    if (!this.started || invitation === null || invite === null || invite.sending || invite.answer !== null) return;
    this.inviteAsked = invitation.kind;
    this.patch({ invite: { ...invite, sending: true, failure: null } });
    if (invitation.kind === 'invite') this.users.inviteUser(invitation.email);
    else this.users.resendInvitation(invitation.userId);
  }

  // "Back", "Close" or the Escape key: the dialog closes. A call already sent goes on, and the list
  // is read again at its result, but the dialog does not open again for it.
  closeInvite(): void {
    if (!this.started) return;
    this.invitation = null;
    this.inviteAsked = null;
    this.patch({ invite: null });
  }

  private ask(invitation: Invitation): void {
    this.invitation = invitation;
    this.inviteAsked = null;
    this.patch({ invite: { question: this.texts.users.inviteQuestion(invitation.email), sending: false, answer: null, failure: null } });
  }

  // The result of an invitation or a resend, shown in the dialog that sent it, if it is still open.
  // The answer is the same whatever the address: it says that an invitation went, never whether
  // the address had an account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
  private answered(kind: Invitation['kind'], result: InviteOutcome | ResendOutcome): void {
    const invite = this.state.getValue().invite;
    if (this.inviteAsked !== kind || this.invitation === null || invite === null) return;
    this.inviteAsked = null;
    if (result.status === 'success') this.patch({ invite: { ...invite, sending: false, answer: this.texts.users.invitedAnswer(this.invitation.email) } });
    else {
      // An invitation the server failed says that nothing was kept; any other failure, its own sentence.
      const failure = kind === 'invite' && result.reason === 'internal_error' ? this.texts.users.inviteFailed : failureText(this.texts.failures, result.reason);
      this.patch({ invite: { ...invite, sending: false, failure } });
    }
  }

  private read(): void {
    this.patch({ loading: true });
    this.users.listUsers();
  }

  private patch(change: Partial<UsersState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
