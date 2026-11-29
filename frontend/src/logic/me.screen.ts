import type { Language } from '@shared-calendar/shared';
import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { LanguageService } from '../services/language.service';
import type { MeService } from '../services/me.service';
import type { SaveDetailsFailureReason } from '../services/me.types';
import type { PageTexts } from '../texts/texts';
import { meDetails, meFields, type MeDetails } from './me.model';
import { NO_EDIT, NO_REFUSALS, profileFor, recheck, type EditState, type ProfileFields } from './profile.model';
import { failureText } from './texts';

// "My details" (docs/FRONTEND_ARCHITECTURE.md section 5.1), a screen of every person: their own
// e-mail address and three details, read when the screen is shown and every time the page becomes
// visible, and the Edit dialog, whose save goes through PUT /me
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2). The address is shown and never changed. The
// person also chooses their own language, saved at once in their account
// (docs/MULTILANGUAGE_PLAN.md finding F11): once it is saved the shell enters the frame again in
// it, so this screen ends. Shaped like a service: one public stream, `void` methods, nothing
// started by the constructor.

// What the view shows.
// - `details` are the texts of the last read, null until there is one and after a read that
//   failed; `unread` is why it failed, in plain words, in its place.
// - `fields` is what the Edit dialog is filled with when it opens: null while there is nothing to
//   edit, when "Edit" is not offered.
// - `edit`: the Edit dialog.
// - `language`: the language the list shows, whether a save is under way, and why the last one
//   failed.
export type LanguageChoice = { value: Language; saving: boolean; failure: string | null };
export type MeState = {
  loading: boolean;
  unread: string | null;
  details: MeDetails | null;
  fields: ProfileFields | null;
  edit: EditState;
  language: LanguageChoice;
};

// What the screen reads of a save's result: that it succeeded, or why it failed.
export type SaveOutcome = { status: 'success' } | { status: 'failure'; reason: SaveDetailsFailureReason };

// What the screen uses of the MeService: the read of GET /me, the save and its result.
export type MeCalls = Pick<MeService, 'getMe' | 'meResult$' | 'saveDetails'> & { saveDetailsResult$: Observable<SaveOutcome> };
// And of the LanguageService, the write and its result.
export type MeLanguageCalls = Pick<LanguageService, 'write' | 'writeResult$'>;

export class MeScreen {
  private started = false;
  // Whether the save under way was asked for since this start.
  private editAsked = false;
  // Whether the write under way was asked for from this screen.
  private languageAsked = false;
  private readonly state: BehaviorSubject<MeState>;
  readonly me$: Observable<MeState>;

  constructor(
    private readonly me: MeCalls,
    private readonly visible$: Observable<unknown>,
    private readonly language: MeLanguageCalls,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {
    this.state = new BehaviorSubject<MeState>(this.nothing());
    this.me$ = this.state.asObservable();
  }

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): reads
  // the details, then reads them again after a save asked for here, a failed one included, and
  // every time the page becomes visible, until the subscription returned ends, which forgets
  // everything.
  start(): Subscription {
    // The result stream hands its last result to a new subscriber at once: that one came before
    // this start and is not heard.
    let live = false;
    const subscription = this.me.meResult$.subscribe((result) => {
      if (!live) return;
      if (result.status === 'failure') {
        this.patch({ loading: false, unread: failureText(this.texts.failures, result.reason), details: null, fields: null });
        return;
      }
      this.patch({ loading: false, unread: null, details: meDetails(this.texts, result.me), fields: meFields(result.me) });
    });
    subscription.add(
      this.me.saveDetailsResult$.subscribe((result) => {
        if (!live || !this.editAsked) return;
        this.editAsked = false;
        const edit = this.state.getValue().edit;
        if (result.status === 'success') this.patch({ edit: { ...edit, saving: false, saved: {} } });
        else this.patch({ edit: { ...edit, saving: false, failure: failureText(this.texts.failures, result.reason) } });
        this.read();
      }),
    );
    // A save of the language that failed: the list goes back to the language in use, with why. A
    // success leaves the list as it is, saving: the shell enters the frame again in the language.
    subscription.add(
      this.language.writeResult$.subscribe((result) => {
        if (!live || !this.languageAsked) return;
        this.languageAsked = false;
        if (result.status === 'failure') {
          this.patch({ language: { value: this.texts.locale, saving: false, failure: this.texts.profile.languageNotSaved(failureText(this.texts.failures, result.reason)) } });
        }
      }),
    );
    subscription.add(
      this.visible$.subscribe(() => {
        if (live) this.read();
      }),
    );
    subscription.add(() => {
      this.started = false;
      this.editAsked = false;
      this.languageAsked = false;
      this.state.next(this.nothing());
    });
    live = true;
    this.started = true;
    this.read();
    return subscription;
  }

  // Reads the details again after a read that failed: the way to try again.
  retry(): void {
    if (this.started) this.read();
  }

  // The Edit dialog opened: it starts clean.
  editOpened(): void {
    if (this.started) this.patch({ edit: { ...NO_EDIT, saving: this.state.getValue().edit.saving } });
  }

  // At every change of the dialog's fields: a refused detail is checked again.
  editTyped(fields: ProfileFields): void {
    if (!this.started) return;
    const edit = this.state.getValue().edit;
    this.patch({ edit: { ...edit, refusals: recheck(this.texts.profile, fields, edit.refusals) } });
  }

  // "Save": the person's own three details, checked, then sent. A save under way is not asked for
  // twice.
  save(fields: ProfileFields): void {
    if (!this.started) return;
    const edit = this.state.getValue().edit;
    if (edit.saving) return;
    const checked = profileFor(this.texts.profile, fields);
    if ('refusals' in checked) {
      this.patch({ edit: { ...edit, refusals: checked.refusals, failure: null } });
      return;
    }
    this.editAsked = true;
    this.patch({ edit: { ...edit, saving: true, refusals: NO_REFUSALS, failure: null } });
    this.me.saveDetails(checked.profile);
  }

  // Another language chosen in the list: saved at once. The language in use, or a save under way,
  // asks for nothing.
  chooseLanguage(language: Language): void {
    if (!this.started) return;
    const now = this.state.getValue().language;
    if (now.saving || language === this.texts.locale) return;
    this.languageAsked = true;
    this.patch({ language: { value: language, saving: true, failure: null } });
    this.language.write(language);
  }

  private nothing(): MeState {
    return {
      loading: false,
      unread: null,
      details: null,
      fields: null,
      edit: NO_EDIT,
      language: { value: this.texts.locale, saving: false, failure: null },
    };
  }

  private read(): void {
    this.patch({ loading: true });
    this.me.getMe();
  }

  private patch(change: Partial<MeState>): void {
    this.state.next({ ...this.state.getValue(), ...change });
  }
}
