import { BehaviorSubject, type Observable, type Subscription } from 'rxjs';
import type { MeService } from '../services/me.service';
import type { PageTexts } from '../texts/texts';
import type { SaveOutcome } from './me.screen';
import { NO_EDIT, NO_REFUSALS, profileFor, recheck, type EditState, type ProfileFields } from './profile.model';
import { failureText } from './texts';

// "Your details" (docs/FRONTEND_ARCHITECTURE.md section 5.1): the form a person meets before
// anything else while their account lacks one of the three details, at the first sign-in above
// all (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2). The three are checked, then saved through
// PUT /me; once they are saved the shell, which hears the same service, goes on, so this screen
// ends. Shaped like a service: one public stream, `void` methods, nothing started by the
// constructor.

// What the screen uses of the MeService: the save and its result.
export type DetailsCalls = Pick<MeService, 'saveDetails'> & { saveDetailsResult$: Observable<SaveOutcome> };

export class DetailsScreen {
  private started = false;
  // Whether the save under way was asked for since this start.
  private asked = false;
  private readonly state = new BehaviorSubject<EditState>(NO_EDIT);
  readonly details$: Observable<EditState> = this.state.asObservable();

  constructor(
    private readonly me: DetailsCalls,
    // The page texts of the language in use, kept for the screen's life
    // (docs/MULTILANGUAGE_PLAN.md decision D2).
    private readonly texts: PageTexts,
  ) {}

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): from
  // then on it takes the saves, until the subscription returned ends, which forgets everything.
  start(): Subscription {
    // The result stream hands its last result to a new subscriber at once: that one came before
    // this start and is not heard.
    let live = false;
    const subscription = this.me.saveDetailsResult$.subscribe((result) => {
      if (!live || !this.asked) return;
      this.asked = false;
      const now = this.state.getValue();
      if (result.status === 'success') this.state.next({ ...now, saving: false, saved: {} });
      else this.state.next({ ...now, saving: false, failure: failureText(this.texts.failures, result.reason) });
    });
    subscription.add(() => {
      this.started = false;
      this.asked = false;
      this.state.next(NO_EDIT);
    });
    live = true;
    this.started = true;
    return subscription;
  }

  // At every change of the form: a refused detail is checked again, so that its refusal goes once
  // it is right.
  typed(fields: ProfileFields): void {
    if (!this.started) return;
    const now = this.state.getValue();
    this.state.next({ ...now, refusals: recheck(this.texts.profile, fields, now.refusals) });
  }

  // "Save": the three details, checked, then sent. A detail that does not follow its rule is said
  // under its field and nothing is sent; a save under way is not asked for twice.
  save(fields: ProfileFields): void {
    if (!this.started) return;
    const now = this.state.getValue();
    if (now.saving) return;
    const checked = profileFor(this.texts.profile, fields);
    if ('refusals' in checked) {
      this.state.next({ ...now, refusals: checked.refusals, failure: null });
      return;
    }
    this.asked = true;
    this.state.next({ ...now, saving: true, refusals: NO_REFUSALS, failure: null });
    this.me.saveDetails(checked.profile);
  }
}
