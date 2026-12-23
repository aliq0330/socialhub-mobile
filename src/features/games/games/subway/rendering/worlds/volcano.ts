import * as T from 'three';

import { solid } from '../material.ts';
import { ball, box, globe, ring, rod, Shape, spike, tube, turned } from '../shape.ts';
import { ease, hills, type GroundRule, type Item, type Land } from '../land.ts';

/** Ejder Ocağı: a river of fire between columns of black rock, and the bones of a dragon over the road. */
export const volcanoGround: GroundRule = (g, d, x, z) => {
  const river = 1 - ease(15, 27, d + (hills(x, z, 34) - 0.5) * 22);
  const wall = ease(40, 120, d + (hills(x, z, 44) - 0.5) * 36);
  const pool = ease(0.7, 0.8, hills(x + 500, z + 80, 40)) * (1 - wall);
  const hot = Math.max(river, pool);
  const y = g - 19 + (1 - hot) * 7 + wall * (34 + 70 * hills(x, z, 70)) + (hills(x, z, 17) - 0.5) * 7 * (1 - hot);
  return { y, color: wall > 0.3 ? 0x3a2e36 : 0x2a2228, mark: hot > 0.45 ? 1 : hot > 0.02 ? 0.06 + hot * 0.2 : 0.02 };
};
const BASALT = [0x1c181f, 0x5a4c58] as const;
const BONE = [0x8c7460, 0xf6e6c8] as const;

export function buildVolcano(land: Land): void {
  const { env } = land;
  land.terrain(['LAVA'], 240, 9);
  const rock = solid(env, []);
  const hot = solid(env, ['LAVA'], {}, T.DoubleSide);

  // Six-sided columns, broken off at different heights.
  const columns = new Shape();
  for (let i = 0; i < 19; i += 1) {
    const ringNo = i === 0 ? 0 : i < 7 ? 1 : 2;
    const a = (i * (ringNo === 1 ? 60 : 30) * Math.PI) / 180;
    const r = ringNo * 0.5;
    const h = 1 - ringNo * 0.2 - ((i * 7) % 5) * 0.09;
    columns.add(rod(0.285, 0.29, 6), BASALT, { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], turn: [0, Math.PI / 6, 0], size: [1, h, 1] });
  }
  land.spread(columns.build(), rock, land.spots(120, 14, 84).map((p) => { const w = land.between(4, 11); return land.item(p, [w, land.between(12, 46), w], { sink: 3, lean: 0.12 }); }));

  const thorn = new Shape();
  for (let i = 0; i < 6; i += 1) { const a = i * 1.9; const h = i ? 0.5 + (i % 3) * 0.14 : 1; thorn.add(spike(5, 2), [0x120e14, 0x6a5868], { at: [Math.cos(a) * 0.3 * (i ? 1 : 0), h / 2, Math.sin(a) * 0.3 * (i ? 1 : 0)], size: [0.2, h, 0.2], turn: [Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35] }); }
  land.spread(thorn.build(), solid(env, ['FACETS']), land.spots(110, 9, 56).map((p) => { const h = land.between(5, 20); return land.item(p, [h * 0.7, h, h * 0.7], { sink: 1 }); }));

  // Falls of melted rock down the walls.
  const fall = new Shape().add(new T.PlaneGeometry(1, 1, 5, 12), 0xff6a1a, { glow: 1, bend: (p) => { p.z += Math.sin(p.x * 7) * 0.08 + (0.5 - p.y) ** 2 * 0.6; p.x *= 1 + (0.5 - p.y) * 0.5; } });
  const cliff = new Shape().add(rod(0.9, 1.2, 9, 6), BASALT, { at: [0, 0.5, 0], rough: 0.18, bumps: 3 });
  const falls = land.spots(26, 34, 64);
  const stands: Item[] = [];
  const sheets: Item[] = [];
  for (const p of falls) {
    const turn = Math.atan2(p.frame.p.x - p.p.x, p.frame.p.z - p.p.z);
    const h = land.between(34, 56);
    stands.push(land.item(p, [13, h, 9], { sink: 4, turn }));
    const at = p.p.clone();
    p.p.add(new T.Vector3(Math.sin(turn) * 10.4, 0, Math.cos(turn) * 10.4));
    sheets.push(land.item(p, [8, h + 2, 8], { turn, y: p.p.y + h / 2 - 5 }));
    for (const k of [0.1, 0.45, 0.85]) land.glows.add([p.p.x, at.y + h * k, p.p.z], 0xff5a14, 42, 0.5);
  }
  land.spread(cliff.build(), rock, stands);
  land.spread(fall.build(), hot, sheets);

  dragon(land, rock);
  forge(land, rock, hot);

  const cone = new Shape().add(turned([[1.7, 0], [1.1, 0.25], [0.66, 0.55], [0.36, 0.82], [0.24, 0.97], [0.2, 1], [0.16, 0.95]], 26), [0x2c1a1e, 0x4a3038], { rough: 0.05, bumps: 7 });
  for (let i = 0; i < 6; i += 1) { const a = i * 1.05; cone.add(tube([[Math.cos(a) * 0.2, 0.99, Math.sin(a) * 0.2], [Math.cos(a + 0.1) * 0.42, 0.8, Math.sin(a + 0.1) * 0.42], [Math.cos(a - 0.1) * 0.86, 0.45, Math.sin(a - 0.1) * 0.86], [Math.cos(a) * 1.3, 0.18, Math.sin(a) * 1.3]], 0.03, 12, 5), 0xff7a1a, { glow: 2.4 }); }
  const cones = [...land.spots(1, 190, 200, 620, 640), ...land.spots(1, 190, 200, 1500, 1520), ...land.spots(1, 170, 180, 2500, 2520), ...land.spots(1, 190, 200, 80, 100)];
  land.spread(cone.build(), rock, cones.map((p) => land.item(p, [110, 190, 110], { sink: 34 })));
  for (const p of cones) { land.glows.add([p.p.x, p.p.y + 160, p.p.z], 0xff5a14, 190, 0.7); land.glows.add([p.p.x, p.p.y + 185, p.p.z], 0xffc060, 80, 0.8); }
  for (const p of land.spots(90, 2, 20)) land.glows.add([p.p.x, p.p.y + 3, p.p.z], 0xff4a0c, 40, 0.3);
}

