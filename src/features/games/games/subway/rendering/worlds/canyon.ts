import * as T from 'three';

import { solid } from '../material.ts';
import { ball, box, dome, globe, ring, rod, Shape, spike, tube, turned } from '../shape.ts';
import { ease, hills, type GroundRule, type Item, type Land } from '../land.ts';

/** Peri Vadisi: a Cappadocian evening. Fairy chimneys, rock houses, balloons and the stone heads of Nemrut. */
const ROCK = 0xc9825a;
const PALE = 0xf0c394;

export const canyonGround: GroundRule = (g, d, x, z) => {
  const wall = ease(56, 98, d + (hills(x, z, 46) - 0.5) * 46);
  // Steps in the rock: the walls rise in terraces.
  const high = wall * (54 + 48 * hills(x, z, 120));
  const step = 15;
  const terrace = (Math.floor(high / step) + ease(0.32, 0.78, (high / step) % 1)) * step;
  const bed = ease(20, 7, Math.abs(d - 27 - (hills(x, z, 90) - 0.5) * 22));
  const y = g - 20 + terrace + (hills(x, z, 30) - 0.5) * 6 * (1 - bed) - bed * 3.4;
  return { y, color: wall > 0.1 ? ROCK : bed > 0.5 ? 0x6a9a8c : 0xd9a070, mark: bed > 0.35 ? ease(0.35, 0.8, bed) : 0 };
};

export function buildCanyon(land: Land): void {
  const { env } = land;
  land.terrain(['STRATA', 'RIVER'], 250, 9.5);
  const rock = solid(env, ['STRATA']);
  const plainRock = solid(env, []);

  const chimney = (cap: number, houses: boolean): T.BufferGeometry => {
    const g = new Shape();
    g.add(turned([[1.05, 0], [0.86, 0.2], [0.7, 0.45], [0.5, 0.68], [0.36, 0.8], [0.3, 0.84]], 12), [ROCK, PALE], { rough: 0.09, bumps: 4 });
    g.add(turned([[0.3, 0.83], [0.62, 0.85], [0.66, 0.9], [0.3, 1.0], [0.02, 1.08 + cap * 0.04]], 11), [0x7e5346, 0x9b6a56], { rough: 0.05, bumps: 5 });
    if (houses) for (let i = 0; i < 7; i += 1) {
      const a = i * 1.9;
      const y = 0.14 + (i / 7) * 0.5;
      const r = 0.95 - y * 0.62;
      g.add(box(), i % 3 === 0 ? 0xffb54a : 0x3a2420, { at: [Math.cos(a) * r, y, Math.sin(a) * r], turn: [0, -a, 0], size: [0.09, 0.055, 0.1], glow: i % 3 === 0 ? 1.8 : 0.2 });
    }
    return g.build();
  };
  const near = land.spots(120, 15, 64);
  land.spread(chimney(1, true), plainRock, near.filter((_, i) => i % 2 === 0).map((p) => { const h = land.between(15, 40); return land.item(p, [h * 0.24, h, h * 0.24], { sink: 2, lean: 0.1 }); }));
  land.spread(chimney(2, false), plainRock, near.filter((_, i) => i % 2 === 1).map((p) => { const h = land.between(11, 32); return land.item(p, [h * 0.2, h, h * 0.2], { sink: 2, lean: 0.12, tint: 0xffeedd }); }));
  for (const p of near) if (land.roll() < 0.5) land.glows.add([p.p.x, p.p.y + land.between(5, 14), p.p.z], 0xffa040, 6, 0.4);

  const boulder = new Shape().add(ball(2), [0x8e5540, 0xe0a57a], { rough: 0.3, bumps: 2.4, size: [1, 0.76, 1] });
  land.spread(boulder.build(), plainRock, land.spots(80, 9, 60).map((p) => land.item(p, land.between(1, 5))));

  // Poplars and bushes at the river.
  const tree = new Shape().add(rod(0.05, 0.09, 6), 0x5c3a2c, { at: [0, 0.5, 0], size: [1, 1, 1] }).add(ball(2), [0x5d6b2a, 0xc9b04a], { at: [0, 2.7, 0], size: [0.55, 2.3, 0.55], rough: 0.18, bumps: 5 });
  land.spread(tree.build(), plainRock, land.spots(130, 16, 50).map((p) => land.item(p, land.between(1.8, 3.9), { tint: [0xffffff, 0xffd9a0, 0xffb070][Math.floor(land.roll() * 3)] })), true);

  // Natural bridges the road dives under.
  const bridge = new Shape().add(ring(0.24, 9, 24, Math.PI), [ROCK, PALE], { size: [22, 22, 20], rough: 0.12, bumps: 3.4 });
  bridge.add(ball(2), [ROCK, PALE], { at: [-21, 1, 0], size: [8, 13, 8], rough: 0.2 }).add(ball(2), [ROCK, PALE], { at: [22, -2, 1], size: [9, 12, 8], rough: 0.2 });
  land.spread(bridge.build(), rock, [330, 640, 1165, 1430, 1790].map((s, i) => land.on(s, [1, 0.9 + (i % 2) * 0.2, 1.1], 0, -8, (i % 3) * 0.2 - 0.2, true)));

  facades(land, plainRock);
  heads(land, plainRock);
  balloons(land);
  flags(land);

  const birds = new Shape();
  for (let i = 0; i < 12; i += 1) {
    const orbit = [9 + land.roll() * 10, land.roll() * 5, land.roll() * 6.283, 0.55] as const;
    for (const side of [-1, 1]) birds.add(new T.PlaneGeometry(1, 0.3), 0x2a1a1c, { at: [side * 0.5, 0, 0], turn: [Math.PI / 2, 0, side * 0.25] }, orbit);
  }
  land.spread(birds.build(), solid(env, ['ORBIT', 'SWAY'], {}, T.DoubleSide), land.spots(14, 12, 60).map((p) => land.item(p, 1, { y: p.frame.p.y + land.between(14, 34), turn: 0 })), true);
  land.shafts(16, 20, 80, 90, 14, 0xffb060, 0.16, 0.9);
}

