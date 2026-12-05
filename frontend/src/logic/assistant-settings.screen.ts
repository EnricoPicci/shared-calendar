import type { CalendarAssistant } from '@shared-calendar/shared';
import { BehaviorSubject, Subject, type Observable, type Subscription } from 'rxjs';
import type { AssistantSettingsService } from '../services/assistant-settings.service';
import type { CalendarSettingsService } from '../services/calendar-settings.service';
import type { PageTexts } from '../texts/texts';
import { assistantKeyFor, assistantShown, checkShown, type ShownAssistant, type ShownCheck } from './assistant-settings.model';
import { failureText } from './texts';

// The settings' part "Assistant" (docs/CALENDAR_KEYS_ARCHITECTURE.md section 11): the calendar's
// own Anthropic API key, saved, replaced, removed and checked, and whether the calendar may use
// the platform's key, which a super-user changes and the Administrator reads. Shaped like a
// service: one public stream of state, `void` methods, nothing started by the constructor. A key
// is handed to the service's call and is kept nowhere here: not in the state, not in a field.

// What the part's view shows.
// - `loading` while the first read is away; `unread` is why it failed, null otherwise.
// - `shown` is the calendar's assistant in words, null until it is read.
// - `check` is what Anthropic said of the key that is set; null without a key, and while the
//   answer is awaited.
// - `entering`: the form of the key is on show, for a calendar without a key and after "Replace";
//   `replacing` says which, the form then having its "Cancel".
// - `asking`: the question of "Remove" is on show.
// - `superuser`: the person changes the switch; anybody else reads it.
// - `busy` while a save, a removal or a change of the switch is away.
// - `refusal` and `boxRefusal` are why the key was not sent, under the field and under the box;
//   `failure` is the line of the last call that failed; `notice` says what was last done.
// - `emptied` grows by one each time the form of the key must be emptied.
export type AssistantSettingsState = {
  loading: boolean;
  unread: string | null;
  shown: ShownAssistant | null;
  check: ShownCheck | null;
  entering: boolean;
  replacing: boolean;
  asking: boolean;
  superuser: boolean;
  busy: boolean;
  refusal: string | null;
  boxRefusal: string | null;
  failure: string | null;
  notice: string | null;
  emptied: number;
};

// What the part uses: the five calls of a calendar's assistant with their results, and the
// calendar settings' results, for the time zone; it never asks for those itself, the settings
// screen does.
export type AssistantSettingsCalls = Pick<
  AssistantSettingsService,
  'getAssistant' | 'assistantResult$' | 'saveKey' | 'saveKeyResult$' | 'removeKey' | 'removeKeyResult$' | 'checkKey' | 'checkKeyResult$' | 'setGlobalKey' | 'globalKeyResult$'
>;
export type AssistantZone = Pick<CalendarSettingsService, 'settingsResult$'>;

const nothing = (superuser: boolean): AssistantSettingsState => ({
  loading: false,
  unread: null,
  shown: null,
  check: null,
  entering: false,
  replacing: false,
  asking: false,
  superuser,
  busy: false,
  refusal: null,
  boxRefusal: null,
  failure: null,
  notice: null,
  emptied: 0,
});

export class AssistantSettingsScreen {
  private started = false;
  // The calendar's assistant as the server last said it, and the calendar's time zone: the day a
  // key was saved is said in it. Until the settings are read the day is said in UTC.
  private assistant: CalendarAssistant | null = null;
  private timeZone = 'UTC';
  private readonly state: BehaviorSubject<AssistantSettingsState>;
  readonly settings$: Observable<AssistantSettingsState>;
  // Notifies each time the key or the switch changed: what the page knows of the person's
  // calendars is then read again.
  private readonly changed = new Subject<void>();
  readonly changed$: Observable<void> = this.changed.asObservable();

