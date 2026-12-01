import { PRIVACY_LIMITS, PrivacyNotice } from '@shared-calendar/shared';
import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { CalendarPrivacyService } from '../services/calendar-privacy.service';
import type { PageTexts } from '../texts/texts';
import { failureText } from './texts';

// The settings' part that holds the calendar's own privacy notice, for its Administrator and for
// a super-user (docs/GDPR_ANALYSIS.md section 6, G1): the field filled with the notice read
// through GET /calendars/{calendarId}/privacy, the text typed checked before any call, and saved
// through PUT on the same address; an empty field takes the notice away. It stands apart from
// the calendar's settings: a failure of one hides nothing of the other. Shaped like a service:
// one public stream, `void` methods, nothing started by the constructor.

// What the field is filled with: another object only when the field is to be filled again, after
// the read and after a save that succeeded, with the text as the server stored it.
export type NoticeField = { notice: string };

// What the part shows: `loading`, while the notice is read; `unread`, why it could not be;
// `count`, how many characters the text holds of those it may; `refusal`, why the text typed was
// not sent; `failure`, why a save sent did not succeed; `saved`, that the last save did, until
// the next save or edit.
export type PrivacyNoticeState = {
  field: NoticeField;
  loading: boolean;
  unread: string | null;
  count: string;
  saving: boolean;
  refusal: string | null;
  failure: string | null;
  saved: boolean;
};

// What the part uses of the CalendarPrivacyService: the read, the save and their results.
export type PrivacyNoticeCalls = Pick<CalendarPrivacyService, 'getPrivacy' | 'savePrivacy' | 'privacyResult$' | 'saveResult$'>;

const NOTHING: PrivacyNoticeState = { field: { notice: '' }, loading: false, unread: null, count: '', saving: false, refusal: null, failure: null, saved: false };

export class PrivacyNoticeScreen {
  private started = false;
  private readonly state = new BehaviorSubject<PrivacyNoticeState>(NOTHING);
  readonly notice$: Observable<PrivacyNoticeState> = this.state.asObservable();

  constructor(
    private readonly privacy: PrivacyNoticeCalls,
    private readonly calendarId: string,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // the notice and from then on takes the saves, until the subscription returned ends, which
  // forgets everything.
  start(): Subscription {
    // A result that came before this start is not heard.
    let live = false;
    const subscription = this.privacy.privacyResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'success') this.patch({ loading: false, unread: null, ...this.filled(result.privacyNotice) });
      else this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason) });
    });
    subscription.add(
      this.privacy.saveResult$.subscribe((result) => {
        if (!live) return;
        if (result.status === 'success') this.patch({ saving: false, saved: true, failure: null, ...this.filled(result.privacyNotice) });
        else this.patch({ saving: false, failure: failureText(this.texts.failures, result.reason) });
      }),
    );
    subscription.add(() => {
      this.started = false;
      this.state.next(NOTHING);
    });
    live = true;
    this.started = true;
    this.patch({ loading: true, count: this.countOf('') });
    this.privacy.getPrivacy(this.calendarId);
    return subscription;
  }

  // "Try again", after a read that failed.
  retry(): void {
    if (!this.started) return;
    this.patch({ loading: true, unread: null });
    this.privacy.getPrivacy(this.calendarId);
  }

  // "Save notice", with the text as the field holds it. An empty field takes the notice away. A
  // text that does not follow its rule is said under the field and nothing is sent.
  save(text: string): void {
    if (!this.started || this.state.getValue().saving) return;
    if (text.trim() === '') {
      this.patch({ refusal: null, saved: false, failure: null, saving: true });
      this.privacy.savePrivacy(this.calendarId, null);
      return;
    }
    const checked = PrivacyNotice.safeParse(text);
    if (!checked.success) {
      this.patch({ refusal: this.texts.settings.privacy.refusal(PRIVACY_LIMITS.noticeLength), saved: false });
      return;
    }
    this.patch({ refusal: null, saved: false, failure: null, saving: true });
    this.privacy.savePrivacy(this.calendarId, checked.data);
  }

  // Something was typed: the count follows the text, and "saved" no longer describes what the
  // field holds.
  edited(text: string): void {
    if (!this.started) return;
    this.patch({ count: this.countOf(text), saved: false });
  }

  // The field filled again with a notice as it is stored, null being none, and its count.
  private filled(notice: string | null): Pick<PrivacyNoticeState, 'field' | 'count'> {
    return { field: { notice: notice ?? '' }, count: this.countOf(notice ?? '') };
  }

  // The characters a text holds once trimmed, as the rule counts them, of those it may hold.
  private countOf(text: string): string {
    return this.texts.settings.privacy.count(text.trim().length, PRIVACY_LIMITS.noticeLength);
  }

  private patch(change: Partial<PrivacyNoticeState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