/** Churches and houses cut into the rock, lit from inside. */
function facades(land: Land, rock: T.Material): void {
  const g = new Shape().add(box(), [0xb06f4e, PALE], { at: [0, 9, -2], size: [20, 24, 5] });
  for (let i = 0; i < 4; i += 1) g.add(rod(0.55, 0.62, 12), PALE, { at: [(i - 1.5) * 4.4, 5.6, 1.4], size: [1, 9.4, 1] });
  g.add(box(), 0xffd9ab, { at: [0, 10.8, 1.3], size: [16.4, 1.1, 2] });
  g.add(rod(1, 1, 3), PALE, { at: [0, 13, 1.1], turn: [Math.PI / 2, Math.PI / 2, 0], size: [2.8, 1.8, 9.4] });
  for (let i = 0; i < 3; i += 1) {
    const x = (i - 1) * 4.4;
    g.add(box(), 0xff9a3a, { at: [x, 4, 0.55], size: [2, 5.6, 0.2], glow: 1.4 });
    g.add(rod(1, 1, 16), 0xff9a3a, { at: [x, 6.8, 0.55], turn: [Math.PI / 2, 0, 0], size: [1, 0.2, 1], glow: 1.4 });
    g.add(box(), 0xffc45a, { at: [x, 18, 0.55], size: [1.3, 2, 0.2], glow: 1.6 });
  }
  const spots = land.spots(16, 50, 62);
  land.spread(g.build(), rock, spots.map((p) => land.item(p, land.between(1.2, 1.7), { turn: Math.atan2(p.frame.p.x - p.p.x, p.frame.p.z - p.p.z), sink: 3 })));
  for (const p of spots) land.glows.add([p.p.x, p.p.y + 8, p.p.z], 0xff9a3a, 26, 0.5);
}

