import { BehaviorSubject } from 'rxjs';
import { NO_EDIT, NO_REFUSALS, profileRules, type EditState } from '../../../src/logic/profile.model';
import { mountDetails, type DetailsDeps } from '../../../src/views/details.view';
import { find, submit, useRealPage } from './page';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// The DOM test of the "Your details" view (docs/FRONTEND_ARCHITECTURE.md section 8): the real
// index.html and a fake DetailsScreen whose stream the test controls. The words of a refusal are
// checked in the logic layer's tests.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
const TYPED = { givenName: 'Anna', familyName: 'Rossi', address: 'Via Po 2\n10100 Torino' };

function mounted(first: EditState = NO_EDIT) {
  const details$ = new BehaviorSubject<EditState>(first);
  const screen = { details$: details$.asObservable(), typed: vi.fn<DetailsDeps['typed']>(), save: vi.fn<DetailsDeps['save']>() };
  const root = find('#details');
  const subscription = mountDetails(root, screen);
  return { details$, screen, root, subscription };
}

const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#details ${selector}`);
const form = () => one<HTMLFormElement>('form.profile');
const field = (name: string) => one<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
const fill = () => {
  for (const [name, value] of Object.entries(TYPED)) field(name).value = value;
};
const refusalOf = (name: string) => field(name).closest('.field')!.querySelector('.refusal')!;
const html = () => document.documentElement.outerHTML;

describe('mountDetails', () => {
  useRealPage();

  it('nothing yet: three empty fields, none in fault, no failure, "Save" usable; the page says what the details are for', () => {
    mounted();
    expect(Object.keys(TYPED).map((name) => [field(name).value, field(name).hasAttribute('aria-invalid'), refusalOf(name).textContent])).toEqual(Array.from({ length: 3 }, () => ['', false, '']));
    expect([one('.failure').textContent, one<HTMLButtonElement>('.submit').disabled]).toEqual(['', false]);
    expect([one('h2').textContent, one('.about').textContent]).toEqual([PAGE_TEXTS_EN.html.details.heading, PAGE_TEXTS_EN.html.details.about]);
  });

  it('typing calls typed() with the three fields as text; "Save" calls save() with them, once, and the browser does not send the form', () => {
    const { screen } = mounted();
    fill();
    form().dispatchEvent(new Event('input', { bubbles: true }));
    expect(screen.typed.mock.calls).toEqual([[TYPED]]);
    expect(submit(form()).prevented).toBe(true);
    expect(screen.save.mock.calls).toEqual([[TYPED]]);
  });

  it('a detail refused: its sentence under its field, announced, the field marked; gone when the stream says so, the text kept', () => {
    const { details$ } = mounted();
    fill();
    const rule = profileRules(PAGE_TEXTS_EN.profile).address;
    details$.next({ ...NO_EDIT, refusals: { ...NO_REFUSALS, address: rule } });
    expect([refusalOf('address').textContent, refusalOf('address').getAttribute('role'), field('address').getAttribute('aria-invalid')]).toEqual([rule, 'alert', 'true']);
    expect(field('givenName').hasAttribute('aria-invalid')).toBe(false);
    details$.next(NO_EDIT);
    expect([refusalOf('address').textContent, field('address').hasAttribute('aria-invalid'), field('address').value]).toEqual(['', false, TYPED.address]);
  });

  it('a save under way disables "Save"; a failure is said under the form, announced', () => {
    const { details$ } = mounted({ ...NO_EDIT, saving: true });
    expect(one<HTMLButtonElement>('.submit').disabled).toBe(true);
    details$.next({ ...NO_EDIT, failure: FAILURE });
    expect([one<HTMLButtonElement>('.submit').disabled, one('.failure').textContent, one('.failure').getAttribute('role')]).toEqual([false, FAILURE, 'alert']);
  });

  it('sentences with <script> are shown as text', () => {
    mounted({ ...NO_EDIT, failure: SCRIPT, refusals: { givenName: SCRIPT, familyName: SCRIPT, address: SCRIPT } });
    expect([one('.failure').textContent, refusalOf('givenName').textContent]).toEqual([SCRIPT, SCRIPT]);
    expect(document.querySelectorAll('#details script, #details b')).toHaveLength(0);
  });

  describe('leaving the view', () => {
    it('after unsubscribing nothing is left in the page, which is as index.html has it; the stream is not heard and the form calls nothing', () => {
      const before = html();
      const { details$, screen, subscription } = mounted({ saving: true, failure: FAILURE, refusals: { ...NO_REFUSALS, givenName: 'A rule.' }, saved: null });
      fill();
      subscription.unsubscribe();
      expect(html()).toBe(before);
      expect(Object.keys(TYPED).map((name) => field(name).value)).toEqual(['', '', '']);
      expect(details$.observed).toBe(false);
      form().dispatchEvent(new Event('input', { bubbles: true }));
      submit(form());
      expect([screen.typed.mock.calls.length, screen.save.mock.calls.length]).toEqual([0, 0]);
    });

    it('the view never shows or hides its own element: that is the shell\'s', () => {
      const { root, subscription } = mounted();
      expect(root.hidden).toBe(true);
      subscription.unsubscribe();
      expect(root.hidden).toBe(true);
    });
  });
});
