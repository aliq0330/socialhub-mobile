import { heightAt, landAt, onceOn, type Ground } from '../engine/ground.ts';
import { isVenueListed } from '../../venues/public.ts';
import { VENUE_SPOTS } from '../engine/layout.ts';
import { trace, type P2 } from '../engine/streets.ts';
import { BROOK, dice, landMain, landOf, noise, SEA, themeOf, type Theme } from '../engine/terrain.ts';
import { crossing } from './flora.ts';
import { Kit, M, type Solid } from './kit.ts';
import { along, drawRoads, roadsOf } from './roads.ts';
import { hasBlock } from './town.ts';
import { TOWN, venueSolid } from './venueModels.ts';

const PAINT = ['#B4463F', '#5D6F9C', '#EFEDE6', '#4E837A', '#33363F', '#CFA04C', '#A9B4C2', '#46688F'] as const;
const CARS = ['#F2F1EC', '#D5D8DB', '#33363C', '#9C3A34', '#F2F1EC', '#8E979F', '#3F5877', '#C2AE8A'] as const;
const SKIN = ['#F2C6A0', '#C98E63', '#8A5A3C'] as const;
const WHITE = '#F7F5F0';

/** A strip along a line, lying on the ground. `from`, `to`: how far left and right of the line. */
function strip(k: Kit, g: Ground, p: readonly P2[], from: number, to: number, lift: number, color: string, stuff: (typeof M)[keyof typeof M], half: number): void {
  let last: [number[], number[]] | null = null;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[Math.max(0, i - 1)]!, [bx, bz] = p[Math.min(p.length - 1, i + 1)]!;
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / l, nz = (bx - ax) / l;
    const [x, z] = p[i]!;
    const y = Math.max(heightAt(g, x, z), heightAt(g, x + nx * half, z + nz * half), heightAt(g, x - nx * half, z - nz * half)) + lift;
    const now: [number[], number[]] = [[x + nx * from, y, z + nz * from], [x + nx * to, y, z + nz * to]];
    if (last) k.as(stuff).face(color, last[0], now[1], last[1]).as(stuff).face(color, last[0], now[0], now[1]);
    last = now;
  }
}

function boat(k: Kit, x: number, z: number, ry: number, i: number): void {
  k.at(x, SEA, z, ry);
  const hull = ['#FFFFFF', '#2B4C7E', '#C8452F', '#FFFFFF', '#1F7A78'][i % 5]!;
  k.prism([[-1.5, -0.5], [0.7, -0.5], [1.7, 0], [0.7, 0.5], [-1.5, 0.5]], 0.55, hull, -0.1, '#C89B66', M.wood);
  if (i % 3) k.cyl(0.03, 0.04, 2.6, '#E8E2D6', 0.2, 0.4, 0, 5).box(1.5, 0.12, 0.14, WHITE, -0.5, 0.95, 0);
  else k.box(0.95, 0.45, 0.62, WHITE, -0.2, 0.45, 0).as(M.glass).box(0.7, 0.2, 0.66, '#9CC9E8', -0.05, 0.62, 0);
  k.up();
}
/** A wooden pier from the shore out to sea, with boats on both sides. */
function pier(k: Kit, x: number, z: number, dx: number, dz: number, long: number, boats: number): void {
  const ry = Math.atan2(-dz, dx);
  k.at(x, SEA, z, ry).as(M.wood).box(long, 0.16, 1.5, '#A08463', long / 2, 0.85, 0);
  for (let i = 1; i < long; i += 3) for (const s of [-0.65, 0.65]) k.cyl(0.09, 0.09, 1.7, '#7D5E42', i, -0.6, s, 6);
  k.as(M.wood).box(1.4, 0.16, 9, '#A08463', long - 0.7, 0.85, 0);
  k.up();
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < boats; i++) {
    const u = 4 + Math.floor(i / 2) * 3.1, v = (i % 2 ? 1 : -1) * 2.4;
    if (u < long - 1) boat(k, x + c * u + s * v, z - s * u + c * v, ry + Math.PI / 2 * (i % 2 ? -1 : 1), i);
  }
}
const out = (x: number, z: number, dx: number, dz: number): P2 => {
  for (let i = 0; i < 160; i++) if (landMain(x + dx * i, z + dz * i) < 1.5) return [x + dx * i, z + dz * i];
  return [x, z];
};
export const LIGHTHOUSE: P2 = [121, -52];
export const MILLS: readonly P2[] = [[96, -166], [82, -178], [108, -150]];