/** Ribs like gates, a backbone above them and a skull whose jaws the road runs through. */
function dragon(land: Land, rock: T.Material): void {
  const rib = new Shape();
  for (const side of [-1, 1]) {
    rib.add(tube([[side * 0.6, 15, 0], [side * 8, 14.4, 0.4], [side * 13, 8.5, 0.6], [side * 12.4, 0.5, 0], [side * 8.6, -5.5, -0.8]], 0.62, 22, 8), BONE, { bend: (p) => { const k = ease(15, -5.5, p.y); p.z *= 1 - k * 0.55; } });
    rib.add(spike(7), BONE, { at: [side * 8, -7, -0.9], turn: [Math.PI, 0, side * 0.55], size: [0.42, 3.4, 0.42] });
  }
  rib.add(ball(2), BONE, { at: [0, 15.4, 0], size: [1.7, 1.5, 2.9], rough: 0.15 }).add(spike(6), BONE, { at: [0, 18.4, 0.7], turn: [0.3, 0, 0], size: [0.6, 5.4, 1.1] });
  const items: Item[] = [];
  for (const [from, n] of [[350, 13], [1080, 15], [2090, 12]] as const) for (let i = 0; i < n; i += 1) { const k = Math.sin(((i + 1) / (n + 1)) * Math.PI); items.push(land.on(from + i * 8.6, [0.72 + 0.34 * k, 0.72 + 0.4 * k, 1], 0, -1, 0, true)); }
  land.spread(rib.build(), rock, items);

  // The skull looks at the rider; one rides in between the rows of teeth.
  const skull = new Shape()
    .add(globe(18, 12), BONE, { at: [0, 17, -7], size: [9.4, 6.6, 10.4], rough: 0.12, bumps: 5 })
    .add(globe(16, 10), BONE, { at: [0, 13.8, 5.5], size: [6.6, 4, 11.5], rough: 0.1, bumps: 5 })
    .add(box(), 0xd9c2a0, { at: [0, 17.6, 4], size: [1.5, 1.6, 15] });
  for (const side of [-1, 1]) {
    skull.add(globe(12, 9), 0x120a0c, { at: [side * 5.3, 17.5, 0.8], size: [2.3, 2, 2.3] });
    skull.add(globe(10, 8), 0xffb02e, { at: [side * 5.7, 17.5, 1.9], size: 1.05, glow: 3 });
    skull.add(globe(8, 6), 0x120a0c, { at: [side * 2.2, 15.8, 15.6], size: [0.9, 0.8, 1.1] });
    skull.add(tube([[side * 6, 21, -9], [side * 12, 27, -14], [side * 17, 29, -9], [side * 18.6, 33, -1]], 1.25, 20, 8), BONE, { bend: (p) => { void p; } });
    skull.add(tube([[side * 7, 18, -9], [side * 12.5, 17.5, -15], [side * 16, 21, -19]], 0.8, 12, 7), BONE);
    skull.add(tube([[side * 8.6, 12, -9], [side * 11.6, 2, -5], [side * 10, -3.4, 5], [side * 5.8, -4.2, 14]], 1.4, 20, 8), BONE);
    for (let i = 0; i < 7; i += 1) {
      const z = 15 - i * 3.1;
      const x = side * (3.9 + i * 0.5);
      skull.add(spike(7), 0xfff6e0, { at: [x, 10.2 - (i % 2) * 0.4, z], turn: [Math.PI, 0, 0], size: [0.62, 4 - (i % 3) * 0.8, 0.62] });
      skull.add(spike(7), 0xfff6e0, { at: [side * (6.6 + i * 0.62), -1.2, 13.5 - i * 3], size: [0.55, 3.4 - (i % 2), 0.55] });
    }
  }
  const at = [318, 1232, 2210];
  land.spread(skull.build(), rock, at.map((s) => land.on(s, 1.18, 0, -0.5, 0, true)));
  for (const s of at) for (const x of [-6.8, 6.8]) land.glows.add(new T.Vector3().setFromMatrixPosition(land.on(s - 3, 1, x, 20, 0, true).matrix), 0xffa020, 15, 1.2);
}

