import type { WordLang } from '../rules.ts';

import { PACKED } from './dictionary.ts';

/**
 * The big dictionary (tools/games/words/build.py), opened a drawer at a time: a word is looked up among those with the same two first letters.
 * Server only, like the list itself (docs/GAME-REFEREE.md). Words are in lower case by the language's own rules (`normalizeWord`).
 */
const open = new Map<string, ReadonlySet<string>>();

function drawer(lang: WordLang, key: string): ReadonlySet<string> {
  const at = lang + key;
  const have = open.get(at);
  if (have) return have;
  const out = new Set<string>();
  let last = '';
  for (const m of (PACKED[lang][key] ?? '').matchAll(/([A-Z])([^A-Z]*)/g)) {
    last = last.slice(0, m[1]!.charCodeAt(0) - 65) + m[2]!;
    out.add(last);
  }
  open.set(at, out);
  return out;
}

export const known = (lang: WordLang, word: string): boolean => word.length > 1 && Object.hasOwn(PACKED[lang], word.slice(0, 2)) && drawer(lang, word.slice(0, 2)).has(word.slice(2));
