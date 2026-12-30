import { known } from '../../word_chain/engine/lexicon.ts';

import { ATLAS } from './atlas.ts';
import { inBook } from './book.ts';
import { normal, type Column } from './engine.ts';

/** A word made comparable: lower case by the language's rules, one space, and no accents but the letters Turkish has itself (tools/games/words/places.py does the same). */
export function fold(word: string, lang: 'tr' | 'en'): string {
  const own = lang === 'tr' ? 'çğıöşü' : '';
  return [...normal(word, lang).replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ð/g, 'd').replace(/’/g, "'")].map((c) => (own.includes(c) ? c : c.normalize('NFD').charAt(0))).join('');
}

const sets = new Map<string, ReadonlySet<string>>();
function list(lang: 'tr' | 'en', column: 'name' | 'city' | 'animal' | 'plant'): ReadonlySet<string> {
  const key = `${lang}.${column}`;
  let s = sets.get(key);
  if (!s) { s = new Set(ATLAS[lang][column].split('|')); sets.set(key, s); }
  return s;
}

/** Is this word a name, a city, a thing ..? Server only: the lists are too big for a phone. A thing is any word of the dictionary. */
export function knows(lang: 'tr' | 'en', column: Column, word: string): boolean {
  const w = fold(word, lang);
  if (w === '') return false;
  if (inBook(lang, column, normal(word, lang))) return true;
  if (column === 'thing') return w.split(/[ -]/).every((x) => known(lang, x));
  return (column === 'name' || column === 'city' || column === 'animal' || column === 'plant') && list(lang, column).has(w);
}
