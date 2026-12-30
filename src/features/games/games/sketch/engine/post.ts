import { ERASER, MAX_NUMBERS, SIDE, WIDTHS, partOf, type Ink, type Stroke } from '../view/ink.ts';

/**
 * A finished drawing as it is kept with a game in a chat (docs/CHAT-GAMES.md): every coordinate as two characters (base 32), so a sheet of two
 * thousand points is as short as a page of text. Pure; the referee checks what arrives with `readPost`.
 */
export interface PostStroke { c: number; w: number; p: string; f?: number }
export interface Post { paper: number | null; strokes: PostStroke[] }

export const POST_STROKES = 220;
/** Numbers (x and y each) on one sheet. */
export const POST_NUMBERS = 4400;

const pack = (p: readonly number[]): string => p.map((x) => x.toString(32).padStart(2, '0')).join('');
const unpackPoints = (s: string): number[] => Array.from({ length: s.length / 2 }, (_, i) => parseInt(s.slice(2 * i, 2 * i + 2), 32));
const whole = (x: unknown, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= hi;

/** What came from a phone, or null when it is no drawing. */
export function readPost(raw: unknown): Post | null {
  const o = raw as { paper?: unknown; strokes?: unknown } | null;
  if (!o || typeof o !== 'object' || !(o.paper === null || whole(o.paper, ERASER - 1)) || !Array.isArray(o.strokes) || o.strokes.length < 1 || o.strokes.length > POST_STROKES) return null;
  const strokes: PostStroke[] = [];
  let numbers = 0;
  for (const s of o.strokes as Partial<PostStroke>[]) {
    if (!s || typeof s !== 'object' || !whole(s.c, ERASER) || !whole(s.w, WIDTHS.length - 1) || !(s.f === undefined || whole(s.f, ERASER - 1))) return null;
    if (typeof s.p !== 'string' || s.p.length < 4 || s.p.length % 4 !== 0 || !/^[0-9a-v]+$/.test(s.p)) return null;
    numbers += s.p.length / 2;
    if (numbers > POST_NUMBERS || unpackPoints(s.p).some((x) => x > SIDE)) return null;
    strokes.push({ c: s.c, w: s.w, p: s.p, ...(s.f === undefined ? {} : { f: s.f }) });
  }
  return { paper: o.paper, strokes };
}

export const openPost = (post: Post, turn: number): Ink => ({ turn, paper: post.paper, strokes: post.strokes.map((s, id) => ({ id, c: s.c, w: s.w, p: unpackPoints(s.p), ...(s.f === undefined ? {} : { f: s.f }) })) });

/** Leaves out the points that lie within `slack` of the line between their neighbours (Ramer, Douglas, Peucker). */
export function thin(p: readonly number[], slack: number): number[] {
  const n = p.length / 2;
  if (n < 3) return [...p];
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length > 0) {
    const [a, b] = todo.pop()!;
    const [ax, ay, dx, dy] = [p[2 * a]!, p[2 * a + 1]!, p[2 * b]! - p[2 * a]!, p[2 * b + 1]! - p[2 * a + 1]!];
    const long = Math.hypot(dx, dy);
    let far = slack;
    let at = -1;
    for (let i = a + 1; i < b; i += 1) {
      const [x, y] = [p[2 * i]! - ax, p[2 * i + 1]! - ay];
      const d = long === 0 ? Math.hypot(x, y) : Math.abs(x * dy - y * dx) / long;
      if (d > far) { far = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return Array.from({ length: n }, (_, i) => i).filter((i) => keep[i]).flatMap((i) => [p[2 * i]!, p[2 * i + 1]!]);
}

/** A drawing made short enough to be kept; what is left out cannot be seen on a phone. */
export function toPost(ink: Pick<Ink, 'paper' | 'strokes'>): Post {
  const strokes = ink.strokes.slice(0, POST_STROKES);
  let lines: number[][] = [];
  for (let slack = 1.5; slack <= 2000; slack *= 1.6) {
    lines = strokes.map((s) => thin(s.p, slack));
    if (lines.reduce((a, l) => a + l.length, 0) <= POST_NUMBERS) break;
  }
  return { paper: ink.paper, strokes: strokes.map((s, i) => ({ c: s.c, w: s.w, p: pack(lines[i]!), ...(s.f === undefined ? {} : { f: s.f }) })) };
}

/** The first `share` (0..1) of a drawing: how it looked while it was being made. A shape is filled once its line is whole, the paper gets its colour at the end. */
export function madeSoFar(ink: Ink, share: number): Ink {
  if (share >= 1) return ink;
  const part = partOf(ink.strokes.map((s) => s.p), share, (i) => ({ c: ink.strokes[i]!.c, w: ink.strokes[i]!.w }));
  const strokes: Stroke[] = part.map((s, i) => { const whole_ = ink.strokes[i]!; return s.p.length === whole_.p.length ? whole_ : s; });
  return { ...ink, paper: null, strokes };
}

export const roomLeft = (ink: Pick<Ink, 'strokes'>): boolean => ink.strokes.length < POST_STROKES && ink.strokes.reduce((a, s) => a + s.p.length, 0) < MAX_NUMBERS;
