/**
 * The drawing as it travels from phone to phone: strokes on a sheet of 1000 x 1000. Pictures only: nothing here decides points, and everything that
 * arrives is checked before it is drawn (docs/GAME-REFEREE.md, "Live drawing").
 */
export const SIDE = 1000;
export const MAX_STROKES = 500;
export const MAX_NUMBERS = 30_000;
/** Crayon box. The last entry is the eraser: it draws in the colour of the paper. */
export const CRAYONS = ['#1B1B22', '#6E7280', '#FFFFFF', '#E5383B', '#FF7A1A', '#FFC41F', '#8BC34A', '#1E9E52', '#19B5B0', '#2FA4FF', '#2450D8', '#7A3FE0', '#F062B3', '#FFB59B', '#A8683A', '#5B3418'] as const;
export const ERASER = CRAYONS.length;
export const WIDTHS = [7, 15, 30, 60] as const;

export interface Stroke {
  id: number;
  c: number;
  w: number;
  /** x0, y0, x1, y1 .. in 0..1000. */
  p: number[];
  /** Colour inside the shape. */
  f?: number;
}
export interface Ink { turn: number; paper: number | null; strokes: readonly Stroke[] }
export const blank = (turn: number): Ink => ({ turn, paper: null, strokes: [] });

export type Packet = { turn: number } & (
  | { k: 'pts'; id: number; c: number; w: number; at: number; p: number[] }
  | { k: 'fill'; id: number | null; c: number }
  | { k: 'undo' }
  | { k: 'clear' }
  | { k: 'all'; paper: number | null; strokes: Stroke[] }
);

const whole = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
const points = (p: unknown): p is number[] => Array.isArray(p) && p.length % 2 === 0 && p.length <= 4000 && p.every((x) => whole(x, 0, SIDE));
const stroke = (s: unknown): s is Stroke => {
  const o = s as Stroke | null;
  return !!o && typeof o === 'object' && whole(o.id, 0, 1e6) && whole(o.c, 0, ERASER) && whole(o.w, 0, WIDTHS.length - 1) && points(o.p) && (o.f === undefined || whole(o.f, 0, ERASER - 1));
};
const numbers = (list: readonly Stroke[]): number => list.reduce((a, s) => a + s.p.length, 0);

/** What came over the wire, or null when it is not a drawing. */
export function readPacket(raw: unknown): Packet | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || !whole(o.turn, 0, 1000)) return null;
  const turn = o.turn;
  switch (o.k) {
    case 'pts': return whole(o.at, 0, MAX_NUMBERS) && stroke({ id: o.id, c: o.c, w: o.w, p: o.p }) ? { turn, k: 'pts', id: o.id as number, c: o.c as number, w: o.w as number, at: o.at, p: o.p as number[] } : null;
    case 'fill': return (o.id === null || whole(o.id, 0, 1e6)) && whole(o.c, 0, ERASER - 1) ? { turn, k: 'fill', id: o.id as number | null, c: o.c } : null;
    case 'undo': return { turn, k: 'undo' };
    case 'clear': return { turn, k: 'clear' };
    case 'all': {
      if (!(o.paper === null || whole(o.paper, 0, ERASER - 1)) || !Array.isArray(o.strokes) || o.strokes.length > MAX_STROKES || !o.strokes.every(stroke) || numbers(o.strokes) > MAX_NUMBERS) return null;
      return { turn, k: 'all', paper: o.paper as number | null, strokes: (o.strokes as Stroke[]).map((s) => ({ id: s.id, c: s.c, w: s.w, p: [...s.p], ...(s.f === undefined ? {} : { f: s.f }) })) };
    }
    default: return null;
  }
}

/** The sheet after a packet. The one who draws uses the same function, so both sides always see the same thing. */
export function apply(ink: Ink, m: Packet): Ink {
  if (m.turn !== ink.turn) return ink;
  switch (m.k) {
    case 'pts': {
      const i = ink.strokes.findIndex((s) => s.id === m.id);
      if (i < 0) return ink.strokes.length >= MAX_STROKES ? ink : { ...ink, strokes: [...ink.strokes, { id: m.id, c: m.c, w: m.w, p: [...m.p] }] };
      const s = ink.strokes[i]!;
      // A packet that was lost in between is healed by the next full sheet.
      if (numbers(ink.strokes) + m.p.length > MAX_NUMBERS) return ink;
      const p = m.at < s.p.length ? [...s.p.slice(0, m.at), ...m.p] : [...s.p, ...m.p];
      return { ...ink, strokes: ink.strokes.map((x, k) => (k === i ? { ...x, p } : x)) };
    }
    case 'fill': return m.id === null ? { ...ink, paper: m.c } : { ...ink, strokes: ink.strokes.map((s) => (s.id === m.id ? { ...s, f: m.c } : s)) };
    case 'undo': return { ...ink, strokes: ink.strokes.slice(0, -1) };
    case 'clear': return { ...ink, paper: null, strokes: [] };
    case 'all': {
      // Strokes that are already here stay the same objects, so a full sheet does not draw everything again.
      const same = m.strokes.map((s, i) => { const o = ink.strokes[i]; return o && o.id === s.id && o.p.length === s.p.length && o.f === s.f && o.c === s.c ? o : s; });
      const equal = m.paper === ink.paper && same.length === ink.strokes.length && same.every((s, i) => s === ink.strokes[i]);
      return equal ? ink : { ...ink, paper: m.paper, strokes: same };
    }
  }
}

