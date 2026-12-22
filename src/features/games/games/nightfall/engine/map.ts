import type { Box, MapDef, Rect, SiteId } from './mapKit.ts';
import { propBox } from './mapKit.ts';
import { BAZAAR } from './maps/bazaar.ts';
import { GLACIER } from './maps/glacier.ts';
import { INDUSTRIAL_DISTRICT } from './maps/industrial.ts';

/**
 * The maps of NIGHTFALL and the small questions asked about them. Types and builder: `mapKit.ts`; one file per map: `maps/`.
 * How a map looks (light, sky, weather, pictures) is `render/looks.ts`; the rules know only what is here.
 */
export * from './mapKit.ts';
export { BAZAAR, GLACIER, INDUSTRIAL_DISTRICT };

export type MapId = 'industrial' | 'bazaar' | 'glacier';
export const MAP_IDS: readonly MapId[] = ['industrial', 'bazaar', 'glacier'];
export const MAPS: Readonly<Record<MapId, MapDef>> = { industrial: INDUSTRIAL_DISTRICT, bazaar: BAZAAR, glacier: GLACIER };
/** What a player asks for: one of the maps, or whichever comes. */
export type MapChoice = MapId | 'any';

export const isMapId = (v: unknown): v is MapId => typeof v === 'string' && (MAP_IDS as readonly string[]).includes(v);
/** The map of that name; the first one for a name nobody knows. */
export const mapById = (id: string | null | undefined): MapDef => (isMapId(id) ? MAPS[id] : INDUSTRIAL_DISTRICT);

/** Every box that blocks movement: map boxes plus solid props. Built once per map. */
export function collisionBoxes(map: MapDef): Box[] {
  const out = [...map.boxes];
  map.props.forEach((p, i) => {
    if (!p.solid) return;
    const b = propBox(p);
    out.push({ min: b.min, max: b.max, s: 'concrete', tag: 'prop', prop: i });
  });
  return out;
}

export function inRect(r: Rect, x: number, z: number): boolean {
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
}

export function siteAt(map: MapDef, x: number, z: number, y: number): SiteId | null {
  if (y < -0.5 || y > 1.5) return null;
  for (const s of map.sites) if (inRect(s, x, z)) return s.id;
  return null;
}

export function isCovered(map: MapDef, x: number, z: number, y = 0): boolean {
  if (y < -0.5) return true;
  return map.covered.some((r) => inRect(r, x, z));
}
