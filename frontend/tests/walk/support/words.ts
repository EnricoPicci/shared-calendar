import { padded } from '../../../src/texts/padded';
import { PAGE_TEXTS, type PageTexts } from '../../../src/texts/texts';
import { MODE } from './mode';

// The words of the page in the language of the run, read from the page's own texts
// (frontend/src/texts/): a check names a sentence by its key, so the same file walks in English,
// in Italian and in the padded test language and looks for the right sentence in each.
export const words: PageTexts = MODE.padded ? padded(PAGE_TEXTS.en) : PAGE_TEXTS[MODE.language];