function lighthouse(k: Kit, x: number, y: number, z: number): void {
  k.at(x, y, z);
  k.as(M.rock).cyl(3, 3.8, 0.9, '#9A8F82', 0, -0.3, 0, 9);
  for (let i = 0; i < 5; i++) k.as(M.plaster).cyl(1.42 - i * 0.12, 1.54 - i * 0.12, 2, i % 2 ? '#C9402F' : WHITE, 0, 0.6 + i * 2, 0, 16);
  k.cyl(1.35, 1.35, 0.18, '#3A3F4A', 0, 10.6, 0, 16).as(M.glass).cyl(0.72, 0.72, 1.2, '#FFE7A6', 0, 10.78, 0, 12, { glow: 1 }).cone(1.05, 0.9, '#C9402F', 0, 11.98, 0, 14).ball(0.14, '#3A3F4A', 0, 12.95, 0);
  k.as(M.plaster).box(3, 1.7, 2.2, WHITE, 3, 0.4, 0.6).as(M.tile).roof(3.4, 1, 2.7, '#B8503A', 3, 2.1, 0.6).as(M.glass).box(0.6, 0.6, 0.06, '#FFE7A6', 3.4, 1, 1.72, { glow: 0.8 });
  k.up();
}

/** The main island as it is always there: streets, venues, the mountain's water, lighthouse, harbour, wind turbines. */
function* mainIsland(g: Ground): Generator<void, Solid> {
  const k = new Kit();
  yield* drawRoads(k, g);
  // the waterfall
  const brook = trace({ line: BROOK, wide: 1 }, 0.9);
  strip(k, g, brook, 1.15, -1.15, 0.2, '#BFE6F2', M.fall, 0.4);
  for (const [i, s] of [[4, 1], [9, -1], [14, 1], [20, -1]] as const) {
    const [x, z] = brook[Math.min(i, brook.length - 1)]!;
    k.as(M.rock).cyl(0.5, 1.1, 1, '#8F867C', x + s * 1.9, heightAt(g, x + s * 1.9, z) - 0.3, z, 5);
  }
  lighthouse(k, LIGHTHOUSE[0], heightAt(g, ...LIGHTHOUSE), LIGHTHOUSE[1]);
  for (const [x, z] of MILLS) k.cyl(0.2, 0.42, 13, '#F2F3F5', x, heightAt(g, x, z) - 0.2, z, 10).box(0.6, 0.6, 1.5, '#F2F3F5', x, heightAt(g, x, z) + 12.6, z - 0.1);
  for (const [x, z, dx, dz, l, b] of PIERS) pier(k, ...out(x, z, dx, dz), dx, dz, l, b);
  pier(k, LAKE_PIER[0], LAKE_PIER[1], 0.1, 0.99, 6, 2);
  yield;
  return k.solid();
}
/** Piers of the main island: from where, which way, how long, how many boats. */
const PIERS = [[44, 66, 0, 1, 22, 12], [66, 60, 0.35, 0.94, 18, 10], [-84, 70, -0.8, 0.6, 14, 6]] as const;
const LAKE_PIER: P2 = [2, -107.5];
/** The venues of the main island, those close together in one mesh: what is not in the picture is not drawn. */
/** Scenery that may stay without a name while its venue is shut. */
const SCENERY = ['park', 'beach'];
/** What stands at a venue's place: where one is shut the centre has a block of the old town with a square, the rest of the island a garden; never a venue nobody can enter. */
export const standsAt = (id: string): string => (id === 'park-evening' ? 'park' : isVenueListed(id) || SCENERY.includes(id) ? id : hasBlock(id) ? TOWN : 'park');

