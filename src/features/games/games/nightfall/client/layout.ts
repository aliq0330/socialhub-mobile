/**
 * Where every button and panel of a NIGHTFALL match sits on the screen, how big it is and how see-through. Pure (no React), so
 * `node --test` covers it.
 *
 * A layout only holds what the player changed; everything else keeps the place the game gives it on this very screen. Places are kept as a
 * share of the screen (0..1), so a layout made on one phone fits another one. Button places are kept for a right-handed player and
 * mirrored for the left-handed setting. Three layouts can be kept side by side.
 */
export const BUTTONS = ['stick', 'fire', 'fire2', 'aim', 'jump', 'crouch', 'reload', 'switch', 'use'] as const;
export const TOP_BUTTONS = ['pause', 'board', 'buy', 'quickBuy'] as const;
export const PANELS = ['score', 'map', 'vitals', 'weapons', 'feed'] as const;
export const HUD_ITEMS = [...PANELS, ...TOP_BUTTONS, ...BUTTONS] as const;
export type HudItem = (typeof HUD_ITEMS)[number];

/** What may be switched off altogether: nothing without which the game cannot be played or left. */
export const CAN_HIDE: readonly HudItem[] = ['fire2', 'quickBuy', 'map', 'score', 'feed'];

export interface ItemChange {
  /** Middle of the item, share of the screen. */
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
  hidden?: boolean;
}
export type HudLayout = Partial<Record<HudItem, ItemChange>>;

export const LAYOUT_SLOTS = 3;
export const SCALE_RANGE: readonly [number, number] = [0.6, 1.8];
/** Never quite invisible: a button that cannot be seen cannot be found again. */
export const OPACITY_RANGE: readonly [number, number] = [0.15, 1];

export interface ScreenFrame {
  width: number;
  height: number;
  insets: { top: number; left: number; right: number; bottom: number };
  buttonScale: number;
  leftHanded: boolean;
}

export interface Place {
  /** Middle and size, points on this screen. */
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  opacity: number;
  hidden: boolean;
}
export type Places = Record<HudItem, Place>;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(lo, hi), Math.max(lo, v));
const isButton = (id: HudItem): boolean => (BUTTONS as readonly string[]).includes(id);

/** The space around the stick that also answers to the thumb. */
export const STICK_MARGIN = 30;

/** The game's own arrangement on this screen. */
export function defaultPlaces(s: ScreenFrame): Places {
  const { width: W, height: H, insets } = s;
  const k = Math.max(0.75, Math.min(1.25, Math.min(W, H) / 390)) * s.buttonScale;
  const [big, mid, small, stick] = [78 * k, 58 * k, 48 * k, 124 * k];
  const gap = 10 * k;
  const at = (x: number, y: number, w: number, h = w): Place => ({ x, y, w, h, scale: 1, opacity: 1, hidden: false });
  const floor = H - 8;
  const edge = W - 12;
  const row = floor - big - gap - mid - 8 * k - small / 2;
  const whole = stick + STICK_MARGIN * 2;
  const top = insets.top + 6;
  const corner = W - insets.right - 10 - 20;
  const landscape = W > H;
  const map = Math.round(Math.min(landscape ? H * 0.34 : W * 0.32, 150));
  const left = Math.max(10, insets.left > 0 && !landscape ? insets.left : 10);
  // Upright, the buttons need the whole bottom: the weapons sit above them.
  const under = landscape ? insets.bottom : Math.round(150 * s.buttonScale);
  return {
    stick: at(12 + whole / 2, floor - whole / 2, stick),
    fire2: at(12 + whole + gap + small / 2, floor - whole + small / 2, small),
    fire: at(edge - big / 2, floor - big / 2, big),
    jump: at(edge - big / 2, floor - big - gap - mid / 2, mid),
    crouch: at(edge - big - gap - mid / 2, floor - mid / 2, mid),
    aim: at(edge - big - gap - mid / 2, floor - mid - gap - mid / 2, mid),
    use: at(edge - small / 2, row, small),
    switch: at(edge - small * 1.5 - gap, row, small),
    reload: at(edge - small * 2.5 - gap * 2, row, small),
    pause: at(corner, top + 20, 40),
    board: at(corner - 48, top + 20, 40),
    buy: at(corner - 96, top + 20, 40),
    quickBuy: at(corner - 144, top + 20, 40),
    score: at(W / 2, top + 6 + 37, 310, 74),
    map: at(left + map / 2, top + 6 + map / 2, map),
    vitals: at(left + 72, top + 6 + map + 6 + 36, 144, 72),
    feed: at(W - 10 - 120, top + 46 + 48, 240, 84),
    weapons: at(W / 2, H - under - 8 - 17, 320, 34),
  };
}

