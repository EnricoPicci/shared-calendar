import type { Subscription } from 'rxjs';
import type { CalendarRow, InvitationRow } from '../logic/calendars.model';
import type { CalendarsScreen } from '../logic/calendars.screen';

// What the "Calendars" view uses: of the CalendarsScreen its stream, the new try after a read that
// failed, the answer to an invitation and the three actions of the dialog that asks before a
// leaving; `addressOf`, the address of a calendar's screens, which the shell knows; and `privacy`,
// which opens the dialog of a calendar's own privacy notice, for an invitation's calendar.
export type CalendarsDeps = {
  screen: Pick<CalendarsScreen, 'calendars$' | 'retry' | 'answer' | 'askLeave' | 'confirmLeave' | 'closeLeave'>;
  addressOf: (calendarId: string) => string;
  privacy: (calendarId: string, name: string) => void;
};

// The "Calendars" view (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the element
// #calendars of index.html. It draws the invitations that wait, each with the button of its
// calendar's privacy notice, "Accept" and "Decline", and the person's calendars, each with the
// role in it, the link that leads into it and, for a User, "Leave this calendar", which opens
// the dialog the logic layer describes
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13).
export function mountCalendars(root: HTMLElement, { screen, addressOf, privacy }: CalendarsDeps): Subscription {
  // 1. Find the elements, once.
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const loading = find('.loading');
  const unread = find('.unread');
  const unreadWhy = find('.unread .error');
  const invitations = find('.invitations');
  const invitationList = find('.invitations .list');
  const failure = find('.invitations .failure');
  const yours = find('.yours');
  const none = find('.yours .empty');
  const calendarList = find('.yours .list');
  const calendarTemplate = find<HTMLTemplateElement>('#tpl-calendar-row');
  const invitationTemplate = find<HTMLTemplateElement>('#tpl-invitation-row');
  const leave = find<HTMLDialogElement>('dialog.leave');
  const question = find('dialog.leave .question');
  const leaveError = find('dialog.leave .error');
  const leaveSubmit = find<HTMLButtonElement>('dialog.leave .submit');

  // 2. The user's actions become calls. The dialog's two buttons and the Escape key only tell the
  // logic layer, which says whether the dialog is open; the Escape key closes it in the browser
  // too, and the next state agrees.
  find('.retry').onclick = () => screen.retry();
  find('dialog.leave .keep').onclick = () => screen.closeLeave();
  leaveSubmit.onclick = () => screen.confirmLeave();
  leave.oncancel = () => screen.closeLeave();

  // 3. Drawing the lists: one copy of a template per row, filled with textContent. A button's or a
  // link's name for a screen reader says which calendar it is about.
  const calendarFor = (row: CalendarRow) => {
    const item = calendarTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    item.querySelector('.name')!.textContent = row.name;
    item.querySelector('.role')!.textContent = row.roleText;
    const open = item.querySelector<HTMLAnchorElement>('.open')!;
    open.href = addressOf(row.calendarId);
    open.setAttribute('aria-label', row.openLabel);
    const button = item.querySelector<HTMLElement>('.ask-leave')!;
    button.hidden = row.leaveLabel === null;
    if (row.leaveLabel !== null) {
      button.setAttribute('aria-label', row.leaveLabel);
      button.onclick = () => screen.askLeave(row);
    }
    return item;
  };
  const invitationFor = (row: InvitationRow) => {
    const item = invitationTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    item.querySelector('.name')!.textContent = row.name;
    item.querySelector('.role')!.textContent = row.roleText;
    // The calendar's own privacy notice, to read before answering.
    const notice = item.querySelector<HTMLElement>('.own-notice')!;
    notice.setAttribute('aria-label', row.privacyLabel);
    notice.onclick = () => privacy(row.calendarId, row.name);
    const accept = item.querySelector<HTMLElement>('.accept')!;
    accept.setAttribute('aria-label', row.acceptLabel);
    accept.onclick = () => screen.answer(row.calendarId, 'accept');
    const decline = item.querySelector<HTMLElement>('.decline')!;
    decline.setAttribute('aria-label', row.declineLabel);
    decline.onclick = () => screen.answer(row.calendarId, 'decline');
    return item;
  };
  // What is in the page: a list is rebuilt only when the stream brings another one, so the
  // keyboard stays on a row's button.
  let drawnCalendars: readonly CalendarRow[] | null = null;
  let drawnInvitations: readonly InvitationRow[] | null = null;

  // 4. The stream's notifications fill the elements.
  const subscription = screen.calendars$.subscribe((state) => {
    loading.hidden = !state.loading;
    unread.hidden = state.unread === null;
    unreadWhy.textContent = state.unread ?? '';
    if (state.invitations !== drawnInvitations) {
      drawnInvitations = state.invitations;
      invitationList.replaceChildren(...(drawnInvitations ?? []).map(invitationFor));
    }
    if (state.calendars !== drawnCalendars) {
      drawnCalendars = state.calendars;
      calendarList.replaceChildren(...(drawnCalendars ?? []).map(calendarFor));
    }
    // A part with nothing to show is hidden: the invitations while none waits and none failed, the
    // calendars while the person has none and is not told so.
    const waiting = (state.invitations ?? []).length > 0;
    invitations.hidden = !waiting && state.failure === null;
    failure.textContent = state.failure ?? '';
    for (const button of invitationList.querySelectorAll<HTMLButtonElement>('button:not(.own-notice)')) button.disabled = state.answering;
    none.hidden = state.none === null;
    none.textContent = state.none ?? '';
    yours.hidden = (state.calendars ?? []).length === 0 && state.none === null;
    // The dialog that asks before a leaving: its texts, its button off while the call is under way.
    question.textContent = state.leave?.question ?? '';
    leaveError.textContent = state.leave?.failure ?? '';
    leaveSubmit.disabled = state.leave?.leaving ?? false;
    if (state.leave !== null && !leave.open) leave.showModal();
    if (state.leave === null && leave.open) leave.close();
  });

  // 5. Leaving the view: the element stays in the page, only hidden, so the calendars' names are
  // removed before the next screen, or the next person (docs/FRONTEND_ARCHITECTURE.md section 3,
  // rule 9).
  subscription.add(() => {
    leave.close();
    invitationList.replaceChildren();
    calendarList.replaceChildren();
    for (const hidden of [loading, unread, invitations, yours, none]) hidden.hidden = true;
    leaveSubmit.disabled = false;
    for (const text of [unreadWhy, failure, none, question, leaveError]) text.textContent = '';
  });
  return subscription;
}
