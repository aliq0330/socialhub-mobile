import type { Language } from '../i18n/languages.ts';
import type { LookFont } from './gameLook.ts';

/**
 * Which typeface has the letters of which language. Sora (the app's own) and every game typeface have the Latin letters of Turkish, English,
 * Spanish, Portuguese, Indonesian and French; for the other languages this table was read from the font files (`docs/GAME-LOOKS.md`).
 * A typeface without a language's letters is not used in it: the phone's own font writes the text instead, heavy where the game's lettering would be.
 */
type Other = Extract<Language, 'ru' | 'ar' | 'hi' | 'vi' | 'th'>;
const LATIN: ReadonlySet<Language> = new Set(['tr', 'en', 'es', 'pt', 'id', 'fr']);

const FONTS: Record<Other, readonly string[]> = {
  vi: ['Pacifico', 'ReemKufi', 'Baloo2', 'PaytoneOne', 'Grandstander', 'Philosopher', 'YesevaOne', 'Marmelad', 'BarlowCondensed', 'Exo2', 'AlfaSlabOne', 'Oswald', 'Kanit', 'PlayfairDisplay', 'CherryBombOne', 'Lobster', 'GrenzeGotisch', 'PatrickHand', 'Lalezar', 'ChakraPetch', 'Anton', 'Coiny', 'Bangers', 'FjallaOne', 'Bungee'],
  ru: ['Pacifico', 'Philosopher', 'YesevaOne', 'Marmelad', 'Exo2', 'Oswald', 'PlayfairDisplay', 'Lobster', 'RussoOne', 'ElMessiri'],
  ar: ['ReemKufi', 'Lalezar', 'ElMessiri'],
  hi: ['Baloo2', 'Kalam'],
  th: ['Kanit', 'ChakraPetch'],
};

/** `font` is a loaded family such as `Baloo2_800ExtraBold`. */
export function fontHasLanguage(font: LookFont | (string & {}), language: Language): boolean {
  if (LATIN.has(language)) return true;
  return FONTS[language as Other].includes(font.split('_')[0]!);
}

/** Scripts whose letters join or carry marks above and below: letters are never pulled apart or together, and lines need a little more height. */
export function plainSpacing(language: Language): boolean {
  return language === 'ar' || language === 'hi' || language === 'th';
}

/** The least height of a line for a text size, so no mark above or below is cut off. */
export function leastLine(language: Language): number {
  return language === 'th' || language === 'hi' ? 1.42 : language === 'ar' ? 1.36 : language === 'vi' ? 1.24 : 0;
}
