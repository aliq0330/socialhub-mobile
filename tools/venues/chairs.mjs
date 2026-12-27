/**
 * node tools/venues/chairs.mjs [venue ...]: which chairs stand the wrong way round? For every seat: the model that stands at it, where its back is (the part above the
 * cushion, seen from the middle of the model) and the way the person on it looks. A back must be behind the person. Used by `three/__tests__/chairs.test.ts` too.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { parseGlb } from '../../src/features/world/rendering/three/venue/glb.ts';
import { BUILT_IN_LAYOUTS } from '../../src/features/world/engine/layouts/index.ts';

const DIR = new URL('../../assets/venues/', import.meta.url);
const buf = (p) => { const b = readFileSync(new URL(p, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const models = new Map();

/** The way a model's back lies in its own axes ([x, z], scene axes), its strength in metres and its size; null for a thing without a back (a stool). */
export function backOf(id) {
  if (models.has(id)) return models.get(id);
  const f = parseGlb(buf(`models/${id}.glb`));
  let lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of f.meshes[0]) for (let i = 0; i < p.position.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], p.position[i]); hi[a] = Math.max(hi[a], p.position[i]); }
  // by area, so a finely modelled button does not weigh more than a panel
  let x = 0, z = 0, w = 0;
  const from = hi[1] - (hi[1] - lo[1]) * 0.3;
  for (const p of f.meshes[0]) for (let t = 0; t < p.index.length; t += 3) {
    const v = [0, 1, 2].map((k) => { const i = p.index[t + k] * 3; return [p.position[i], p.position[i + 1], p.position[i + 2]]; });
    const y = (v[0][1] + v[1][1] + v[2][1]) / 3;
    if (y < from) continue;
    const a = v[1].map((q, k) => q - v[0][k]), b = v[2].map((q, k) => q - v[0][k]);
    const area = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
    x += area * (v[0][0] + v[1][0] + v[2][0]) / 3; z += area * (v[0][2] + v[1][2] + v[2][2]) / 3; w += area;
  }
  const mid = [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2];
  const back = [x / w - mid[0], z / w - mid[1]];
  const size = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
  const out = { back, strength: Math.hypot(...back) / size, size, height: hi[1] - lo[1] };
  models.set(id, out);
  return out;
}

/** Every seat with a model at it: how far (in turns of the head, 1 = right, -1 = the wrong way round) its back is behind the person. */
/** The layout of a venue, for tests outside the world module. */
export const layoutOf = (venue) => BUILT_IN_LAYOUTS.find((l) => l.venueId === venue);

export function chairsOf(venue) {
  const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === venue);
  const data = parseGlb(buf(`${venue}/scene.glb`)).extras;
  const props = data.props.flatMap((b, batch) => Array.from({ length: b.i.length / 6 }, (_, k) => ({ m: b.m, batch, k, x: b.i[k * 6], y: b.i[k * 6 + 1], z: -b.i[k * 6 + 2], ry: b.i[k * 6 + 3], s: b.i[k * 6 + 4] })));
  return layout.seats.map((s) => {
    const near = props.map((p) => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) })).filter((c) => { const h = backOf(c.p.m).height * c.p.s; return c.d < 0.32 && c.p.y < 1.6 && h > 0.6 && h < 1.5 && backOf(c.p.m).size * c.p.s < 1.3; }).sort((a, b) => a.d - b.d)[0];
    if (!near) return { seat: s.id, model: null };
    const b = backOf(near.p.m);
    const c = Math.cos(near.p.ry), n = Math.sin(near.p.ry);
    const wx = b.back[0] * c + b.back[1] * n, wz = -(-b.back[0] * n + b.back[1] * c);
    const len = Math.hypot(wx, wz) || 1;
    return { seat: s.id, model: near.p.m, batch: near.p.batch, k: near.p.k, strength: b.strength, right: -(wx * Math.sin(s.rot) + wz * Math.cos(s.rot)) / len };
  });
}

if (process.argv[1]?.endsWith('chairs.mjs')) {
  const ids = process.argv.slice(2);
  for (const v of ids.length ? ids : readdirSync(DIR).filter((d) => existsSync(new URL(`${d}/scene.glb`, DIR)) && BUILT_IN_LAYOUTS.some((l) => l.venueId === d))) {
    const by = {};
    for (const c of chairsOf(v)) { const g = (by[c.model] ??= { n: 0, strength: +(c.strength ?? 0).toFixed(3), right: {} }); g.n++; if (c.model) { const r = c.right.toFixed(1); g.right[r] = (g.right[r] ?? 0) + 1; } }
    console.log(v, JSON.stringify(by));
  }
}
