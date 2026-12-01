import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { CalendarPrivacyService } from '../services/calendar-privacy.service';
import type { PageTexts } from '../texts/texts';
import { failureText } from './texts';

// The dialog that shows a calendar's own privacy notice to its people, and to a person invited to
// it before they answer (docs/GDPR_ANALYSIS.md section 6, G1). It is no screen: it is opened from
// under a screen of the calendar and from an invitation, for one calendar at a time, and reads
// the notice through GET /calendars/{calendarId}/privacy each time it is opened. Shaped like a
// service: one public stream, `void` methods, nothing started by the constructor.

// What the dialog shows while it is open: the calendar's name; `loading`, while the notice is
// read; then `notice`, the text, or null for a calendar that has none; or `failure`, why it could
// not be read.
export type CalendarPrivacyShown = { name: string; loading: boolean; notice: string | null; failure: string | null };

// Null while the dialog is closed.
export type CalendarPrivacyDialogState = CalendarPrivacyShown | null;

// What the dialog uses of the CalendarPrivacyService: the read and its result.
export type CalendarPrivacyCalls = Pick<CalendarPrivacyService, 'getPrivacy' | 'privacyResult$'>;

export class CalendarPrivacyScreen {
  private started = false;
  // The calendar whose notice is being read, so that an answer for another one is not shown.
  private asked: string | null = null;
  private readonly state = new BehaviorSubject<CalendarPrivacyDialogState>(null);
  readonly privacy$: Observable<CalendarPrivacyDialogState> = this.state.asObservable();

  constructor(
    private readonly privacy: CalendarPrivacyCalls,
    // The page texts of the language in use, kept for the object's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): from
  // then on the dialog can be opened, until the subscription returned ends, which closes it and
  // forgets what it showed.
  start(): Subscription {
    // A result that came before this start is not heard.
    let live = false;
    const subscription = this.privacy.privacyResult$.subscribe((result) => {
      const shown = this.state.getValue();
      if (!live || shown === null || !shown.loading) return;
      if (result.status === 'success') {
        if (result.calendarId === this.asked) this.state.next({ ...shown, loading: false, notice: result.privacyNotice });
      } else this.state.next({ ...shown, loading: false, failure: failureText(this.texts.failures, result.reason) });
    });
    subscription.add(() => {
      this.started = false;
      this.asked = null;
      this.state.next(null);
    });
    live = true;
    this.started = true;
    return subscription;
  }

  // Opens the dialog for a calendar, by its identifier and the name to show, and reads its notice.
  open(calendarId: string, name: string): void {
    if (!this.started) return;
    this.asked = calendarId;
    this.state.next({ name, loading: true, notice: null, failure: null });
    this.privacy.getPrivacy(calendarId);
  }

  // "Close", and the Escape key.
  close(): void {
    this.asked = null;
    if (this.state.getValue() !== null) this.state.next(null);
  }
}