/** Every item's place: the game's own, with the player's changes, always wholly on the screen. */
export function resolvePlaces(layout: HudLayout, s: ScreenFrame, opts: { map: boolean } = { map: true }): Places {
  const out = defaultPlaces(s);
  // Without the map the health moves up into its place.
  if (!opts.map || layout.map?.hidden) out.vitals.y = out.map.y - out.map.h / 2 + out.vitals.h / 2;
  if (!opts.map) out.map.hidden = true;
  for (const id of HUD_ITEMS) {
    const p = out[id];
    const c = layout[id];
    const mirror = s.leftHanded && isButton(id);
    if (mirror) p.x = s.width - p.x;
    if (c) {
      p.scale = clamp(c.scale ?? 1, ...SCALE_RANGE);
      p.opacity = clamp(c.opacity ?? 1, ...OPACITY_RANGE);
      p.hidden ||= !!c.hidden && CAN_HIDE.includes(id);
      p.w *= p.scale;
      p.h *= p.scale;
      if (c.x !== undefined) p.x = (mirror ? 1 - c.x : c.x) * s.width;
      if (c.y !== undefined) p.y = c.y * s.height;
    }
    p.x = clamp(p.x, p.w / 2 + 2, s.width - p.w / 2 - 2);
    p.y = clamp(p.y, p.h / 2 + 2, s.height - p.h / 2 - 2);
  }
  return out;
}

/** The change that puts an item's middle at a point of this screen. */
export function movedTo(id: HudItem, x: number, y: number, s: ScreenFrame): { x: number; y: number } {
  const fx = clamp(x / s.width, 0, 1);
  return { x: round(s.leftHanded && isButton(id) ? 1 - fx : fx), y: round(clamp(y / s.height, 0, 1)) };
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Lines up a dragged item with the others: when its middle comes close to the middle line of another one or of the screen it stops there.
 * Returns the place and the lines to show.
 */
export function snapTo(id: HudItem, x: number, y: number, places: Places, s: ScreenFrame, within = 6): { x: number; y: number; lineX: number | null; lineY: number | null } {
  const nearest = (v: number, list: number[]) => {
    let best: number | null = null;
    for (const c of list) if (Math.abs(c - v) <= within && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c;
    return best;
  };
  const others = HUD_ITEMS.filter((o) => o !== id && !places[o].hidden).map((o) => places[o]);
  const lineX = nearest(x, [s.width / 2, ...others.map((p) => p.x)]);
  const lineY = nearest(y, [s.height / 2, ...others.map((p) => p.y)]);
  return { x: lineX ?? x, y: lineY ?? y, lineX, lineY };
}

/** Buttons that lie over each other so far that a thumb would hit the wrong one. */
export function crowded(places: Places): Set<HudItem> {
  const out = new Set<HudItem>();
  const list = [...BUTTONS, ...TOP_BUTTONS].filter((id) => !places[id].hidden);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const [a, b] = [places[list[i]!], places[list[j]!]];
      if (Math.hypot(a.x - b.x, a.y - b.y) < ((a.w + b.w) / 2) * 0.9) {
        out.add(list[i]!);
        out.add(list[j]!);
      }
    }
  return out;
}

/** Ready-made arrangements: two thumbs (the game's own), three fingers (left index finger shoots), four fingers (right index finger aims). */
export type LayoutPreset = 'thumbs' | 'three' | 'four';
export const LAYOUT_PRESETS: readonly LayoutPreset[] = ['thumbs', 'three', 'four'];
const THREE: HudLayout = {
  fire2: { x: 0.265, y: 0.2, scale: 1.4 },
  score: { scale: 0.85 },
  map: { scale: 0.9, opacity: 0.85 },
};
const PRESETS: Record<LayoutPreset, HudLayout> = {
  thumbs: {},
  three: THREE,
  four: { ...THREE, aim: { x: 0.735, y: 0.24, scale: 1.15 }, feed: { x: 0.9, y: 0.27, scale: 0.8, opacity: 0.85 } },
};
export const presetLayout = (p: LayoutPreset): HudLayout => cleanLayout(PRESETS[p]);

/** One item changed; a value of undefined goes back to the game's own. */
export const editItem = (layout: HudLayout, id: HudItem, patch: ItemChange): HudLayout => cleanLayout({ ...layout, [id]: { ...layout[id], ...patch } });
/** Every button changed at once (the panels keep theirs). */
export const editButtons = (layout: HudLayout, patch: ItemChange): HudLayout => [...BUTTONS, ...TOP_BUTTONS].reduce((l, id) => editItem(l, id, patch), layout);

const share = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? round(clamp(v, lo, hi)) : undefined);

/** Anything read back from storage: unknown items and broken numbers are left out, changes that change nothing too. */
export function cleanLayout(raw: unknown): HudLayout {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: HudLayout = {};
  for (const id of HUD_ITEMS) {
    const v = r[id];
    if (!v || typeof v !== 'object') continue;
    const c = v as Record<string, unknown>;
    const [x, y] = [share(c.x, 0, 1), share(c.y, 0, 1)];
    const scale = share(c.scale, ...SCALE_RANGE);
    const opacity = share(c.opacity, ...OPACITY_RANGE);
    const item: ItemChange = {
      ...(x !== undefined && y !== undefined ? { x, y } : {}),
      ...(scale !== undefined && scale !== 1 ? { scale } : {}),
      ...(opacity !== undefined && opacity !== 1 ? { opacity } : {}),
      ...(c.hidden === true && CAN_HIDE.includes(id) ? { hidden: true } : {}),
    };
    if (Object.keys(item).length) out[id] = item;
  }
  return out;
}

export function cleanLayouts(raw: unknown, base: HudLayout[]): HudLayout[] {
  const list = Array.isArray(raw) ? raw : base;
  return Array.from({ length: LAYOUT_SLOTS }, (_, i) => cleanLayout(list[i]));
}
