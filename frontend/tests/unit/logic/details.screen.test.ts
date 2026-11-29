import { ReplaySubject } from 'rxjs';
import { DetailsScreen, type DetailsCalls } from '../../../src/logic/details.screen';
import type { SaveOutcome } from '../../../src/logic/me.screen';
import { NO_EDIT, NO_REFUSALS, profileRules, type EditState } from '../../../src/logic/profile.model';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// A fake MeService: the save's result stream, which replays its last value as the real one does,
// and a spy. No network, no DOM.

const GOOD = { givenName: 'Anna', familyName: 'Rossi', address: 'Via Po 2\n10100 Torino' };

function screenOf() {
  const saveDetailsResult$ = new ReplaySubject<SaveOutcome>(1);
  const saveDetails = vi.fn<DetailsCalls['saveDetails']>();
  const screen = new DetailsScreen({ saveDetails, saveDetailsResult$: saveDetailsResult$.asObservable() }, PAGE_TEXTS_EN);
  const states: EditState[] = [];
  screen.details$.subscribe((s) => states.push(s));
  return { screen, saveDetailsResult$, saveDetails, states, last: () => states.at(-1)! };
}

describe('DetailsScreen', () => {
  useFarBrowserZone();

  it('before start(): no stream heard, nothing done', () => {
    const { screen, saveDetails, saveDetailsResult$, states } = screenOf();
    screen.typed(GOOD);
    screen.save(GOOD);
    expect(saveDetails).not.toHaveBeenCalled();
    expect(saveDetailsResult$.observed).toBe(false);
    expect(states).toEqual([NO_EDIT]);
  });

  it('a save: the three details as the shared rules make them, once while it is under way', () => {
    const { screen, saveDetails, last } = screenOf();
    screen.start();
    screen.save({ ...GOOD, givenName: ' Anna ' });
    expect(saveDetails.mock.calls).toEqual([[GOOD]]);
    expect(last()).toEqual({ ...NO_EDIT, saving: true });
    screen.save(GOOD);
    expect(saveDetails).toHaveBeenCalledTimes(1);
  });

  it('a detail refused: no call, its refusal under its field; typing it right takes it away, one not refused yet is left alone', () => {
    const { screen, saveDetails, last } = screenOf();
    screen.start();
    screen.save({ ...GOOD, familyName: '' });
    expect(saveDetails).not.toHaveBeenCalled();
    expect(last().refusals).toEqual({ ...NO_REFUSALS, familyName: profileRules(PAGE_TEXTS_EN.profile).familyName });
    screen.typed({ ...GOOD, address: '' });
    expect(last().refusals).toEqual(NO_REFUSALS);
  });

  it('a save that succeeds: another "saved" object; one that fails: its sentence, and the save can be asked again', () => {
    const { screen, saveDetails, saveDetailsResult$, last } = screenOf();
    screen.start();
    screen.save(GOOD);
    saveDetailsResult$.next({ status: 'failure', reason: 'network' });
    expect(last()).toEqual({ ...NO_EDIT, failure: 'The server cannot be reached. Check the connection and try again.' });
    screen.save(GOOD);
    expect(saveDetails).toHaveBeenCalledTimes(2);
    expect(last()).toEqual({ ...NO_EDIT, saving: true });
    saveDetailsResult$.next({ status: 'success' });
    expect(last()).toEqual({ ...NO_EDIT, saved: expect.any(Object) });
  });

  it('a result from before start(), or not asked for here, is not heard', () => {
    const { screen, saveDetailsResult$, states } = screenOf();
    saveDetailsResult$.next({ status: 'failure', reason: 'network' });
    screen.start();
    saveDetailsResult$.next({ status: 'failure', reason: 'internal_error' });
    expect(states).toEqual([NO_EDIT]);
  });

  it('after the subscription of start() ends: everything forgotten, the stream not heard, nothing saved', () => {
    const { screen, saveDetails, saveDetailsResult$, last } = screenOf();
    const started = screen.start();
    screen.save(GOOD);
    started.unsubscribe();
    expect(last()).toEqual(NO_EDIT);
    expect(saveDetailsResult$.observed).toBe(false);
    screen.save(GOOD);
    expect(saveDetails).toHaveBeenCalledTimes(1);
  });
});
