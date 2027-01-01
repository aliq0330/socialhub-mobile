/**
 * Marks drawn on the picture of a bug report. Everything is measured in thousandths of the picture's width, so a mark lies in the same place on every
 * screen. Pure.
 */
export const WIDE = 1000;
export const TOOLS = ['pen', 'rect', 'oval', 'arrow', 'line'] as const;
export type Tool = (typeof TOOLS)[number];
/** `p`: for a shape the two ends x1, y1, x2, y2; for the pen every point. */
export interface Mark { k: Tool; c: string; p: number[] }
export const MOST_MARKS = 40;
/** A pen stroke keeps at most this many points (x and y together twice as many numbers). */
export const MOST_POINTS = 120;

/** A finger that moved less than this has tapped: a shape of a ready size appears there. */
const TAP = 36;
const READY = { w: 300, h: 220 } as const;
const KNOB = 82;
/** A finger may miss a line by this much and still take hold of it. */
const REACH = 46;

const clamp = (v: number, most: number) => Math.round(Math.max(0, Math.min(most, v)));

/** The colours the person can choose beside the automatic one. */
export const COLOURS = ['#FF3B4E', '#FFD60A', '#2ECC71', '#A855FF', '#FFFFFF', '#111111'] as const;
export const COLOUR_NAMES = ['red', 'yellow', 'green', 'purple', 'white', 'black'] as const;

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}
/** The thin edge round every stroke, so it shows on a ground of its own colour. */
export const haloOf = (hex: string): string => (luminance(hex) > 128 ? '#000000' : '#FFFFFF');

/** What the finger does, decided where it comes down: pull the end of the last shape, carry it, or draw a new one. */
export type Hold = { way: 'size' | 'move'; from: Mark; x: number; y: number } | { way: 'draw'; x: number; y: number };

function within(m: Mark, x: number, y: number): boolean {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = m.p;
  if (m.k === 'line' || m.k === 'arrow') {
    const long = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long));
    return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)) < REACH;
  }
  return x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && y >= Math.min(y1, y2) && y <= Math.max(y1, y2);
}

export function grab(marks: readonly Mark[], x: number, y: number): Hold {
  const last = marks[marks.length - 1];
  if (last && last.k !== 'pen') {
    if (Math.hypot(x - last.p[2]!, y - last.p[3]!) < KNOB) return { way: 'size', from: last, x, y };
    if (within(last, x, y)) return { way: 'move', from: last, x, y };
  }
  return { way: 'draw', x, y };
}

/** The mark under the finger while it is down. `before`: the mark as it was at the last call (a pen stroke grows). */
export function pull(hold: Hold, tool: Tool, colour: string, x: number, y: number, high: number, before: Mark | null): Mark {
  const px = clamp(x, WIDE);
  const py = clamp(y, high);
  if (hold.way === 'draw') {
    if (tool !== 'pen') return { k: tool, c: colour, p: [clamp(hold.x, WIDE), clamp(hold.y, high), px, py] };
    const p = before?.p ?? [clamp(hold.x, WIDE), clamp(hold.y, high)];
    if (Math.hypot(px - p[p.length - 2]!, py - p[p.length - 1]!) < 6) return before ?? { k: 'pen', c: colour, p };
    return { k: 'pen', c: colour, p: thin([...p, px, py]) };
  }
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = hold.from.p;
  if (hold.way === 'size') return { ...hold.from, p: [x1, y1, px, py] };
  // carried whole: it stops at the edge instead of losing its shape
  const dx = Math.max(-Math.min(x1, x2), Math.min(WIDE - Math.max(x1, x2), x - hold.x));
  const dy = Math.max(-Math.min(y1, y2), Math.min(high - Math.max(y1, y2), y - hold.y));
  return { ...hold.from, p: [x1 + dx, y1 + dy, x2 + dx, y2 + dy].map(Math.round) };
}

/** A long stroke loses every second point instead of its end. */
function thin(p: number[]): number[] {
  if (p.length <= MOST_POINTS * 2) return p;
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 4) out.push(p[i]!, p[i + 1]!);
  out.push(p[p.length - 2]!, p[p.length - 1]!);
  return out;
}

/** The finger went up. A tap with a shape puts one of a ready size there; a tap with the pen is a dot, which says nothing: null. */
export function drop(hold: Hold, tool: Tool, colour: string, drawn: Mark | null, high: number): Mark | null {
  if (hold.way !== 'draw') return drawn ?? hold.from;
  const p = drawn?.p ?? [];
  const small = !drawn || (tool === 'pen' ? p.length < 6 : Math.hypot(p[2]! - p[0]!, p[3]! - p[1]!) < TAP);
  if (!small) return drawn;
  if (tool === 'pen') return null;
  const x = clamp(hold.x - READY.w / 2, WIDE - READY.w);
  const y = clamp(hold.y - READY.h / 2, Math.max(0, high - READY.h));
  // an arrow points at the finger
  if (tool === 'arrow') return { k: tool, c: colour, p: [x, y, clamp(hold.x, WIDE), clamp(hold.y, high)] };
  return { k: tool, c: colour, p: [x, y, x + READY.w, tool === 'line' ? y : y + READY.h] };
}

/** The drawing of a mark as an SVG path. */
export function pathOf({ k, p }: Mark): string {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = p;
  if (k === 'pen') {
    let d = `M${x1} ${y1}`;
    for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
    return d;
  }
  if (k === 'line') return `M${x1} ${y1}L${x2} ${y2}`;
  if (k === 'arrow') {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const long = Math.min(70, Math.hypot(x2 - x1, y2 - y1) * 0.5);
    const head = (turn: number) => `${Math.round(x2 - long * Math.cos(a + turn))} ${Math.round(y2 - long * Math.sin(a + turn))}`;
    return `M${x1} ${y1}L${x2} ${y2}M${head(0.55)}L${x2} ${y2}L${head(-0.55)}`;
  }
  const l = Math.min(x1, x2);
  const t = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  if (k === 'oval') return `M${l} ${t + h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0z`;
  const r = Math.min(18, w / 2, h / 2);
  return `M${l + r} ${t}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-(w - 2 * r)}q${-r} 0 ${-r} ${-r}v${-(h - 2 * r)}q0 ${-r} ${r} ${-r}z`;
}

/** Marks as they come from the server: whatever is not a mark is left out. */
export function readMarks(raw: unknown): Mark[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MOST_MARKS).flatMap((m) => {
    const { k, c, p } = (m ?? {}) as { k?: unknown; c?: unknown; p?: unknown };
    if (!TOOLS.includes(k as Tool) || typeof c !== 'string' || !/^#[0-9A-F]{6}$/i.test(c) || !Array.isArray(p)) return [];
    if (p.length < 4 || p.length % 2 !== 0 || p.length > MOST_POINTS * 2 + 2 || !p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 10_000)) return [];
    return [{ k: k as Tool, c, p: p as number[] }];
  });
}