export const venuesSolid = onceOn(function* (g): Generator<void, Solid[]> {
  const groups = new Map<string, Kit>();
  for (const v of g.n <= 1 ? VENUE_SPOTS : []) {
    const key = `${Math.floor(v.x / 50)}:${Math.floor(v.z / 50)}`;
    let k = groups.get(key);
    if (!k) groups.set(key, (k = new Kit()));
    k.at(v.x, Math.max(0, heightAt(g, v.x, v.z)) + 0.02, v.z, v.ry).put(venueSolid(v.id, standsAt(v.id))).up();
    yield;
  }
  return [...groups.values()].map((k) => k.solid());
});

/** What stands in the middle of an island of homes. */
const CENTRES: Readonly<Record<Theme, (k: Kit) => void>> = {
  green: () => {},
  tropic(k) {
    // a pool under rocks with a fall, huts with roofs of straw
    k.as(M.rock).cyl(1.6, 4.4, 5, '#8C8279', 0, 0, -2, 8).as(M.rock).cyl(1, 2.8, 3.4, '#9A9086', 3, 0, -2.6, 7).as(M.rock).cyl(0.8, 2.6, 2.6, '#7E756C', -3.2, 0, -1.6, 7);
    k.as(M.fall).box(1.5, 5, 0.2, '#BFE6F2', 0.2, 0, 1.2, { rx: -0.38 }).as(M.paving).cyl(4.2, 4.4, 0.4, '#C9BBA0', 0, 0, 5, 18).as(M.pool).cyl(3.7, 3.7, 0.1, '#45C8DB', 0, 0.36, 5, 18);
    for (const [x, z] of [[-7.5, 4], [7.5, 5], [-6, -6]] as const) k.as(M.wood).box(2.6, 1.6, 2.4, '#B98F63', x, 0.4, z).as(M.wood).cone(2.7, 1.9, '#D3B06A', x, 2, z, 8).box(0.7, 1.1, 0.08, '#FFE2A0', x, 0.4, z + 1.22, { glow: 0.9 });
    for (const [x, z, s] of [[-4, 8, 1.6], [5, 9.5, 1.8], [9, 0, 1.7], [-9.5, -1, 1.7]] as const) k.tree(x, z, s, 4);
  },
  snow(k) {
    // a chalet, an ice rink, a very tall fir with lights
    k.as(M.paving).cyl(5.4, 5.6, 0.3, '#C9CED6', 3.5, 0, 4, 22).as(M.snow).cyl(4.9, 4.9, 0.08, '#BFE3F4', 3.5, 0.28, 4, 22);
    k.as(M.rock).box(7, 1.2, 5, '#8E8A88', -4.5, 0, -4).as(M.wood).box(6.6, 2.6, 4.6, '#A06D42', -4.5, 1.2, -4).as(M.snow).roof(8.4, 3, 6.6, '#F1F6FB', -4.5, 3.8, -4);
    for (const x of [-6.6, -4.5, -2.4]) k.as(M.glass).box(1.1, 1.1, 0.08, '#FFD98A', x, 1.9, -1.66, { glow: 1 });
    for (const [r, h, y] of [[2.6, 3, 0.8], [2.1, 2.8, 2.8], [1.5, 2.6, 4.7], [0.9, 2, 6.6]] as const) k.as(M.leaf).cone(r, h, '#3F7F5A', 6.5, y, -5, 10);
    for (let i = 0; i < 26; i++) k.ball(0.13, ['#FFD35A', '#FF6A5A', '#6AC8FF'][i % 3]!, 6.5 + Math.cos(i * 2.4) * (2.5 - i * 0.085), 1.2 + i * 0.27, -5 + Math.sin(i * 2.4) * (2.5 - i * 0.085), 0, { glow: 1 });
    k.ball(0.35, '#FFE27A', 6.5, 8.8, -5, 1, { glow: 1 });
  },
  autumn(k) {
    // the old windmill, haystacks and a pumpkin field
    k.as(M.brick).cyl(2, 2.7, 6, '#C9A27A', 0, 0, -2, 10).as(M.tile).cone(2.5, 2.4, '#8A4B32', 0, 6, -2, 10).as(M.glass).box(0.8, 0.9, 0.08, '#FFD98A', 0, 3, 0.26, { glow: 0.9 }).as(M.wood).box(1, 1.6, 0.1, '#6B432C', 0, 0, 0.66);
    k.cyl(0.18, 0.18, 1.4, '#6B432C', 0, 6.4, 0.2, 8, { rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) k.at(0, 7.1, 1, 0).box(0.14, 4.4, 0.12, '#7A4E33', Math.sin(i * 1.571 + 0.4) * 2.2, Math.cos(i * 1.571 + 0.4) * 2.2 - 2.2, 0, { rz: -(i * 1.571 + 0.4) }).box(1.05, 3.2, 0.04, '#F0E6D2', Math.sin(i * 1.571 + 0.52) * 2.6, Math.cos(i * 1.571 + 0.52) * 2.6 - 1.6, 0.02, { rz: -(i * 1.571 + 0.4) }).up();
    for (const [x, z] of [[6, -4], [7.6, -1.6], [5, 0.4]] as const) k.as(M.wood).cyl(0.9, 1, 1.4, '#D9B45C', x, 0, z, 12);
    for (let i = 0; i < 18; i++) k.ball(0.36, i % 3 ? '#E2761F' : '#D65F1B', -8 + (i % 6) * 1.2, 0.2, 2.5 + Math.floor(i / 6) * 1.5, 1);
  },
  blossom(k) {
    // a pagoda over a pond with a red bridge
    k.as(M.paving).box(7.4, 0.6, 7.4, '#CFC8BE', 0, 0, -3);
    for (let i = 0; i < 4; i++) {
      const w = 5.4 - i * 0.95, y = 0.6 + i * 2.35;
      k.as(M.wood).box(w, 1.7, w, i % 2 ? '#F2E6D8' : '#C8503C', 0, y, -3).as(M.tile).hip(w + 2.2, 1, w + 2.2, '#3E5B6B', 0, y + 1.6, -3);
      for (const x of [-w / 4, w / 4]) k.as(M.glass).box(w * 0.26, 0.9, 0.06, '#FFDF9A', x, y + 0.4, -3 + w / 2 + 0.03, { glow: 1 });
    }
    k.cyl(0.06, 0.12, 2, '#D9A441', 0, 10.5, -3, 6).ball(0.24, '#D9A441', 0, 11.6, -3);
    k.as(M.paving).cyl(4, 4.2, 0.3, '#BFB7AA', 0, 0, 5.6, 18).as(M.pool).cyl(3.6, 3.6, 0.08, '#4CB7C4', 0, 0.28, 5.6, 18);
    for (let i = 0; i < 7; i++) k.as(M.wood).box(1.2, 0.12, 1.3, '#C8402F', -3.3 + i * 1.1, 0.5 + Math.sin((i / 6) * Math.PI) * 0.9, 5.6, { rz: Math.cos((i / 6) * Math.PI) * 0.4 });
    for (const [x, z, s] of [[-7, 1, 1.9], [7, 2, 2.1], [6.4, -7, 1.8], [-6.8, -7, 2]] as const) k.tree(x, z, s, 3);
  },
  sun(k) {
    // a white chapel with a blue dome and an old round temple
    k.as(M.plaster).box(6, 3.4, 4.6, WHITE, -3, 0, -3).as(M.plaster).cyl(1.7, 1.7, 1, WHITE, -3, 3.4, -3, 16).dome(1.75, '#2C6FB8', -3, 4.4, -3, 18, 7).box(0.12, 1, 0.12, WHITE, -3, 6.1, -3).box(0.6, 0.12, 0.12, WHITE, -3, 6.6, -3);
    k.as(M.plaster).box(1.8, 6.2, 1.8, WHITE, 1.4, 0, -2.2).as(M.tile).hip(2.2, 1, 2.2, '#B8603E', 1.4, 6.2, -2.2).as(M.glass).box(0.7, 1, 1.86, '#FFE2A0', 1.4, 4.4, -2.2, { glow: 0.6 }).as(M.wood).box(1.1, 1.9, 0.08, '#2C6FB8', -3, 0, -0.68);
    k.as(M.paving).cyl(3.6, 4, 0.7, '#DCCFB4', 5.6, 0, 4.4, 18);
    for (let i = 0; i < 9; i++) k.cyl(0.24, 0.28, 3, '#EFE6D2', 5.6 + Math.cos(i * 0.698) * 2.9, 0.7, 4.4 + Math.sin(i * 0.698) * 2.9, 9);
    for (let i = 0; i < 6; i++) k.box(2.1, 0.45, 0.6, '#EFE6D2', 5.6 + Math.cos(i * 0.698 + 0.35) * 2.75, 3.7, 4.4 + Math.sin(i * 0.698 + 0.35) * 2.75, { ry: -(i * 0.698 + 0.35) + Math.PI / 2 });
  },
};

function* homesIsland(g: Ground): Generator<void, Solid> {
  const k = new Kit();
  yield* drawRoads(k, g);
  k.at(0, heightAt(g, 0, 0) - 0.15, 0);
  CENTRES[themeOf(g.n)](k);
  k.up();
  // two piers, on the side of the main island and across from it
  for (const a of [0.9, 4.1]) {
    let r = 60;
    while (r < 170 && landOf(g.n, Math.cos(a) * r, Math.sin(a) * r) > 1.5) r++;
    pier(k, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a), Math.sin(a), 16, 8);
  }
  return k.solid();
}
/** What is always there on an island, in its own coordinates. */
export const islandSolid = onceOn((g) => (g.n <= 1 ? mainIsland(g) : homesIsland(g)));