/** Watchtowers with bowls of fire, and chains between them. */
function forge(land: Land, rock: T.Material, hot: T.Material): void {
  const tower = new Shape()
    .add(rod(1.7, 2.5, 6), BASALT, { at: [0, -4, 0], size: [1, 24, 1] })
    .add(rod(2.7, 1.6, 6), [0x2a2028, 0x7a6a78], { at: [0, 8.6, 0], size: [1, 1.8, 1] })
    .add(rod(2.2, 1.2, 10, 1, true), 0xd08a3a, { at: [0, 10.6, 0], size: [1, 2, 1] })
    .add(ball(1), 0xffa52a, { at: [0, 11.8, 0], size: [1.7, 1.5, 1.7], glow: 3, rough: 0.3 });
  for (let i = 0; i < 6; i += 1) { const a = i * 1.047; tower.add(spike(4), 0x8a7a88, { at: [Math.cos(a) * 2.7, 10.6, Math.sin(a) * 2.7], turn: [0, -a, -0.35], size: [0.34, 3.6, 0.34] }); }
  for (let i = 0; i < 3; i += 1) tower.add(box(), 0xff7a1a, { at: [0, -2 + i * 3.4, 1.95 - i * 0.12], size: [0.36, 1.6, 0.2], glow: 2.2 });
  const items: Item[] = [];
  for (const s of [60, 150, 540, 640, 960, 1030, 1400, 1500, 1620, 2010, 2380, 2440]) for (const side of [-1, 1]) {
    const it = land.on(s, 1.1, side * 13.5, -2, 0, true);
    items.push(it);
    const p = new T.Vector3(0, 12.4, 0).applyMatrix4(it.matrix);
    land.glows.add(p, 0xff8a24, 26, 0.9);
    land.glows.add(p, 0xffe0a0, 8, 1.4);
  }
  land.spread(tower.build(), rock, items);
  const chain = new Shape();
  for (let i = 0; i < 17; i += 1) { const x = (i - 8) * 1.62; chain.add(ring(0.24, 5, 10), 0x6a5a66, { at: [x, 14 + (x / 13.5) ** 2 * 3.6 - 3.4, 0], turn: [i % 2 ? Math.PI / 2 : 0, 0, Math.PI / 2 + x * 0.04], size: [0.62, 1.05, 0.62] }); }
  land.spread(chain.build(), rock, items.filter((_, i) => i % 2 === 0).map((x) => land.on(x.s, 1, 0, 0, 0, true)));
  void hot;
}
