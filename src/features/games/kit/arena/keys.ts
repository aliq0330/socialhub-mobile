/**
 * Where the stick and the buttons of a real-time game stand. Pure numbers in points: the middle of each key inside its field, and how large it is.
 * A game says once which keys it has and where they stand at first (`KeyPlan`, `games/<id>/keys.ts`); the player may drag every one of them somewhere
 * else and make it larger or smaller (`dropped`, `resized`). Keys never lie on each other and never leave the field (`settled`).
 */

/** A length: so many units of the game's button size, and so many points. */
export type Len = readonly [units: number, points: number];

export interface KeyDef {
  id: string;
  /** Its name in the editor: a key of the texts. */
  name: string;
  icon: string;
  w: Len;
  h: Len;
  /** From the right edge of the field (from the left one with `left`) and from below to the nearest side of the key. */
  side: Len;
  up: Len;
  left?: boolean;
}

export interface Field { x: number; y: number; w: number; h: number }
export interface Insets { top: number; bottom: number; left: number; right: number }

export interface KeyPlan {
  /** The size every key is counted in, for a screen. */
  unit(w: number, h: number, wide: boolean): number;
  /** Times the unit when the player wants large keys. */
  large: number;
  /** The stick in units; null: the game has none. */
  stick: number | null;
  keys(wide: boolean): readonly KeyDef[];
  /** Keys that a setting of the game makes needless. */
  hide?(options: Readonly<Record<string, unknown>>): readonly string[];
  /** Two keys that keep their order in the mirror for the other hand (left stays left of right). */
  pairs?: readonly (readonly [string, string])[];
  /** A field of its own (the strip under a pitch) instead of the whole screen. */
  field?(w: number, h: number, insets: Insets, wide: boolean, large: boolean): { field: Field; u: number };
}

/** Middle of the key in the field, and its own size (1 = as the game made it). */
export type Place = readonly [x: number, y: number, size: number];
export type Places = Readonly<Record<string, Place>>;
export interface Rect { x: number; y: number; w: number; h: number }

export const STICK = 'stick';
export const SIZES = { least: 0.7, most: 1.6, step: 0.1 } as const;
const GAP = 4;
const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), Math.max(a, b));
const len = (l: Len, u: number): number => l[0] * u + l[1];
const plus = (a: Len, b: Len): Len => [a[0] + b[0], a[1] + b[1]];

type Piece = Pick<KeyDef, 'id' | 'name' | 'icon'> & { w: Len; h: Len };
/** A key of so many units; `h` when it is not square, `more` for points on top of its width. */
export const key = (id: string, name: string, icon: string, w: number, h: number = w, more = 0): Piece => ({ id, name, icon, w: [w, more], h: [h, 0] });

/** Rows from below to above, each from the outside to the inside, the way a thumb reaches them. */
export function rows(gap: number, ...list: readonly (readonly Piece[])[]): KeyDef[] {
  const out: KeyDef[] = [];
  let up: Len = [0, 0];
  for (const row of list) {
    let side: Len = [0, 0];
    for (const p of row) {
      out.push({ ...p, side, up });
      side = plus(side, plus(p.w, [0, gap]));
    }
    const high = row.reduce<Len>((a, p) => (len(p.h, 60) > len(a, 60) ? p.h : a), [0, 0]);
    up = plus(up, plus(high, [0, gap]));
  }
  return out;
}

export interface Ground {
  plan: KeyPlan;
  field: Field;
  u: number;
  wide: boolean;
  keys: readonly KeyDef[];
  ids: readonly string[];
}

/** The field for a screen: everything a thumb may use, below the bar on top and above the phone's own edge. */
export function groundOf(plan: KeyPlan, w: number, h: number, insets: Insets, large: boolean, hidden: readonly string[] = []): Ground {
  const wide = w > h;
  const keys = plan.keys(wide).filter((k) => !hidden.includes(k.id));
  const ids = [...(plan.stick === null ? [] : [STICK]), ...keys.map((k) => k.id)];
  if (plan.field) return { plan, ...plan.field(w, h, insets, wide, large), wide, keys, ids };
  const side = Math.max(insets.left, insets.right, 14);
  const top = wide ? Math.max(insets.top, 8) + 54 : insets.top + 100;
  const bottom = Math.max(insets.bottom, 12) + 6;
  const g = { plan, field: { x: side, y: top, w: Math.max(1, w - side * 2), h: Math.max(1, h - top - bottom) }, u: Math.round(plan.unit(w, h, wide) * (large ? plan.large : 1)), wide, keys, ids };
  // Large keys on a narrow phone: as large as they can be without lying on each other.
  while (g.u > 40 && !apart(g, made(g))) g.u -= 1;
  return g;
}