/** Where the lamps stand (x, y, z of their light), on the island's own coordinates. */
export function lampsOf(g: Ground): number[] {
  const at: number[] = [];
  for (const r of roadsOf(g)) {
    let side = 1;
    for (let way = 5; way < r.long - 3; way += 11) {
      const q = along(r, way, side * (r.street.wide / 2 + 0.55));
      side = -side;
      if (!crossing(g.n, r.street, q.x, q.z, 0.4)) at.push(q.x, q.y + 2.1, q.z);
    }
  }
  if (g.n <= 1) for (const [x, z, dx, dz, long] of PIERS) {
    const [px, pz] = out(x, z, dx, dz), l = Math.hypot(dx, dz);
    for (let i = 1, side = 0.62; i < long; i += 3.4, side = -side) at.push(px + (dx * i - dz * side) / l, SEA + 3.1, pz + (dz * i + dx * side) / l);
  }
  return at;
}
/** The small things one sees from near: lamps, benches, parked cars, sunshades and towels. */
export const decorSolid = onceOn(makeDecor);
function* makeDecor(g: Ground): Generator<void, Solid> {
  const k = new Kit();
  const r = dice(50 + g.n);
  const lamps = lampsOf(g);
  for (let i = 0; i < lamps.length; i += 3) {
    const [x, y, z] = [lamps[i]!, lamps[i + 1]!, lamps[i + 2]!];
    k.cyl(0.05, 0.07, 2.1, '#3A3F4A', x, y - 2.1, z, 5).ball(0.17, '#FFE9B8', x, y + 0.05, z, 0, { glow: 1 });
    if (i % 60 === 0) yield;
  }
  yield;
  for (const road of roadsOf(g)) {
    if (road.street.wide < 2.7) continue;
    for (let way = 7; way < road.long - 6; way += 5) {
      const luck = r(), side = r() < 0.5 ? 1 : -1, kind = Math.floor(r() * 8);
      const q = along(road, way, side * (road.street.wide / 2 - 0.42));
      if (luck > 0.34 || crossing(g.n, road.street, q.x, q.z, 2.4)) continue;
      k.at(q.x, q.y + 0.05, q.z, Math.atan2(-q.dz, q.dx) + (side > 0 ? 0 : Math.PI));
      car(k, kind);
      k.up();
    }
    yield;
  }
  // life on the beach
  yield;
  // sunshades in rows, as a beach keeps them
  let many = 0;
  const cold = themeOf(g.n) === 'snow', wide = (g.nx - 1) * g.step, long = (g.nz - 1) * g.step;
  for (let z = g.z0; z < g.z0 + long && !cold && many < 170; z += 2.7) for (let x = g.x0; x < g.x0 + wide; x += 2.15) {
    const land = landAt(g, x, z), y = heightAt(g, x, z);
    if (land < 3.4 || land > 7.6 || y > 1.4 || (g.n <= 1 && z < -60) || noise(x * 0.045 + 3, z * 0.045) < 0.04 || r() < 0.12 || crossing(g.n, null, x, z, 1)) continue;
    many++;
    const c = r() < 0.55 ? '#E6D9BF' : r() < 0.5 ? '#C2604A' : '#3F8A8E';
    k.at(x, y, z, (r() - 0.5) * 0.2);
    k.cyl(0.03, 0.03, 1, '#D9C9AC', 0, 0, 0, 3).cone(0.8, 0.4, c, 0, 0.98, 0, 8);
    for (const s of [-0.42, 0.42]) k.box(0.34, 0.14, 1.05, '#F1ECE0', s, 0, 0.55);
    k.up();
  }
  return k.solid();
}

