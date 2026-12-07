import { revealPasswords } from '../../../src/views/reveal.parts';
import { find, useRealPage } from './page';

// The DOM test of the button that shows a password (docs/FRONTEND_ARCHITECTURE.md section 4): the
// real index.html, on the form of "Password", which has three. The password is a made-up text.

const SECRET = 'Shown-Pass-3!';

const field = (name: string) => find<HTMLInputElement>(`#password [name="${name}"]`);
const button = (name: string) => field(name).closest('.secret')!.querySelector<HTMLButtonElement>('button.reveal')!;
// What the button says, the part on show: its words are for a screen reader.
const says = (name: string) => [...button(name).children].filter((part) => !(part as HTMLElement).hidden).map((part) => part.textContent);

describe('revealPasswords', () => {
  useRealPage();

  it('every password field of the page, and the field of a key, typed hidden as a password is, has its button beside it, outside its label, and asks the keyboard not to change or learn it', () => {
    const fields = [...document.querySelectorAll<HTMLInputElement>('input[type="password"]')];
    expect(fields).toHaveLength(9);
    for (const input of fields) {
      const secret = input.closest('.secret')!;
      const reveal = secret.querySelector('button.reveal')!;
      expect([reveal.getAttribute('type'), input.closest('label')!.contains(reveal)], input.name).toEqual(['button', false]);
      expect(['autocapitalize', 'autocorrect', 'spellcheck'].map((name) => input.getAttribute(name)), input.name).toEqual(['none', 'off', 'false']);
    }
  });

  it('a press shows the password and names the button by the next press; another hides it again', () => {
    revealPasswords(find('form.change-password'));
    field('next').value = SECRET;
    expect([field('next').type, says('next')]).toEqual(['password', ['Show password']]);
    button('next').click();
    expect([field('next').type, says('next'), field('next').value]).toEqual(['text', ['Hide password'], SECRET]);
    // The other fields are left as they are.
    expect([field('current').type, field('again').type]).toEqual(['password', 'password']);
    button('next').click();
    expect([field('next').type, says('next')]).toEqual(['password', ['Show password']]);
  });

  it('a press keeps the keyboard where it is: the button does not take it', () => {
    revealPasswords(find('form.change-password'));
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button('current').dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });

  it('hide() hides every password of the element again', () => {
    const reveal = revealPasswords(find('form.change-password'));
    for (const name of ['current', 'next', 'again']) button(name).click();
    reveal.hide();
    expect(['current', 'next', 'again'].map((name) => [field(name).type, says(name)])).toEqual(Array(3).fill(['password', ['Show password']]));
  });

  it('end() hides them and lets the buttons go: a press then does nothing', () => {
    const reveal = revealPasswords(find('form.change-password'));
    button('again').click();
    reveal.end();
    expect(field('again').type).toBe('password');
    button('again').click();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button('again').dispatchEvent(down);
    expect([field('again').type, down.defaultPrevented]).toEqual(['password', false]);
  });

  it('a text with <script> typed and shown stays a value: nothing of it reaches the page', () => {
    revealPasswords(find('form.change-password'));
    field('next').value = '<script>window.hacked = true</script>';
    button('next').click();
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect(document.documentElement.outerHTML).not.toContain('window.hacked');
  });
});
