import type { WordLang } from './rules.ts';

/**
 * The word chain as it is chalked on the board: one word per row, alternately from the left and from the right edge, and a chalk line from
 * the ring round a word's last letter to the first letter of the next word. Pure geometry (tested); the view only draws it.
 */
export interface ChainRow {
  word: string;
  /** Left edge of the first letter. */
  x: number;
  /** Middle of the row. */
  y: number;
  /** Width of one letter. */
  cell: number;
  letters: string[];
  /** Letter that hands the chain on (the last one, or the one before a closing "ğ"). */
  link: number;
}

export const ROW_HEIGHT = 58;

/** How many written words fit on a board of this height; the open row, where the next word appears, takes one place. */
export const boardFit = (height: number, open: boolean): number => Math.max(1, Math.floor((height - 8) / ROW_HEIGHT) - (open ? 1 : 0));
const MAX_CELL = 27;

/** Upper case for the board, by the room's language and not the phone's: Turkish i -> İ and ı -> I. */
export function upperWord(lang: WordLang, word: string): string {
  if (lang !== 'tr') return word.toUpperCase();
  return [...word].map((ch) => (ch === 'i' ? 'İ' : ch === 'ı' ? 'I' : ch.toUpperCase())).join('');
}

/** `words` oldest first. */
export function chainRows(lang: WordLang, words: readonly string[], width: number, pad: number, top: number, startIndex = 0): ChainRow[] {
  return words.map((word, i) => {
    const letters = [...upperWord(lang, word)];
    const n = Math.max(1, letters.length);
    const cell = Math.min(MAX_CELL, (width - 2 * pad) / n);
    // The side depends on the word's place in the whole game, so rows do not jump across when the board scrolls on.
    const right = (startIndex + i) % 2 === 1;
    const plain = [...word];
    const link = lang === 'tr' && plain[plain.length - 1] === 'ğ' && plain.length > 1 ? plain.length - 2 : plain.length - 1;
    return { word, x: right ? width - pad - cell * n : pad, y: top + ROW_HEIGHT * i + ROW_HEIGHT / 2, cell, letters, link: Math.max(0, link) };
  });
}

export const letterX = (row: ChainRow, i: number): number => row.x + row.cell * (i + 0.5);

/** Chalk line from the linking letter of one row to the first letter of the next. */
export function linkPath(from: ChainRow, to: ChainRow): string {
  const x1 = letterX(from, from.link);
  const x2 = letterX(to, 0);
  const y1 = from.y + 19;
  const y2 = to.y - 17;
  const bend = (y2 - y1) * 0.6 + 6;
  const f = (v: number) => Math.round(v * 10) / 10;
  return `M${f(x1)} ${f(y1)}C${f(x1)} ${f(y1 + bend)} ${f(x2)} ${f(y2 - bend)} ${f(x2)} ${f(y2)}`;
}
