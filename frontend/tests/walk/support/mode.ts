import type { Language } from '@shared-calendar/shared';

// The mode of a run of the walk: the window's size and the page's language. A file of the walk
// is the same in every mode; the runner (run.mjs) runs it once in each, naming the mode in
// WALK_MODE. `padded` is the test language of `?padded`, made from the English texts.
export type Mode = { name: string; width: number; height: number; language: Language; padded: boolean };

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

export const MODES: Record<string, Mode> = {
  '1280 en': { name: '1280 en', ...DESKTOP, language: 'en', padded: false },
  '1280 it': { name: '1280 it', ...DESKTOP, language: 'it', padded: false },
  '1280 padded': { name: '1280 padded', ...DESKTOP, language: 'en', padded: true },
  '390 en': { name: '390 en', ...PHONE, language: 'en', padded: false },
  '390 it': { name: '390 it', ...PHONE, language: 'it', padded: false },
  '390 padded': { name: '390 padded', ...PHONE, language: 'en', padded: true },
};

// The mode named in WALK_MODE, or English at the desktop's width.
export function modeOf(name: string | undefined): Mode {
  const mode = MODES[name ?? '1280 en'];
  if (!mode) throw new Error(`WALK_MODE is "${name}": not one of ${Object.keys(MODES).join(', ')}.`);
  return mode;
}

export const MODE = modeOf(process.env.WALK_MODE);
