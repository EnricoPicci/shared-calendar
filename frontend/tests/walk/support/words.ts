import type { Language } from '@shared-calendar/shared';
import { padded } from '../../../src/texts/padded';
import { PAGE_TEXTS, type PageTexts } from '../../../src/texts/texts';
import { MODE } from './mode';

// The words of the page in the language of the run, read from the page's own texts
// (frontend/src/texts/): a check names a sentence by its key, so the same file walks in English,
// in Italian and in the padded test language and looks for the right sentence in each.
export const words: PageTexts = MODE.padded ? padded(PAGE_TEXTS.en) : PAGE_TEXTS[MODE.language];

// The other language of the two, for a check that changes the language and comes back, with
// its words and the name its own speakers give it.
export const OTHER_LANGUAGE: Language = MODE.language === 'en' ? 'it' : 'en';
export const otherWords: PageTexts = PAGE_TEXTS[OTHER_LANGUAGE];
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', it: 'Italiano' };
