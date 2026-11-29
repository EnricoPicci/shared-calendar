import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { CalendarsService } from '../services/calendars.service';
import type { RenameCalendarResult } from '../services/calendars.types';
import type { PageTexts } from '../texts/texts';
import { calendarNameFor } from './all-calendars.model';
import { failureText } from './texts';

// The settings' part that renames the calendar on screen, for its Administrator and for a
// super-user (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.1): the field filled with the
// calendar's name, the name typed checked before any call, and saved through
// PUT /calendars/{calendarId}. It stands apart from the calendar's settings: a failure of one hides
// nothing of the other. Shaped like a service: one public stream, `void` methods, nothing started
// by the constructor.

// What the field is filled with: another object only when the field is to be filled again, at the
// start and after a save that succeeded, with the name as the server stored it.
export type NameField = { name: string };

// What the part shows: `refusal`, why the name typed was not sent; `failure`, why a save sent did
// not succeed; `saved`, that the last save did, until the next save or edit.
export type CalendarNameState = { field: NameField; saving: boolean; refusal: string | null; failure: string | null; saved: boolean };

// What the part uses of the CalendarsService: the rename and its result.
export type CalendarNameCalls = Pick<CalendarsService, 'renameCalendar'> & { renameCalendarResult$: Observable<RenameCalendarResult> };

const NOTHING: CalendarNameState = { field: { name: '' }, saving: false, refusal: null, failure: null, saved: false };

export class CalendarNameScreen {
  private started = false;
  // The calendar's name as last known: the one handed in, then the one of each save that went.
  private name: string;
  private readonly state = new BehaviorSubject<CalendarNameState>(NOTHING);
  readonly name$: Observable<CalendarNameState> = this.state.asObservable();

  constructor(
    private readonly calendars: CalendarNameCalls,
    private readonly calendar: { calendarId: string; name: string },
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {
    this.name = calendar.name;
  }

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): fills
  // the field with the calendar's name and from then on takes the saves, until the subscription
  // returned ends, which forgets everything but the name.
  start(): Subscription {
    // A result that came before this start is not heard.
    let live = false;
    const subscription = this.calendars.renameCalendarResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'success') {
        this.name = result.name;
        this.patch({ saving: false, saved: true, failure: null, field: { name: result.name } });
      } else this.patch({ saving: false, failure: failureText(this.texts.failures, result.reason) });
    });
    subscription.add(() => {
      this.started = false;
      this.state.next(NOTHING);
    });
    live = true;
    this.started = true;
    this.patch({ field: { name: this.name } });
    return subscription;
  }

  // "Save name", with the name as the field holds it. A name that does not follow its rule is said
  // under the field and nothing is sent.
  save(name: string): void {
    if (!this.started || this.state.getValue().saving) return;
    const checked = calendarNameFor(this.texts.all, name);
    if ('refusal' in checked) {
      this.patch({ refusal: checked.refusal, saved: false });
      return;
    }
    this.patch({ refusal: null, saved: false, failure: null, saving: true });
    this.calendars.renameCalendar(this.calendar.calendarId, checked.name);
  }

  // Something was typed: "saved" no longer describes what the field holds.
  edited(): void {
    if (this.state.getValue().saved) this.patch({ saved: false });
  }

  private patch(change: Partial<CalendarNameState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