/** Topmost shape around a point whose ends nearly meet; null = the paper itself. */
export function shapeAt(ink: Ink, x: number, y: number): number | null {
  for (let i = ink.strokes.length - 1; i >= 0; i -= 1) {
    const s = ink.strokes[i]!;
    const n = s.p.length;
    if (s.c === ERASER || n < 12) continue;
    let lx = SIDE; let hx = 0; let ly = SIDE; let hy = 0;
    for (let k = 0; k < n; k += 2) { lx = Math.min(lx, s.p[k]!); hx = Math.max(hx, s.p[k]!); ly = Math.min(ly, s.p[k + 1]!); hy = Math.max(hy, s.p[k + 1]!); }
    if (Math.hypot(s.p[0]! - s.p[n - 2]!, s.p[1]! - s.p[n - 1]!) > 40 + 0.35 * Math.max(hx - lx, hy - ly)) continue;
    let inside = false;
    for (let a = 0, b = n - 2; a < n; b = a, a += 2) {
      const [ax, ay, bx, by] = [s.p[a]!, s.p[a + 1]!, s.p[b]!, s.p[b + 1]!];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) return s.id;
  }
  return null;
}

/** A smooth path through the points. */
export function pathOf(p: readonly number[], close = false): string {
  const n = p.length;
  if (n < 2) return '';
  if (n === 2) return `M${p[0]} ${p[1]}h.1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < n - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i]! + p[i + 2]!) / 2} ${(p[i + 1]! + p[i + 3]!) / 2}`;
  return `${d}L${p[n - 2]} ${p[n - 1]}${close ? 'Z' : ''}`;
}

/* ---------------------------------------------------------------- drawings of the computer (Google "Quick, Draw!", CC BY 4.0) */

const ALPHABET = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== '\\' && c !== '`').slice(0, 90).join('');
const code = new Map([...ALPHABET].map((c, i) => [c, i]));

/** Packed strokes -> strokes that fill the middle of the sheet. */
export function unpack(packed: string, size = 780): number[][] {
  const raw = packed.split(' ').map((s) => Array.from(s, (c) => code.get(c)! / 89));
  let hx = 0; let hy = 0;
  for (const s of raw) for (let i = 0; i < s.length; i += 2) { hx = Math.max(hx, s[i]!); hy = Math.max(hy, s[i + 1]!); }
  return raw.map((s) => s.map((x, i) => Math.round((SIDE - (i % 2 ? hy : hx) * size) / 2 + x * size)));
}

/** The first `share` (0..1) of a drawing, by the length of its lines: how it looks while it is being drawn. */
export function partOf(strokes: readonly number[][], share: number, ink: (i: number) => { c: number; w: number }): Stroke[] {
  const long = (s: number[]) => { let d = 40; for (let i = 2; i < s.length; i += 2) d += Math.hypot(s[i]! - s[i - 2]!, s[i + 1]! - s[i - 1]!); return d; };
  let left = strokes.reduce((a, s) => a + long(s), 0) * Math.min(1, Math.max(0, share));
  const out: Stroke[] = [];
  for (let k = 0; k < strokes.length && left > 0; k += 1) {
    const s = strokes[k]!;
    const p = [s[0]!, s[1]!];
    left -= 40;
    for (let i = 2; i < s.length && left > 0; i += 2) {
      const d = Math.hypot(s[i]! - s[i - 2]!, s[i + 1]! - s[i - 1]!);
      const f = d === 0 ? 1 : Math.min(1, left / d);
      p.push(Math.round(s[i - 2]! + (s[i]! - s[i - 2]!) * f), Math.round(s[i - 1]! + (s[i + 1]! - s[i - 1]!) * f));
      left -= d;
    }
    out.push({ id: k, ...ink(k), p });
  }
  return out;
}
