import { frame } from '../page/frame';
import { loginScreen } from '../page/login';
import { shown } from './see';
import { PASSWORDS, addressOf, type Who } from './stack';
import { openWindow, type Window } from './window';

// Signing in and out where it is the way to a check and not the check itself
// (docs/FRONTEND_WALK.md section 2 walks the sign-in): the fields filled, the button pressed, the frame
// awaited.

// Signs a person in on a window that shows the sign-in screen: a seeded one by name, with the
// seed's password unless another is given, or anyone by address and password.
export async function signIn(window: Window, who: Who | { email: string; password: string }, password?: string): Promise<void> {
  const login = loginScreen(window.page);
  const email = typeof who === 'string' ? addressOf(who) : who.email;
  await login.email.fill(email);
  await login.password.fill(typeof who === 'string' ? (password ?? PASSWORDS[who]) : who.password);
  await login.signIn.click();
  await shown(frame(window.page).root);
}

// A new window with a seeded person signed in.
export async function windowOf(who: Who): Promise<Window> {
  const window = await openWindow();
  await signIn(window, who);
  return window;
}

export async function signOut(window: Window): Promise<void> {
  await frame(window.page).signOut.click();
  await shown(loginScreen(window.page).form);
}
