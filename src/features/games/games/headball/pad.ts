/**
 * Where the buttons of head football stand on their own strip under the pitch. Pure numbers in points: the middle of each button inside the strip.
 * The player may drag them anywhere on the strip (`dropped`); they never lie on each other and never leave it (`settled`).
 */
export const PAD_KEYS = ['left', 'right', 'super', 'jump', 'low', 'high'] as const;
export type PadKey = (typeof PAD_KEYS)[number];
export type Spot = readonly [x: number, y: number];
export type Places = Readonly<Record<PadKey, Spot>>;
/** What is kept on the phone: shares of the strip, so that a layout fits another phone too. */
export type SavedPlaces = Places;

export interface PadArea {
  w: number;
  h: number;
  /** Height of a button. */
  u: number;
  /** One row beside each other (phone on its side) or two. */
  wide: boolean;
}

const GAP = 8;
const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), Math.max(a, b));

/** The strip for a screen: `w` is what is left between the notch and the edge, `height` the whole screen. */
export function padArea(w: number, height: number, wide: boolean, large: boolean): PadArea {
  const big = large ? 1.16 : 1;
  // Six buttons in one row, or four beside each other in two.
  const u = Math.round(wide ? Math.min(clamp(height * 0.165, 50, 72) * big, (w - 7 * GAP) / 7.4) : Math.min(clamp(w * 0.178, 50, 74) * big, (w - 5 * GAP) / 4.5));
  return { w, h: wide ? u : u * 2 + GAP, u, wide };
}

export const keyWidth = (key: PadKey, { u, wide }: PadArea): number => Math.round(u * (wide ? (key === 'left' || key === 'right' ? 1.32 : 1.14) : 1.1));

/** Steering under the left thumb, the shots under the right one. */
export function standard(a: PadArea): Places {
  const arrow = keyWidth('left', a);
  const key = keyWidth('low', a);
  const low = a.h - a.u / 2;
  const right = (n: number) => a.w - key / 2 - n * (key + GAP);
  const top = a.wide ? low : a.u / 2;
  return {
    left: [arrow / 2, low], right: [arrow * 1.5 + GAP, low],
    super: [right(a.wide ? 3 : 1), top], jump: [right(a.wide ? 2 : 0), top],
    low: [right(1), low], high: [right(0), low],
  };
}

const inside = (key: PadKey, [x, y]: Spot, a: PadArea): Spot => [clamp(x, keyWidth(key, a) / 2, a.w - keyWidth(key, a) / 2), clamp(y, a.u / 2, a.h - a.u / 2)];

/** How deep two buttons lie on each other (<= 0: apart). */
const overlap = (p: Places, a: PadKey, b: PadKey, area: PadArea): [x: number, y: number] => [(keyWidth(a, area) + keyWidth(b, area)) / 2 + 4 - Math.abs(p[a][0] - p[b][0]), area.u + 4 - Math.abs(p[a][1] - p[b][1])];

const apart = (p: Places, area: PadArea): boolean => PAD_KEYS.every((a, i) => PAD_KEYS.slice(i + 1).every((b) => { const [x, y] = overlap(p, a, b, area); return x < 1 || y < 1; }));

/** Pushes buttons apart that lie on each other; `held` stays where it is. null: there is no room that way. */
export function settled(from: Places, area: PadArea, held?: PadKey): Places | null {
  const p = Object.fromEntries(PAD_KEYS.map((k) => [k, inside(k, from[k], area)])) as Record<PadKey, Spot>;
  for (let n = 0; n < 160 && !apart(p, area); n += 1) {
    PAD_KEYS.forEach((a, i) => PAD_KEYS.slice(i + 1).forEach((b) => {
      const [dx, dy] = overlap(p, a, b, area);
      if (dx <= 0 || dy <= 0) return;
      // Along the shorter way out; on a strip of one row that is always sideways.
      const side = area.wide || dx <= dy ? 0 : 1;
      const by = (side === 0 ? dx : dy) + 0.5;
      const way = p[a][side]! < p[b][side]! || (p[a][side] === p[b][side] && i % 2 === 0) ? 1 : -1;
      const [pa, pb] = a === held ? [0, 1] : b === held ? [1, 0] : [0.5, 0.5];
      const move = (k: PadKey, d: number) => { const s: [number, number] = [p[k][0], p[k][1]]; s[side] += d; p[k] = inside(k, s, area); };
      move(a, -way * by * pa);
      move(b, way * by * pb);
    }));
  }
  return apart(p, area) ? p : null;
}

/** A button is let go at (x, y): on top of another one they change places, otherwise the neighbours make room. */
export function dropped(p: Places, key: PadKey, x: number, y: number, area: PadArea): Places {
  const at = inside(key, [x, y], area);
  const on = PAD_KEYS.find((k) => k !== key && Math.abs(p[k][0] - at[0]) < keyWidth(k, area) * 0.5 && Math.abs(p[k][1] - at[1]) < area.u * 0.5);
  if (on) return settled({ ...p, [key]: p[on], [on]: p[key] }, area) ?? p;
  const next = { ...p, [key]: at };
  return settled(next, area, key) ?? settled(next, area) ?? p;
}

/** The whole strip in a mirror for the other hand; left stays left of right. */
export function mirrored(p: Places, area: PadArea): Places {
  const m = Object.fromEntries(PAD_KEYS.map((k) => [k, [area.w - p[k][0], p[k][1]]])) as unknown as Record<PadKey, Spot>;
  return { ...m, left: m.right, right: m.left };
}

export const toSaved = (p: Places, a: PadArea): SavedPlaces => Object.fromEntries(PAD_KEYS.map((k) => [k, [Math.round((p[k][0] / a.w) * 1e4) / 1e4, Math.round((p[k][1] / a.h) * 1e4) / 1e4]])) as unknown as SavedPlaces;

/** Whatever is stored becomes places on this strip; anything broken or without room is the standard. */
export function fromSaved(raw: unknown, a: PadArea): Places {
  const o = raw as Record<string, unknown> | null | undefined;
  const fine = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && n >= 0 && n <= 1);
  if (!o || typeof o !== 'object' || !PAD_KEYS.every((k) => fine(o[k]))) return standard(a);
  return settled(Object.fromEntries(PAD_KEYS.map((k) => { const [x, y] = o[k] as [number, number]; return [k, [x * a.w, y * a.h]]; })) as unknown as Places, a) ?? standard(a);
}

/** A thumb that lies between the two arrows or slides over: the nearer one counts. */
export const steerAt = (x: number, y: number, p: Places): -1 | 1 => ((x - p.left[0]) ** 2 + (y - p.left[1]) ** 2 <= (x - p.right[0]) ** 2 + (y - p.right[1]) ** 2 ? -1 : 1);
