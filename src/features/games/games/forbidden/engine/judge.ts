/** Is a clue allowed, is a guess right? Case, accents and endings do not matter: "kitabı" is "kitap", "çicek" is "çiçek". Pure. */
export type Lang = 'tr' | 'en';

export const plain = (raw: string): string => raw
  .toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** The words of a line. */
export const words = (raw: string): string[] => plain(raw).replace(/['’`]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
const joined = (raw: string): string => words(raw).join('');

const SOFT: Readonly<Record<string, string>> = { p: 'b', c: 'c', t: 'd', k: 'g' };
/** Turkish endings after a short word; long words need no list, their beginning is enough. */
const ENDS_TR = /^(n?[iu]n?|s[iu]n?|[ae]|[yn][aeiu]|n[iu]n|l[ae]r.*|n?[dt][ae]n?(ki.*)?|y?l[ae]|l[iu]k?.*|s[iu]z.*|c[iu].*|y?[iu]n.*|[iu]?m([iu]z)?.*|[iu]n[iu]z.*|m[ae]k.*|[iu]yor.*|[iu]r.*|ar.*|er.*|d[iu].*|m[iu]s.*|[ae]c[ae]k.*|[iu]nc[ae]|[iu]p)$/;
const ENDS_EN = /^(s|es|ed|d|er|r|ers|ing|ings|y|ly|en|n)$/;

/** End like a verb and are none. */
const NOUNS: ReadonlySet<string> = new Set(['yemek', 'ekmek', 'parmak', 'cakmak', 'tokmak', 'irmak', 'kaymak', 'yamak']);
/** "altında" is "under" far more often than "in the gold". */
const COMMON: ReadonlySet<string> = new Set(['altinda', 'altindan', 'altina']);

/** Is `token` a form of `banned`? Both plain. */
function formOf(token: string, banned: string, lang: Lang): boolean {
  if (token === banned) return true;
  if (banned.length < 2 || (lang === 'tr' && COMMON.has(token))) return false;
  if (lang === 'en') {
    if (token.startsWith(banned) && (banned.length >= 6 || ENDS_EN.test(token.slice(banned.length)))) return true;
    // take, taking; run, running
    if (banned.endsWith('e') && token === `${banned.slice(0, -1)}ing`) return true;
    return banned.length >= 3 && token.startsWith(banned + banned.at(-1)) && ENDS_EN.test(token.slice(banned.length + 1));
  }
  // The dictionary form of a verb: yüzmek, yüzer, yüzüyor.
  const stem = /..m[ae]k$/.test(banned) && !NOUNS.has(banned) ? banned.slice(0, -3) : banned;
  const forms = [stem, ...(stem.length > 2 && SOFT[stem.at(-1)!] ? [stem.slice(0, -1) + SOFT[stem.at(-1)!]] : [])];
  return forms.some((f) => token === f || (token.startsWith(f) && ((f === banned && f.length >= 5) || ENDS_TR.test(token.slice(f.length)))));
}

/** Written with the letters of the two languages: a Cyrillic "к" looks like a k to the team and like nothing to the referee. */
export const latin = (raw: string): boolean => !/[^\p{Script=Latin}\P{L}]/u.test(raw.normalize('NFKC'));
/** "k1t@p" reads like kitap. */
const DIGITS: Readonly<Record<string, string>> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };
const undisguised = (raw: string): string => raw.replace(/[0134578@$]/g, (c, i: number) => (/\p{L}/u.test(raw[i - 1] ?? '') || /\p{L}/u.test(raw[i + 1] ?? '') ? DIGITS[c]! : c));

/** The forbidden word a clue uses, or null when it is fair. The word itself, its parts and its letters one by one count too. */
export function foul(raw: string, word: string, banned: readonly string[], lang: Lang): string | null {
  const clue = raw.normalize('NFKC');
  return fouled(clue, word, banned, lang) ?? fouled(undisguised(clue), word, banned, lang);
}
function fouled(clue: string, word: string, banned: readonly string[], lang: Lang): string | null {
  const tokens = words(clue);
  const all = tokens.join('');
  const target = joined(word);
  for (const part of words(word)) if (part.length > 2 && tokens.some((t) => formOf(t, part, lang))) return word;
  if (target.length >= 4 && all.includes(target)) return word;
  // Backwards is the word as well.
  if (target.length >= 4 && tokens.includes([...target].reverse().join(''))) return word;
  // Half of the word is the word: "kalem" for "kalemlik".
  if (tokens.some((t) => t.length >= 4 && t.length * 2 > target.length && target.startsWith(t))) return word;
  for (const b of banned) {
    const parts = words(b);
    // Of two words ("doğum günü") both must be there.
    if (parts.every((p) => tokens.some((t) => formOf(t, p, lang)))) return b;
  }
  return null;
}

/** One letter wrong, missing, too many or swapped. */
export function nearly(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  const [x, y] = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

/** Right when the word is in the guess; in a long word one slip of the finger is forgiven. */
export function hits(guess: string, word: string, lang: Lang): boolean {
  const target = joined(word);
  const all = joined(guess);
  if (all === target || (target.length >= 6 && nearly(all, target))) return true;
  const parts = words(word);
  const mine = words(guess);
  return parts.every((p) => mine.some((t) => (p.length > 2 ? formOf(t, p, lang) && t.length - p.length <= 3 : t === p)));
}
