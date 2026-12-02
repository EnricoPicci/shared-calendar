// The button beside a password field that shows the password and hides it again
// (docs/FRONTEND_ARCHITECTURE.md section 4). In index.html each password field stands with its
// button in a `.secret`: the field's label, then `button.reveal`, which holds two parts, `.shows`
// (the open eye and the words "Show password") and `.hides` (the crossed eye and "Hide password"),
// one hidden at a time, so that the button is named by what a press does. The words are the
// page's fixed texts, filled again by the shell when the language changes. Used by the four views
// with a password: the sign-in, "Choose your password", the forgotten password and "Password".

export type Reveal = {
  // Every password of the element hidden again: when its form is sent or emptied, and when the
  // person leaves the screen.
  hide: () => void;
  // The buttons let go, every password hidden: the end of the view.
  end: () => void;
};

// Wires every `button.reveal` inside `root`.
export function revealPasswords(root: HTMLElement): Reveal {
  const pairs = [...root.querySelectorAll<HTMLButtonElement>('button.reveal')].map((button) => ({
    button,
    field: button.closest('.secret')!.querySelector<HTMLInputElement>('input')!,
    shows: button.querySelector<HTMLElement>('.shows')!,
    hides: button.querySelector<HTMLElement>('.hides')!,
  }));
  type Pair = (typeof pairs)[number];
  const set = ({ field, shows, hides }: Pair, shown: boolean) => {
    field.type = shown ? 'text' : 'password';
    shows.hidden = shown;
    hides.hidden = !shown;
  };
  for (const pair of pairs) {
    pair.button.onclick = () => set(pair, pair.field.type === 'password');
    // A press keeps the keyboard where it is: on a phone the field keeps it, and the keyboard
    // stays up while the person checks what they typed.
    pair.button.onmousedown = (event) => event.preventDefault();
  }
  const hide = () => {
    for (const pair of pairs) set(pair, false);
  };
  const end = () => {
    hide();
    for (const { button } of pairs) {
      button.onclick = null;
      button.onmousedown = null;
    }
  };
  return { hide, end };
}