/** Size of a key in points. */
export function sizeOf(g: Ground, id: string, size = 1): { w: number; h: number } {
  if (id === STICK) { const s = Math.round((g.plan.stick ?? 0) * g.u * size); return { w: s, h: s }; }
  const k = g.keys.find((x) => x.id === id)!;
  return { w: Math.round(len(k.w, g.u) * size), h: Math.round(len(k.h, g.u) * size) };
}

/** How the game made it: the stick under the left thumb, as far from the edge as the buttons under the right one leave room. */
function made(g: Ground): Places {
  const out: Record<string, Place> = {};
  for (const k of g.keys) {
    const { w, h } = sizeOf(g, k.id);
    const off = len(k.side, g.u) + w / 2;
    out[k.id] = [k.left ? off : g.field.w - off, g.field.h - len(k.up, g.u) - h / 2, 1];
  }
  if (g.plan.stick !== null) {
    const { w } = sizeOf(g, STICK);
    const y = g.field.h - w * 0.62;
    const beside = g.keys.filter((k) => !k.left && out[k.id]![1] + sizeOf(g, k.id).h / 2 > y - w / 2 - GAP).map((k) => out[k.id]![0] - sizeOf(g, k.id).w / 2);
    const x = Math.min(g.field.w * 0.25, 125, w * 0.75, Math.min(...beside, g.field.w) - GAP - w / 2);
    out[STICK] = [Math.max(x, w / 2), y, 1];
  }
  return out;
}

export function standard(g: Ground): Places {
  const p = made(g);
  return settled(g, p) ?? p;
}

const inside = (g: Ground, id: string, [x, y, s]: Place): Place => {
  const { w, h } = sizeOf(g, id, s);
  return [clamp(x, w / 2, g.field.w - w / 2), clamp(y, h / 2, g.field.h - h / 2), s];
};

/** How deep two keys lie on each other, sideways and up and down (one of them <= 0: apart). */
const overlap = (g: Ground, p: Places, a: string, b: string): [x: number, y: number] => {
  const [m, n] = [sizeOf(g, a, p[a]![2]), sizeOf(g, b, p[b]![2])];
  return [(m.w + n.w) / 2 + GAP - Math.abs(p[a]![0] - p[b]![0]), (m.h + n.h) / 2 + GAP - Math.abs(p[a]![1] - p[b]![1])];
};
const pairsOf = (ids: readonly string[]): [string, string][] => ids.flatMap((a, i) => ids.slice(i + 1).map((b): [string, string] => [a, b]));

export const apart = (g: Ground, p: Places): boolean => pairsOf(g.ids).every(([a, b]) => { const [x, y] = overlap(g, p, a, b); return x < 1 || y < 1; });

/** Pushes keys apart that lie on each other; `held` stays where it is. null: there is no room that way. */
export function settled(g: Ground, from: Places, held?: string): Places | null {
  const p: Record<string, Place> = Object.fromEntries(g.ids.map((k) => [k, inside(g, k, from[k]!)]));
  if (g.ids.some((k) => { const s = sizeOf(g, k, p[k]![2]); return s.w > g.field.w + 0.5 || s.h > g.field.h + 0.5; })) return null;
  const pairs = pairsOf(g.ids);
  for (let n = 0; n < 160 && !apart(g, p); n += 1) {
    pairs.forEach(([a, b], i) => {
      const [dx, dy] = overlap(g, p, a, b);
      if (dx <= 0 || dy <= 0) return;
      // Along the shorter way out; in a field that is hardly higher than a key that is always sideways.
      const low = g.field.h < Math.max(sizeOf(g, a, p[a]![2]).h, sizeOf(g, b, p[b]![2]).h) * 1.6;
      const axis = low || dx <= dy ? 0 : 1;
      const by = (axis === 0 ? dx : dy) + 0.5;
      const way = p[a]![axis] < p[b]![axis] || (p[a]![axis] === p[b]![axis] && i % 2 === 0) ? 1 : -1;
      const [pa, pb] = a === held ? [0, 1] : b === held ? [1, 0] : [0.5, 0.5];
      const move = (k: string, d: number) => { const s: [number, number, number] = [...p[k]!]; s[axis] += d; p[k] = inside(g, k, s); };
      move(a, -way * by * pa);
      move(b, way * by * pb);
    });
  }
  return apart(g, p) ? p : null;
}