function car(k: Kit, i: number): void {
  const c = CARS[i % 8]!;
  k.box(1.74, 0.26, 0.74, c, 0, 0.13, 0).taper(1.7, 0.72, 1.56, 0.64, 0.09, c, 0, 0.39, 0).as(M.glass).taper(1.12, 0.66, 0.68, 0.54, 0.24, '#33424E', -0.1, 0.46, 0, -0.05).box(0.66, 0.02, 0.52, c, -0.15, 0.7, 0);
  for (const x of [-0.54, 0.54]) k.cyl(0.16, 0.16, 0.79, '#1D1F24', x, -0.235, 0, 6, { rx: Math.PI / 2 });
  k.box(0.03, 0.08, 0.58, '#FFF3C8', 0.87, 0.27, 0, { glow: 1 }).box(0.03, 0.08, 0.58, '#B3302C', -0.87, 0.29, 0, { glow: 0.8 });
}
export function carSolid(i: number): Solid {
  const k = new Kit();
  // the dark under it stands in for its shadow: the sun's shadow is not drawn anew for what moves
  k.box(1.86, 0.012, 0.94, '#3C3F45', 0, 0.012, 0);
  car(k, i);
  return k.solid();
}
/** The people who are in the venues now, as small figures in front of them (at most eight each). */
export function peopleSolid(people: Readonly<Record<string, number>>): Solid {
  const k = new Kit();
  for (const v of VENUE_SPOTS) {
    const r = dice(v.x * 31 + v.z * 7 + 4000);
    for (let i = 0; i < Math.min(8, people[v.id] ?? 0); i++) {
      const x = v.x + (r() - 0.5) * 12;
      const z = v.z + v.size * 0.72 + r() * 1.8;
      person(k, x, 0.14, z, i);
    }
  }
  return k.solid();
}
function person(k: Kit, x: number, y: number, z: number, i: number): void {
  k.cyl(0.13, 0.12, 0.42, '#343A4A', x, y, z, 7).cyl(0.13, 0.19, 0.46, PAINT[i % 8]!, x, y + 0.38, z, 8).ball(0.16, SKIN[i % 3]!, x, y + 0.98, z, 1);
}
export function personSolid(i: number): Solid {
  const k = new Kit();
  person(k, 0, 0, 0, i);
  return k.solid();
}

