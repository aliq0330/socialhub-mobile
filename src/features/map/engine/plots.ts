/** What is drawn on every plot of a neighbourhood, and its signs. Pure. */
import { buildingLook, MOST_FLOORS, type Building, type BuildingLook } from './buildings.ts';
import type { AreaState, LandMap, MyLand, Neighbour, StyleId } from './land.ts';
import { areaById, PLOT, type Plot } from './layout.ts';

export interface Look {
  style: StyleId;
  roof: number;
  mini: unknown;
  lit: boolean;
}
export type PlotLook = { kind: 'free' } | { kind: 'house'; look: Look } | { kind: 'building'; look: BuildingLook };
/** What I am looking at in a sheet: my house on a plot I do not have yet, or in another dress. */
export interface Preview {
  area: string;
  no: number;
  style: StyleId;
  roof: number;
  /** The building I am thinking of making of my plot. */
  founding?: { shape: number; colour: number; community: boolean };
  /** The floor I could move into. */
  floor?: number;
}

const READY = ['cottage', 'villa', 'tower'] as const;
/** The house of somebody who is not shown, or not read yet: always the same one on the same plot. */
export const anyHouse = (no: number): Look => ({ style: READY[(no * 7) % 3]!, roof: (no * 3) % 5, mini: null, lit: false });

export function looksOf(a: AreaState, homes: readonly Neighbour[] | undefined, mine: MyLand | null, preview: Preview | null, buildings: readonly Building[] = []): Map<number, PlotLook> {
  const out = new Map<number, PlotLook>();
  const taken = new Set(a.taken);
  const known = new Map((homes ?? []).map((h) => [h.no, h]));
  const people = new Map<number, Set<number>>();
  for (const h of homes ?? []) if (h.floor !== null && h.people > 0) people.set(h.no, (people.get(h.no) ?? new Set()).add(h.floor));
  const tall = new Map(buildings.filter((b) => b.area === a.id).map((b) => [b.no, b]));
  for (const p of areaById(a.id)?.plots ?? []) {
    const mineHere = preview && preview.area === a.id && preview.no === p.no ? preview : null;
    const b = tall.get(p.no);
    if (b) {
      const look = buildingLook(b, people.get(p.no) ?? new Set());
      const f = mineHere?.floor;
      if (f === undefined || f >= MOST_FLOORS || b.flats.some((q) => q.floor === f)) out.set(p.no, { kind: 'building', look });
      else out.set(p.no, { kind: 'building', look: { ...look, floors: Math.max(look.floors, f + 1), flats: [...look.flats, { floor: f, balcony: 1, windows: 0, lit: true }] } });
      continue;
    }
    if (mineHere?.founding) {
      out.set(p.no, { kind: 'building', look: { ...mineHere.founding, floors: 1, flats: [{ floor: 0, balcony: 0, windows: 0, lit: true }] } });
      continue;
    }
    let look: Look | null = null;
    if (mine?.area === a.id && mine.no === p.no) look = { style: mine.style, roof: mine.roof, mini: mine.mini, lit: (known.get(p.no)?.people ?? 0) > 0 };
    else if (taken.has(p.no)) {
      const h = known.get(p.no);
      look = h?.owner ? { style: h.style, roof: h.roof, mini: h.mini, lit: h.people > 0 } : anyHouse(p.no);
    }
    if (preview && preview.area === a.id && preview.no === p.no) look = { style: preview.style, roof: preview.roof, mini: mine?.mini ?? null, lit: true };
    out.set(p.no, look ? { kind: 'house', look } : { kind: 'free' });
  }
  return out;
}

/** The neighbourhoods close enough to be read in detail, the nearest first. */
export function nearAreas(land: Pick<LandMap, 'areas'> | undefined, eye: { x: number; z: number; d: number }): string[] {
  if (!land || eye.d > 190) return [];
  return land.areas
    .map((a) => areaById(a.id))
    .filter((a) => a !== null)
    .map((a) => ({ id: a.id, far: Math.hypot(a.x - eye.x, a.z - eye.z) - a.reach }))
    .filter((a) => a.far < eye.d * 0.45)
    .sort((a, b) => a.far - b.far)
    .slice(0, 4)
    .map((a) => a.id);
}
/** The open plot at a point of the ground. */
export function plotUnder(land: Pick<LandMap, 'areas'> | undefined, x: number, z: number, slack = 0.4): Plot | null {
  for (const s of land?.areas ?? []) {
    const a = areaById(s.id);
    if (!a || Math.hypot(x - a.x, z - a.z) > a.reach + PLOT) continue;
    const p = a.plots.find((q) => {
      const c = Math.cos(q.ry), sn = Math.sin(q.ry);
      const [dx, dz] = [x - q.x, z - q.z];
      return Math.max(Math.abs(c * dx - sn * dz), Math.abs(sn * dx + c * dz)) < PLOT / 2 + slack;
    });
    if (p) return p;
  }
  return null;
}
/** Where to show somebody free ground first: an ordinary neighbourhood where friends live, else the newest one that has room. */
export function bestArea(land: Pick<LandMap, 'areas' | 'friends'>): string {
  const free = land.areas.filter((a) => a.price === 0 && (areaById(a.id)?.plots.length ?? 0) > a.taken.length);
  const count = (id: string) => land.friends.filter((f) => f.area === id).length;
  const best = [...free].sort((a, b) => count(b.id) - count(a.id))[0];
  return (best && count(best.id) > 0 ? best : (free.find((a) => a.taken.length > 0) ?? free[0]))?.id ?? 'i1-a';
}