/** The heads of gods and kings that lie on Mount Nemrut, here as tall as houses. */
function heads(land: Land, rock: T.Material): void {
  const c = [0xa87c62, 0xf3d6b2] as const;
  const g = new Shape()
    .add(globe(18, 14), c, { at: [0, 4.6, 0], size: [2.7, 3.6, 2.9], rough: 0.02 })
    .add(rod(1.7, 2, 14), c, { at: [0, 0.8, 0], size: [1, 2.6, 1] })
    .add(rod(1.35, 2.5, 16), c, { at: [0, 8.9, -0.2], size: [1, 3.6, 1] })
    .add(rod(2.72, 2.72, 18), 0xdcb48e, { at: [0, 7.1, 0], size: [1, 0.8, 1.05] })
    .add(rod(1, 1, 3), c, { at: [0, 4.75, 2.75], turn: [0, Math.PI, 0], size: [0.62, 2, 0.8] })
    .add(box(), 0xc79a78, { at: [0, 5.95, 2.35], size: [3.7, 0.42, 1] })
    .add(globe(10, 8), c, { at: [0, 2.2, 1.5], size: [1.6, 1.8, 1.6] })
    .add(box(), 0x8c604c, { at: [0, 3.1, 2.62], size: [1.5, 0.2, 0.5] });
  for (const side of [-1, 1]) {
    g.add(globe(10, 7), 0xf7dfc0, { at: [side * 1.12, 5.25, 2.32], size: [0.62, 0.36, 0.4] });
    g.add(globe(8, 6), c, { at: [side * 2.72, 4.7, 0.1], size: [0.35, 0.85, 0.6] });
    g.add(rod(0.4, 0.7, 8, 4), c, { at: [side * 2.1, 2.4, 0.6], size: [1, 4.2, 1], rough: 0.1, bumps: 5 });
  }
  const items: Item[] = [];
  for (const [s, side] of [[150, 1], [150, -1], [505, 1], [770, -1], [1290, 1], [1290, -1], [1600, -1], [1880, 1], [1880, -1]] as const) {
    const it = land.on(s, 2.1, side * 19, -13, side * -0.5, true);
    items.push(it);
  }
  land.spread(g.build(), rock, items);
}

function balloons(land: Land): void {
  const sets = [[0xe8413a, 0xfff1d6], [0x2a77d4, 0xffd23f], [0xf39a1f, 0x7a2a86], [0x1fa58a, 0xfff1d6]] as const;
  sets.forEach(([a, b], k) => {
    const orbit = [2.5, 0, k, 0.12] as const;
    const g = new Shape();
    const n = 12;
    for (let i = 0; i < n; i += 1) {
      const slice = new T.SphereGeometry(1, 2, 12, (i / n) * Math.PI * 2, (Math.PI * 2) / n, 0, Math.PI * 0.82);
      g.add(slice, i % 2 ? a : b, { size: [4.6, 5.4, 4.6], glow: 0.28, bend: (p) => { if (p.y < 0) { const t = Math.min(1, -p.y / 5.4); p.x *= 1 - t * 0.35; p.z *= 1 - t * 0.35; } } }, orbit);
    }
    g.add(box(), 0x7a4a26, { at: [0, -7.4, 0], size: [1.5, 1.2, 1.5] }, orbit);
    g.add(spike(6), 0xffc861, { at: [0, -5.3, 0], size: [0.4, 1.3, 0.4], glow: 3 }, orbit);
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const) g.add(rod(0.03, 0.03, 4), 0x4a2a18, { at: [x * 1.2, -5.7, z * 1.2], size: [1, 2.6, 1] }, orbit);
    const items = land.spots(15, 16, 150).map((p) => land.item(p, land.between(1, 2.1), { y: p.frame.p.y + land.between(8, 62), turn: 0 }));
    land.spread(g.build(), solid(land.env, ['ORBIT']), items);
    for (const it of items) land.glows.add(new T.Vector3().setFromMatrixPosition(it.matrix).add(new T.Vector3(0, -7, 0)), 0xffb050, 12, 0.6);
  });
}

/** Strings of small flags over the road. */
function flags(land: Land): void {
  const g = new Shape();
  const colors = [0xe8413a, 0xffd23f, 0x1fa58a, 0x2a77d4, 0xfff1d6];
  const y = (x: number): number => 6.5 + (x / 11) ** 2 * 5;
  for (let i = 0; i < 22; i += 1) {
    const x = (i - 10.5) * 1.02;
    g.add(new T.CircleGeometry(1, 3), colors[i % 5]!, { at: [x, y(x) - 0.5, 0], turn: [0, 0, -Math.PI / 6 - Math.PI / 3], size: [0.5, 0.62, 1], glow: 0.35 });
  }
  g.add(tube([[-11, 11.5, 0], [-5.5, y(5.5), 0], [0, 6.5, 0], [5.5, y(5.5), 0], [11, 11.5, 0]], 0.035, 16, 4), 0x3a221c);
  for (const side of [-1, 1]) g.add(rod(0.16, 0.24, 7), 0x5a3626, { at: [side * 11, 0, 0], size: [1, 24, 1] }).add(globe(8, 6), 0xffb54a, { at: [side * 11, 12.3, 0], size: 0.45, glow: 1.6 });
  const items: Item[] = [];
  for (const from of [60, 420, 700, 1100, 1510]) for (let i = 0; i < 4; i += 1) items.push(land.on(from + i * 18, 1, 0, 0, 0, true));
  land.spread(g.build(), solid(land.env, [], {}, T.DoubleSide), items);
}
void dome;