  constructor(
    private readonly calls: AssistantSettingsCalls,
    private readonly calendar: AssistantZone,
    private readonly calendarId: string,
    // Whether the person is a super-user, who alone changes the switch.
    private readonly superuser: boolean,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {
    this.state = new BehaviorSubject(nothing(superuser));
    this.settings$ = this.state.asObservable();
  }

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // the calendar's assistant, asks Anthropic about the key when one is set, each time the part is
  // opened (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.3), and from then on takes the changes,
  // until the subscription returned ends, which forgets everything.
  start(): Subscription {
    // A result that comes before this start is not heard. The time zone is the exception: the
    // calendar's is the same whoever read it, and the last one known is taken.
    let live = false;
    const subscription = this.calendar.settingsResult$.subscribe((result) => {
      if (result.status !== 'success') return;
      this.timeZone = result.settings.timeZone;
      if (this.assistant !== null) this.patch({ shown: assistantShown(this.texts, this.assistant, this.timeZone) });
    });
    subscription.add(
      this.calls.assistantResult$.subscribe((result) => {
        if (!live) return;
        if (result.status === 'failure') {
          this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason) });
          return;
        }
        this.patch({ loading: false, unread: null, ...this.read(result.assistant) });
        if (result.assistant.ownKey !== null) this.calls.checkKey(this.calendarId);
      }),
    );
    subscription.add(
      this.calls.checkKeyResult$.subscribe((result) => {
        if (!live) return;
        // A check that could not be asked says what a check that could not be made says.
        this.patch({ check: checkShown(this.texts, result.status === 'success' ? result.state : 'unknown') });
      }),
    );
    subscription.add(
      this.calls.saveKeyResult$.subscribe((result) => {
        if (!live) return;
        if (result.status === 'failure') {
          const words = failureText(this.texts.failures, result.reason);
          // A key Anthropic refuses is said under the field, as a key of the wrong shape is.
          if (result.reason === 'assistant_key_refused') this.patch({ busy: false, refusal: words });
          else this.patch({ busy: false, failure: words });
          return;
        }
        // The route asked Anthropic before saving: the key is one Anthropic accepts.
        this.patch({ busy: false, ...this.read(result.assistant), check: checkShown(this.texts, 'accepted'), notice: this.texts.settings.assistant.keySaved, emptied: this.state.getValue().emptied + 1 });
        this.changed.next();
      }),
    );
    subscription.add(
      this.calls.removeKeyResult$.subscribe((result) => {
        if (!live) return;
        if (result.status === 'failure') {
          this.patch({ busy: false, asking: false, failure: failureText(this.texts.failures, result.reason) });
          return;
        }
        this.patch({ busy: false, ...this.read(result.assistant), notice: this.texts.settings.assistant.keyRemoved });
        this.changed.next();
      }),
    );
    subscription.add(
      this.calls.globalKeyResult$.subscribe((result) => {
        if (!live) return;
        if (result.status === 'failure') {
          this.patch({ busy: false, failure: failureText(this.texts.failures, result.reason) });
          return;
        }
        // The key's part stays as it is: a form being filled is not closed by the switch.
        this.assistant = result.assistant;
        this.patch({ busy: false, shown: assistantShown(this.texts, result.assistant, this.timeZone), notice: this.texts.settings.assistant.globalSaved });
        this.changed.next();
      }),
    );
    subscription.add(() => {
      this.started = false;
      this.assistant = null;
      this.state.next(nothing(this.superuser));
    });
    live = true;
    this.started = true;
    this.patch({ loading: true });
    this.calls.getAssistant(this.calendarId);
    return subscription;
  }

  // "Try again", after a read that failed.
  retry(): void {
    if (!this.started) return;
    this.patch({ loading: true, unread: null });
    this.calls.getAssistant(this.calendarId);
  }

  // "Save the key", with the key as the field holds it and whether the box is ticked. A text that
  // is not shaped like a key, or a box not ticked, is said in its place and nothing is sent.
  save(text: string, responsible: boolean): void {
    if (!this.ready()) return;
    const checked = assistantKeyFor(this.texts, text);
    const refusal = 'refusal' in checked ? checked.refusal : null;
    const boxRefusal = responsible ? null : this.texts.settings.assistant.boxRefusal;
    if ('refusal' in checked || !responsible) {
      this.patch({ refusal, boxRefusal, notice: null });
      return;
    }
    this.patch({ refusal: null, boxRefusal: null, failure: null, notice: null, busy: true });
    this.calls.saveKey(this.calendarId, checked.key, true);
  }

  // Something was typed or ticked: what was said of the form no longer describes it.
  edited(): void {
    if (!this.started) return;
    this.patch({ refusal: null, boxRefusal: null, notice: null });
  }

  // "Replace": the form of the key, over the key that is set, which stays until another is saved.
  replace(): void {
    if (!this.ready()) return;
    this.patch({ entering: true, replacing: true, asking: false, failure: null, notice: null });
  }

  // "Cancel", of the form opened by "Replace": the form goes, emptied.
  cancel(): void {
    if (!this.ready() || !this.state.getValue().replacing) return;
    this.patch({ entering: false, replacing: false, refusal: null, boxRefusal: null, failure: null, emptied: this.state.getValue().emptied + 1 });
  }

  // "Remove" asks once before anything is removed; `keep` is the answer that removes nothing.
  askRemove(): void {
    if (!this.ready()) return;
    this.patch({ asking: true, failure: null, notice: null });
  }

  keep(): void {
    if (!this.started) return;
    this.patch({ asking: false });
  }

  // The answer that removes the key.
  remove(): void {
    if (!this.ready() || !this.state.getValue().asking) return;
    this.patch({ busy: true, failure: null });
    this.calls.removeKey(this.calendarId);
  }

  // "Save", of the switch: whether the calendar may use the platform's key. Only a super-user's.
  setGlobal(allowed: boolean): void {
    if (!this.ready() || !this.superuser) return;
    this.patch({ busy: true, failure: null, notice: null });
    this.calls.setGlobalKey(this.calendarId, allowed);
  }

  // Whether a change may be asked: the part is read, and no other change is away.
  private ready(): boolean {
    return this.started && this.assistant !== null && !this.state.getValue().busy;
  }

  // The calendar's assistant as just read or changed: its words, and the form of the key on show
  // exactly when the calendar has no key. What Anthropic said of an earlier key is forgotten.
  private read(assistant: CalendarAssistant): Pick<AssistantSettingsState, 'shown' | 'check' | 'entering' | 'replacing' | 'asking'> {
    this.assistant = assistant;
    return { shown: assistantShown(this.texts, assistant, this.timeZone), check: null, entering: assistant.ownKey === null, replacing: false, asking: false };
  }

  private patch(change: Partial<AssistantSettingsState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