export function cloudSolid(seed = 0, round = 2): Solid {
  const k = new Kit();
  const r = dice(300 + seed);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11 - 0.5) * 2;
    k.ball(2.2 + (1 - Math.abs(a)) * 2.4 * (0.7 + r() * 0.5), '#FFFFFF', a * 9 + r() * 2, (1 - Math.abs(a)) * 1.6 + r(), (r() - 0.5) * 5, round);
  }
  return k.solid();
}
export function sailSolid(): Solid {
  const k = new Kit();
  k.prism([[-2.4, -0.8], [1, -0.8], [2.8, 0], [1, 0.8], [-2.4, 0.8]], 0.8, WHITE, -0.15, '#C89B66', M.wood).cyl(0.05, 0.07, 5.6, '#D8CDB8', 0.3, 0.6, 0, 6);
  for (const s of [0, 1]) k.face('#FFFFFF', [0.15, 1.1, 0.02], s ? [0.15, 6, 0.02] : [-2.5, 1.2, 0.35], s ? [-2.5, 1.2, 0.35] : [0.15, 6, 0.02]).face('#F2C14E', [0.5, 1, 0], s ? [2.6, 0.9, -0.2] : [0.45, 5.2, 0], s ? [0.45, 5.2, 0] : [2.6, 0.9, -0.2]);
  return k.solid();
}
export function balloonSolid(i: number): Solid {
  const k = new Kit();
  const c = [['#E5484D', '#F7F5F0'], ['#F2B134', '#2F6FB6'], ['#7A4DFF', '#D7FF3E']][i % 3]!;
  for (let j = 0; j < 12; j++) {
    const at = (a: number, e: number) => [Math.cos(a) * Math.cos(e) * 3.1 * (e < 0 ? 1 - (e / 1.45) ** 2 * 0.62 : 1), 6.4 + Math.sin(e) * (e < 0 ? 4.3 : 3.2), Math.sin(a) * Math.cos(e) * 3.1 * (e < 0 ? 1 - (e / 1.45) ** 2 * 0.62 : 1)];
    const a = (j / 12) * 6.283, b = ((j + 1) / 12) * 6.283;
    for (let q = 0; q < 8; q++) {
      const e = -1.2 + (q / 8) * 2.77, f = -1.2 + ((q + 1) / 8) * 2.77;
      k.face(c[j % 2]!, at(a, e), at(b, f), at(b, e)).face(c[j % 2]!, at(a, e), at(a, f), at(b, f));
    }
  }
  k.as(M.wood).box(0.9, 0.7, 0.9, '#8A6242', 0, 0.6, 0);
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) k.box(0.04, 1.6, 0.04, '#5A4634', x, 1.3, z);
  return k.solid();
}
/** The three blades of a wind turbine, around 0. */
export function rotorSolid(): Solid {
  const k = new Kit().ball(0.36, '#F2F3F5', 0, 0, 0.1, 1);
  for (let i = 0; i < 3; i++) k.box(0.34, 5.4, 0.08, '#F7F8FA', Math.sin(i * 2.094) * 2.8, Math.cos(i * 2.094) * 2.8 - 2.7, 0.1, { rz: -i * 2.094 });
  return k.solid();
}
export function birdSolid(): Solid {
  const k = new Kit();
  for (const s of [-1, 1]) for (const f of [0, 1]) k.face('#F4F6F8', [0, 0, 0.14], f ? [0, 0, -0.16] : [s * 0.7, 0, -0.05], f ? [s * 0.7, 0, -0.05] : [0, 0, -0.16]);
  return k.solid();
}
