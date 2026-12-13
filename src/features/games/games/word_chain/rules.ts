/**
 * Word chain rules, mirrored from `_word_norm`, `_word_next_letter` and `_word_handle` in the migration. The server is the
 * judge (dictionary, used words, turn, time); the client uses these only to normalise input and to warn early.
 */
export type WordLang = 'tr' | 'en';

export const WORD_SECONDS = { min: 10, max: 60, default: 25 } as const;
export const WORD_LIVES = [1, 2, 3] as const;
export const WORD_MAX_WORDS = { min: 10, max: 60, default: 30 } as const;
export const WORD_SURVIVOR_BONUS = 15;

const TR_UPPER = 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZÂÎÛâîû';
const TR_LOWER = 'abcçdefgğhıijklmnoöpqrsştuüvwxyzaiuaiu';
const TR_LETTERS = /^[abcçdefgğhıijklmnoöprsştuüvyz]+$/;
const EN_LETTERS = /^[a-z]+$/;

/**
 * Lower case by the room's language, independent of the device locale: in Turkish "I" -> "ı" and "İ" -> "i"
 * (`toLowerCase()` would turn "I" into "i" and "İ" into "i̇").
 */
export function normalizeWord(lang: WordLang, input: string): string {
  const w = input.trim();
  if (lang === 'tr') {
    let out = '';
    for (const ch of w) {
      const i = TR_UPPER.indexOf(ch);
      out += i >= 0 ? TR_LOWER[i] : ch;
    }
    return out;
  }
  return w.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** The letter the next word must start with. In Turkish no word starts with "ğ", so a word ending in "ğ" passes the letter before it. */
export function nextLetter(lang: WordLang, word: string): string {
  const chars = [...word];
  const last = chars[chars.length - 1] ?? '';
  if (lang === 'tr' && last === 'ğ' && chars.length > 1) return chars[chars.length - 2]!;
  return last;
}

export function isWellFormed(lang: WordLang, word: string): boolean {
  const n = [...word].length;
  if (n < 2 || n > 24) return false;
  return (lang === 'tr' ? TR_LETTERS : EN_LETTERS).test(word);
}

/** Early client-side check (the server checks again, and also the dictionary and used words). */
export function precheckWord(lang: WordLang, input: string, required: string, anyLetter: boolean, used: readonly string[]):
  | { ok: true; word: string }
  | { ok: false; code: 'invalid_word' | 'wrong_letter' | 'word_used' } {
  const word = normalizeWord(lang, input);
  if (!isWellFormed(lang, word)) return { ok: false, code: 'invalid_word' };
  if (!anyLetter && !word.startsWith(required)) return { ok: false, code: 'wrong_letter' };
  if (used.includes(word)) return { ok: false, code: 'word_used' };
  return { ok: true, word };
}

/** Points for a word: one per letter (Turkish letters count as one). */
export const wordPoints = (word: string): number => [...word].length;
