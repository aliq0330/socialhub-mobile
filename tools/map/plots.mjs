/**
 * Lays the plots along the streets once and writes them down: node tools/map/plots.mjs --write
 * The numbers are data from then on (src/features/map/engine/plotData.ts): a plot that somebody has must never move, and no phone may work them out anew.
 * Only run this for ground that has never been sold (docs/WORLD-MAP.md).
 */
import { writeFileSync } from 'node:fs';

import { homesStreets, MAIN_STREETS, trace } from '../../src/features/map/engine/streets.ts';
import { landHomes, landMain, wetMain, hillsMain } from '../../src/features/map/engine/terrain.ts';
import { VENUE_SPOTS } from '../../src/features/map/engine/venueSpots.ts';

const SIDE = 8;
/** Plots of a neighbourhood on the later islands; the server knows the same numbers (`_land_open`). */
const HOMES = { town: 33, sea: 32, hill: 33 };
const corners = (p, m = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
  const h = SIDE / 2 + m, c = Math.cos(p.ry), s = Math.sin(p.ry);
  return [p.x + c * a * h + s * b * h, p.z + c * b * h - s * a * h];
});
const apart = (a, b) => {
  const [p, q] = [corners(a, 0.25), corners(b, 0.25)];
  for (const r of [a.ry, a.ry + Math.PI / 2, b.ry, b.ry + Math.PI / 2]) {
    const d = [Math.cos(r), -Math.sin(r)];
    const span = (l) => l.map(([x, z]) => x * d[0] + z * d[1]);
    const [u, v] = [span(p), span(q)];
    if (Math.max(...u) < Math.min(...v) || Math.max(...v) < Math.min(...u)) return true;
  }
  return false;
};
function layout(streets, areas, fixed, ok) {
  const lines = streets.map((s) => ({ s, pts: trace(s, 0.8) }));
  const put = [...fixed];
  const out = Object.fromEntries(Object.keys(areas).map((k) => [k, []]));
  const free = (p) => {
    if (!corners(p).every(([x, z]) => ok(x, z)) || put.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 12 && !apart(p, q))) return false;
    const c = Math.cos(p.ry), s = Math.sin(p.ry);
    return lines.every(({ s: st, pts }) => pts.every(([x, z]) => {
      const dx = x - p.x, dz = z - p.z;
      const u = Math.max(0, Math.abs(c * dx - s * dz) - SIDE / 2), v = Math.max(0, Math.abs(s * dx + c * dz) - SIDE / 2);
      return Math.hypot(u, v) > st.wide / 2 + 0.75;
    }));
  };
  for (const { s, pts } of lines) {
    if (!s.plots) continue;
    for (const side of ['left', 'right']) {
      const area = s.plots[side];
      if (!area) continue;
      let gone = 0;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        gone += l;
        if (gone < (s.plots.from ?? 0) || gone > (s.plots.to ?? 1e9)) continue;
        // left of the way it runs, seen from above
        const [nx, nz] = side === 'left' ? [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        const far = s.wide / 2 + 1.1 + SIDE / 2;
        const r = (v, k) => Math.round(v * k) / k;
        const p = { x: r(b[0] + nx * far, 10), z: r(b[1] + nz * far, 10), ry: r(Math.atan2(-nx, -nz), 100) };
        if (free(p)) {
          put.push(p);
          out[area].push(p);
        }
      }
    }
  }
  return out;
}

const old = [];
for (const [x0, z, back] of [[-53, 37, 0], [-53, 49, 1], [-53, 58, 0], [8, 37, 0], [8, 49, 1], [8, 58, 0]]) for (let i = 0; i < 6; i++) old.push({ x: x0 + i * 9, z, ry: back ? 3.14 : 0 });
for (const [z, back] of [[-35, 1], [-47, 0]]) for (let i = 0; i < 5; i++) old.push({ x: 32 + i * 9, z, ry: back ? 3.14 : 0 });
const main = layout(MAIN_STREETS, { d: 1, e: 1, f: 1, g: 1, h: 1 }, old, (x, z) => landMain(x, z) > 6 && wetMain(x, z) < -2.4 && hillsMain(x, z) < 16 && VENUE_SPOTS.every((v) => Math.max(Math.abs(x - v.x), Math.abs(z - v.z)) > v.size));
const more = [0, 1, 2].map((plan) => {
  const got = layout(homesStreets(plan), { g: 1, town: 1, sea: 1 }, [], (x, z) => landHomes(x, z, plan + 2) > 7);
  // whole streets stay together: the town is cut like a cake
  const turn = (p) => Math.atan2(p.z, p.x);
  const cake = (list, parts, each) => {
    const s = [...list].sort((a, b) => turn(a) - turn(b));
    const n = s.length / parts;
    return Array.from({ length: parts }, (_, i) => s.slice(Math.round(i * n), Math.round(i * n) + each));
  };
  console.log('plan', plan, 'hill', got.g.length, 'town', got.town.length, 'sea', got.sea.length);
  const [a, b, c, d] = cake(got.town, 4, HOMES.town);
  const [e, f] = cake(got.sea, 2, HOMES.sea);
  return { a, b, c, d, e, f, g: got.g.slice(0, HOMES.hill) };
});
console.log(Object.fromEntries(Object.entries(main).map(([k, v]) => [k, v.length])));

const row = (l) => `[${l.flatMap((p) => [p.x, p.z, p.ry]).join(', ')}]`;
const table = (o) => `{\n${Object.entries(o).map(([k, l]) => `    ${k}: ${row(l)},`).join('\n')}\n  }`;
if (process.argv.includes('--write')) {
  writeFileSync(
    new URL('../../src/features/map/engine/plotData.ts', import.meta.url),
    `/**
 * Where the plots stand: x, z and turn of every plot, neighbourhood by neighbourhood, on the island's own coordinates. Written by tools/map/plots.mjs and data from then on:
 * the number of a plot is its place in the list, the server sells exactly that, so nothing here may be moved, taken out or put in another order.
 */
export const MAIN_PLOTS: Readonly<Record<string, readonly number[]>> = ${table({ ...Object.fromEntries(['a', 'b', 'c'].map((k, i) => [k, [old.slice(0, 18), old.slice(36), old.slice(18, 36)][i]])), ...main }).replaceAll('\n  }', '\n}').replaceAll('\n    ', '\n  ')};
/** The three plans of the islands of homes. */
export const HOMES_PLOTS: readonly Readonly<Record<string, readonly number[]>>[] = [
  ${more.map(table).join(',\n  ')},
];
`,
  );
}
if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify({ old, main, more, streets: [MAIN_STREETS, ...[0, 1, 2].map(homesStreets)].map((l) => l.map((s) => ({ w: s.wide, p: trace(s, 1.5) }))) }));