/** A key is let go at (x, y): on top of another one they change places, otherwise the neighbours make room. */
export function dropped(g: Ground, p: Places, id: string, x: number, y: number): Places {
  const at = inside(g, id, [x, y, p[id]![2]]);
  const on = g.ids.find((k) => { const s = sizeOf(g, k, p[k]![2]); return k !== id && Math.abs(p[k]![0] - at[0]) < s.w * 0.5 && Math.abs(p[k]![1] - at[1]) < s.h * 0.5; });
  if (on) return settled(g, { ...p, [id]: [p[on]![0], p[on]![1], p[id]![2]], [on]: [p[id]![0], p[id]![1], p[on]![2]] }) ?? p;
  const next = { ...p, [id]: at };
  return settled(g, next, id) ?? settled(g, next) ?? p;
}

/** One step larger or smaller; null when there is no room for it. */
export function resized(g: Ground, p: Places, id: string, way: 1 | -1): Places | null {
  const size = Math.round((p[id]![2] + way * SIZES.step) * 10) / 10;
  if (size < SIZES.least || size > SIZES.most) return null;
  const next: Places = { ...p, [id]: [p[id]![0], p[id]![1], size] };
  return settled(g, next, id) ?? settled(g, next);
}

/** Everything in a mirror for the other hand. */
export function mirrored(g: Ground, p: Places): Places {
  const m: Record<string, Place> = Object.fromEntries(g.ids.map((k) => [k, [g.field.w - p[k]![0], p[k]![1], p[k]![2]]]));
  for (const [a, b] of g.plan.pairs ?? []) [m[a], m[b]] = [m[b]!, m[a]!];
  return m;
}

/** What is kept on the phone: shares of the field, so that a layout fits another phone too. */
export type SavedPlaces = Record<string, readonly number[]>;
const share = (v: number): number => Math.round(v * 1e4) / 1e4;
export const toSaved = (g: Ground, p: Places): SavedPlaces => Object.fromEntries(g.ids.map((k) => [k, [share(p[k]![0] / g.field.w), share(p[k]![1] / g.field.h), p[k]![2]]]));

/** Whatever is stored becomes places in this field. A key the stored layout does not know yet stands where the game puts it; anything broken or without room is the standard. */
export function fromSaved(g: Ground, raw: unknown): Places {
  const base = standard(g);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const o = raw as Record<string, unknown>;
  const fine = (v: unknown): v is number[] => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every((n) => typeof n === 'number' && Number.isFinite(n)) && v[0] >= 0 && v[0] <= 1 && v[1] >= 0 && v[1] <= 1;
  const next: Places = Object.fromEntries(g.ids.map((k): [string, Place] => { const v = o[k]; return [k, fine(v) ? [v[0]! * g.field.w, v[1]! * g.field.h, clamp(v[2] ?? 1, SIZES.least, SIZES.most)] : base[k]!]; }));
  return settled(g, next) ?? base;
}

/** The keys as rectangles on the screen. */
export const rectsOf = (g: Ground, p: Places): Readonly<Record<string, Rect>> =>
  Object.fromEntries(g.ids.map((k) => { const { w, h } = sizeOf(g, k, p[k]![2]); return [k, { x: g.field.x + p[k]![0] - w / 2, y: g.field.y + p[k]![1] - h / 2, w, h }]; }));

/** The part of the screen in which a thumb finds the stick, around its place. */
export function stickArea(g: Ground, stick: Rect, screen: { w: number; h: number }): { area: Rect; rest: { x: number; y: number } } {
  const w = Math.max(stick.w * 1.2, Math.min(screen.w * (g.wide ? 0.38 : 0.46), 260));
  const h = Math.max(stick.h * 1.2, Math.min(screen.h * (g.wide ? 0.64 : 0.34), 290));
  const [cx, cy] = [stick.x + stick.w / 2, stick.y + stick.h / 2];
  const bottom = g.field.y + g.field.h;
  // The free side of the thumb is towards the middle of the screen and upwards.
  const x = clamp(cx < screen.w / 2 ? cx - stick.w * 0.75 : cx + stick.w * 0.75 - w, 0, screen.w - w);
  const y = clamp(cy + stick.h * 0.62 - h, g.field.y - (g.wide ? 20 : 0), Math.max(g.field.y, bottom - h));
  return { area: { x, y, w, h }, rest: { x: cx - x, y: cy - y } };
}
