import * as T from 'three';

import { solid } from '../material.ts';
import { ball, box, globe, ring, rod, Shape, spike, tube, turned } from '../shape.ts';
import { ease, hills, type GroundRule, type Item, type Land } from '../land.ts';
import { frame } from '../path.ts';

/** Kutup Işığı: a night of northern lights over ice towers, caves and a palace nobody lives in. */
export const glacierGround: GroundRule = (g, d, x, z) => {
  const wall = ease(44, 150, d + (hills(x, z, 52) - 0.5) * 34);
  const peak = Math.abs(hills(x, z, 58) - 0.5) * 2;
  const lake = ease(0.52, 0.68, hills(x + 300, z, 100)) * (1 - ease(26, 46, d));
  const y = g - 18 + wall * (40 + 92 * (1 - peak)) + (hills(x, z, 21) - 0.5) * 7 * (1 - lake) - lake * 3;
  return { y, color: lake > 0.5 ? 0x2a7fb4 : wall > 0.25 ? 0x4f79a8 : 0xa9cdea, mark: lake > 0.3 ? 0.7 : 0 };
};

export function buildGlacier(land: Land): void {
  const { env } = land;
  land.terrain(['SNOW', 'RIVER'], 240, 10);
  const ice = solid(env, ['ICE', 'FACETS', 'CAUSTICS']);
  const snow = solid(env, ['SNOW']);

  const cluster = new Shape();
  for (let i = 0; i < 7; i += 1) {
    const a = i * 2.2;
    const r = i ? 0.55 : 0;
    const h = i ? 0.42 + ((i * 5) % 7) * 0.075 : 1;
    const w = i ? 0.2 : 0.3;
    cluster.add(rod(w * 0.78, w, 6), [0x2b7ab8, 0xbdf1ff], { at: [Math.cos(a) * r, h * 0.36, Math.sin(a) * r], size: [1, h * 0.72, 1], turn: [Math.sin(a) * r * 0.5, i, -Math.cos(a) * r * 0.5] });
    cluster.add(spike(6), [0x8fdcff, 0xf4ffff], { at: [Math.cos(a) * r * 1.36, h * 0.83, Math.sin(a) * r * 1.36], size: [w * 0.78, h * 0.3, w * 0.78], turn: [Math.sin(a) * r * 0.5, i, -Math.cos(a) * r * 0.5] });
  }
  const big = land.spots(96, 14, 92);
  land.spread(cluster.build(), ice, big.map((p) => { const h = land.between(8, 38); return land.item(p, [h * 0.36, h, h * 0.36], { sink: 1.5, lean: 0.3 }); }));

  // Crystals with light inside.
  const crystal = new Shape();
  for (let i = 0; i < 5; i += 1) { const a = i * 1.3; const h = 1.1 + ((i * 3) % 5) * 0.4; crystal.add(spike(5), [0x6a5cff, 0xffffff], { at: [Math.cos(a) * 0.35, h / 2, Math.sin(a) * 0.35], size: [0.28, h, 0.28], turn: [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4], glow: 0.95 }); }
  const hues = [0x74ffc4, 0xff7ae0, 0x7ad0ff];
  const stones = land.spots(110, 8, 48);
  land.spread(crystal.build(), ice, stones.map((p, i) => land.item(p, land.between(1.6, 5), { tint: hues[i % 3] })));
  stones.forEach((p, i) => land.glows.add([p.p.x, p.p.y + 3, p.p.z], hues[i % 3]!, 13, 0.55));

  const pine = new Shape().add(rod(0.08, 0.12, 6), 0x4a3a36, { at: [0, 0.4, 0], size: [1, 0.8, 1] });
  for (let i = 0; i < 4; i += 1) pine.add(spike(9, 2), [0x1f5a5c, 0x3c8a80], { at: [0, 1 + i * 0.62, 0], size: [0.95 - i * 0.2, 1.05, 0.95 - i * 0.2] });
  land.spread(pine.build(), snow, land.spots(170, 13, 80).map((p) => land.item(p, land.between(2.4, 6))), true);

  const arch = new Shape().add(ring(0.17, 8, 22, Math.PI), [0x2f7fbe, 0xcdf6ff], { size: [17, 18, 15], rough: 0.1, bumps: 4 });
  for (let i = 0; i < 17; i += 1) { const a = 0.3 + (i / 16) * 2.54; const l = 1.4 + ((i * 7) % 5) * 0.75; arch.add(spike(5), [0xf4ffff, 0x7fd0ff], { at: [Math.cos(a) * 14.2, Math.sin(a) * 15.2 - l / 2, (i % 3) - 1], turn: [Math.PI, 0, 0], size: [0.34, l, 0.34] }); }
  land.spread(arch.build(), ice, [130, 560, 905, 1330, 1560, 1930, 2210].map((s, i) => land.on(s, [1, 0.95 + (i % 3) * 0.12, 1], 0, -5, 0, true)));

  caves(land, ice);
  palace(land, ice);

  // Stones of ice that hang in the air and turn.
  const float = new Shape().add(new T.OctahedronGeometry(1, 0), [0x4aa8e8, 0xe8ffff], { size: [1, 1.8, 1], glow: 0.2 }, [3, 0, 0, 0.25]);
  float.add(new T.OctahedronGeometry(1, 0), 0x74ffc4, { size: [0.35, 0.7, 0.35], glow: 1.4 }, [6.5, 1, 2, -0.4]);
  land.spread(float.build(), solid(env, ['ICE', 'ORBIT']), land.spots(44, 10, 46).map((p) => land.item(p, land.between(1, 2.8), { y: p.frame.p.y + land.between(3, 20), turn: 0 })), true);
}

