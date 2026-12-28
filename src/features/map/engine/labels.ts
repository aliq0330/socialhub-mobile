import type { MapCamera } from './camera.ts';
import { clamp } from './terrain.ts';

/** `island`: a whole island, from far away. `friend`: where a friend lives, from far away. `zone`: a part of the main island. `area`: a neighbourhood. `soon`: an island that is not open yet. `plot`: free ground. `home`: somebody's. `building`: an apartment building. `mine`: my own ground. */
export type SignKind = 'island' | 'friend' | 'zone' | 'area' | 'soon' | 'venue' | 'plot' | 'building' | 'home' | 'mine';
export type MapFilter = 'venues' | 'land' | null;

export interface Sign {
  id: string;
  kind: SignKind;
  x: number;
  y: number;
  z: number;
  title: string;
  note?: string;
  /** A face (homes). */
  picture?: string | null;
  /** Whose face it is, for their profile frame. */
  person?: string;
  /** Points wide (roughly) at full size. */
  wide: number;
}
/** How large a sign is drawn: `dot` = only a mark, `icon` = without its name, `full`. */
export type SignSize = 'dot' | 'icon' | 'full';
export interface PlacedSign {
  sign: Sign;
  size: SignSize;
  /** The middle of its foot on the screen. */
  x: number;
  y: number;
  /** 0..1 while it fades in or out. */
  alpha: number;
  w: number;
  h: number;
}

/** At most this many signs at once. */
export const MOST_SIGNS = 34;
const FADE = 0.2;
export const letters = (s: string, points: number): number => Math.round([...s].length * points);

function sizeOf(s: Sign, d: number, small: boolean): [SignSize, number, number] {
  switch (s.kind) {
    case 'island':
      return ['full', Math.max(letters(s.title, 8.4), letters(s.note ?? '', 6.6)) + 30, 44];
    case 'friend':
      return ['full', 34, 40];
    case 'zone':
    case 'area':
    case 'soon':
      return small && d > 420 ? ['icon', letters(s.title, 7) + 20, 28] : ['full', Math.max(letters(s.title, 8.4), letters(s.note ?? '', 6.6)) + 26, 44];
    case 'venue':
      return d > 120 ? ['icon', 44, 50] : ['full', s.wide, 50];
    case 'plot':
      return d > 180 ? ['dot', 14, 14] : ['full', s.wide, 28];
    default:
      return ['full', s.wide, s.kind === 'mine' ? 40 : 36];
  }
}
/** From here on only islands carry a name. */
export const FAR = 560;
function wanted(s: Sign, d: number, filter: MapFilter): boolean {
  switch (s.kind) {
    case 'island':
    case 'soon':
      return d > FAR && filter === null;
    case 'friend':
      return d >= 116 && filter !== 'venues';
    case 'zone':
    case 'area':
      return d > 165 && d <= FAR && filter === null;
    case 'venue':
      return filter === 'venues' || (d <= 165 && filter !== 'land');
    case 'plot':
      return filter === 'land' || (d < 128 && filter === null);
    case 'building':
      return d < 165 && filter !== 'land';
    case 'home':
      return d < 116 && filter !== 'land';
    default:
      return true;
  }
}
const RANK: Record<SignKind, number> = { mine: 1, island: 2, zone: 3, area: 3, soon: 4, friend: 5, venue: 6, building: 7, plot: 8, home: 9 };

/** Decides which signs are shown and where: the important ones first, never one over another, each fading in and out. */
export class SignBoard {
  private readonly alpha = new Map<string, number>();
  placed: PlacedSign[] = [];

  arrange(signs: readonly Sign[], cam: MapCamera, o: { filter: MapFilter; selected: string | null; dt: number; still: boolean; top: number; most?: number }): PlacedSign[] {
    const small = cam.w < 600;
    const most = Math.min(MOST_SIGNS, o.most ?? MOST_SIGNS);
    const found: PlacedSign[] = [];
    for (const sign of signs) {
      // most signs are for another distance: they need not be placed at all
      const right = wanted(sign, cam.d, o.filter);
      const was = this.alpha.get(sign.id) ?? 0;
      if (!right && was <= 0) continue;
      const p = cam.project(sign.x, sign.y, sign.z);
      const seen = p.far > 1 && p.x > -60 && p.x < cam.w + 60 && p.y > o.top && p.y < cam.h + 40;
      const want = seen && right;
      if (!want && was <= 0) continue;
      const [size, w, h] = sizeOf(sign, cam.d, small);
      const zone = sign.kind === 'zone' || sign.kind === 'area' || sign.kind === 'island';
      const x = zone && p.x > -30 && p.x < cam.w + 30 ? clamp(p.x, w / 2 + 8, cam.w - w / 2 - 8) : p.x;
      found.push({ sign, size, x, y: p.y, alpha: want ? was : -was, w, h });
    }
    const rank = (p: PlacedSign) => (p.sign.id === o.selected ? 0 : RANK[p.sign.kind]);
    // among equals the ones already there stay, then the nearer ones
    found.sort((a, b) => rank(a) - rank(b) || Math.sign(b.alpha > 0 ? 1 : 0) - Math.sign(a.alpha > 0 ? 1 : 0) || b.y - a.y);
    const put: PlacedSign[] = [];
    const out: PlacedSign[] = [];
    for (const p of found) {
      const was = Math.abs(p.alpha);
      let want = !(p.alpha < 0 || Object.is(p.alpha, -0)) && put.length < most;
      if (want) for (const q of put) if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 3 && p.y - p.h < q.y + 3 && p.y > q.y - q.h - 3) { want = false; break; }
      if (want) put.push(p);
      p.alpha = o.still ? (want ? 1 : 0) : clamp(was + (want ? o.dt : -o.dt) / FADE, 0, 1);
      if (p.alpha > 0) {
        this.alpha.set(p.sign.id, p.alpha);
        if (out.length < MOST_SIGNS) out.push(p);
      } else this.alpha.delete(p.sign.id);
    }
    if (this.alpha.size > signs.length + 60) for (const id of this.alpha.keys()) if (!found.some((p) => p.sign.id === id)) this.alpha.delete(id);
    this.placed = out;
    return out;
  }

  /** The sign under a finger. */
  at(x: number, y: number): Sign | null {
    for (const p of this.placed) if (p.alpha > 0.5 && Math.abs(x - p.x) < p.w / 2 + 6 && y > p.y - p.h - 6 && y < p.y + 6) return p.sign;
    return null;
  }
}