/** Tubes of blue ice around the road, open here and there to the sky. */
function caves(land: Land, ice: T.Material): void {
  const inside = solid(land.env, ['ICE', 'FACETS', 'CAUSTICS'], {}, T.DoubleSide);
  for (const [from, to] of [[250, 420], [1040, 1210], [1990, 2130]] as const) {
    const pos: number[] = [];
    const tint: number[] = [];
    const index: number[] = [];
    const N = 15;
    const rings = Math.round((to - from) / 7);
    const f = frame();
    const color = new T.Color();
    for (let i = 0; i <= rings; i += 1) {
      const s = from + (i / rings) * (to - from);
      land.road.at(s, f);
      const mouth = Math.min(i, rings - i);
      for (let j = 0; j < N; j += 1) {
        const a = -0.62 + (j / (N - 1)) * (Math.PI + 1.24);
        const r = 13.5 + hills(i * 9 + 7, j * 9 + from, 14) * 6 + (mouth < 2 ? (2 - mouth) * 3.5 : 0) + (i % 2 ? 1.1 : 0);
        const p = f.p.clone().addScaledVector(f.r, Math.cos(a) * r * 0.98).addScaledVector(f.u, Math.sin(a) * r * 0.92 - 1);
        pos.push(p.x, p.y, p.z);
        color.set(0x2a78ba).lerp(new T.Color(0x9fe6ff), hills(i * 5, j * 5 + 40, 6));
        const seam = hills(i * 3 + 60, j * 3, 5) > 0.72;
        tint.push(seam ? 0.35 : color.r, seam ? 1.4 : color.g, seam ? 1.2 : color.b, seam ? 0.7 : 0.05);
      }
    }
    for (let i = 0; i < rings; i += 1) for (let j = 0; j < N - 1; j += 1) {
      // A window now and then, high up.
      if (j > 4 && j < 10 && i > 1 && i < rings - 2 && hills(i * 13, j * 13 + from, 22) > 0.66) continue;
      const o = i * N + j;
      index.push(o, o + 1, o + N, o + N, o + 1, o + N + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('tint', new T.Float32BufferAttribute(tint, 4));
    g.setIndex(index);
    g.computeVertexNormals();
    land.show(new T.Mesh(g, inside), from, to);
    const icicle = new Shape().add(spike(5), [0xf4ffff, 0x6fc4f4], { turn: [Math.PI, 0, 0], at: [0, -0.5, 0] });
    const items: Item[] = [];
    for (let s = from + 8; s < to; s += 4.5) items.push(land.on(s, [0.5, land.between(2, 5.4), 0.5], land.between(-8, 8), land.between(11.5, 13), 0, true));
    land.spread(icicle.build(), ice, items);
    for (let s = from; s < to; s += 17) for (const side of [-1, 1]) land.glows.add(new T.Vector3().setFromMatrixPosition(land.on(s, 1, side * 9.5, 2).matrix), side > 0 ? 0x74ffc4 : 0x8a7aff, 12, 0.6);
  }
}

/** Towers with pointed roofs at the end of a frozen valley. */
function palace(land: Land, ice: T.Material): void {
  const g = new Shape();
  const tower = (x: number, z: number, r: number, h: number): void => {
    g.add(rod(r * 0.86, r, 8), [0x2f6fae, 0xc4f2ff], { at: [x, h / 2, z], size: [1, h, 1] });
    g.add(rod(r * 1.18, r * 0.86, 8), 0xe4fbff, { at: [x, h + r * 0.2, z], size: [1, r * 0.5, 1] });
    g.add(spike(8), [0x6a8cff, 0xffffff], { at: [x, h + r * 2.4, z], size: [r * 1.1, r * 4, r * 1.1], glow: 0.18 });
    for (let i = 0; i < 6; i += 1) { const a = i * 1.047; g.add(box(), 0x9dffe0, { at: [x + Math.cos(a) * r * 0.92, h * (0.35 + (i % 3) * 0.18), z + Math.sin(a) * r * 0.92], turn: [0, -a, 0], size: [0.3, r * 0.55, r * 0.22], glow: 1.8 }); }
  };
  tower(0, 0, 6, 46);
  for (const [x, z, r, h] of [[-12, 3, 4, 32], [12, 3, 4, 34], [-22, 8, 3.2, 22], [23, 8, 3.2, 24], [-7, 11, 2.4, 19], [7, 11, 2.4, 19]] as const) tower(x, z, r, h);
  g.add(box(), [0x2f6fae, 0xbfeeff], { at: [0, 7, 4], size: [46, 14, 7] });
  g.add(turned([[3.2, 0], [3.2, 6], [2.2, 8.4], [0.05, 10]], 10), 0x9dffe0, { at: [0, 0, 7.2], size: [1, 1, 0.3], glow: 1.2 });
  const spots = [...land.spots(1, 60, 64, 470, 480), ...land.spots(1, 60, 64, 1475, 1485), ...land.spots(1, 60, 64, 2280, 2290)];
  land.spread(g.build(), ice, spots.map((p) => land.item(p, 1.25, { sink: 6, turn: Math.atan2(p.frame.p.x - p.p.x, p.frame.p.z - p.p.z) })));
  for (const p of spots) land.glows.add([p.p.x, p.p.y + 30, p.p.z], 0x9dffe0, 90, 0.4);
}
void ball; void globe; void tube;
