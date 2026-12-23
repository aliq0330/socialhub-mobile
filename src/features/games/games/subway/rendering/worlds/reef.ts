import * as T from 'three';

import { solid } from '../material.ts';
import { ball, box, dome, globe, ring, rod, Shape, spike, tube, turned } from '../shape.ts';
import { ease, hills, type GroundRule, type Item, type Land } from '../land.ts';

/** Mercan Geçidi: a coral pass under the sea, with an ancient town that sank there. */
const CORALS = [0xff6f61, 0xff9e5e, 0xf25ca2, 0xb76bff, 0xffd166, 0x3ddad7, 0xff5487] as const;

export const reefGround: GroundRule = (g, d, x, z) => {
  const ridge = ease(48, 130, d) * (18 + 46 * hills(x, z, 74));
  const y = g - 14.5 + (hills(x, z, 38) - 0.5) * 9 + (hills(x + 90, z, 13) - 0.5) * 2.6 + ridge;
  const rock = ease(12, 34, y - g + 14.5);
  return { y, color: rock > 0.55 ? 0x4d6f86 : rock > 0.2 ? 0x8aa3a0 : 0xb5a27a };
};

export function buildReef(land: Land): void {
  const { env, roll } = land;
  const pick = (): number => CORALS[Math.floor(roll() * CORALS.length)]!;
  land.terrain(['CAUSTICS', 'SAND']);
  const stone = solid(env, ['CAUSTICS']);

  // Towers of rock covered with corals: what gives the pass its walls.
  const stack = new Shape().add(rod(0.62, 1, 11, 9), [0x35566c, 0x6f8f98], { size: [1, 1, 1], at: [0, 0.5, 0], rough: 0.2, bumps: 3.2 });
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.4;
    const y = 0.22 + (i / 9) * 0.76;
    const r = 0.92 - y * 0.34;
    stack.add(ball(1), CORALS[i % CORALS.length]!, { at: [Math.cos(a) * r, y, Math.sin(a) * r], size: [0.24, 0.045, 0.24], rough: 0.2 });
  }
  const rocks = land.spots(46, 30, 120);
  land.spread(stack.build(), stone, rocks.map((p) => land.item(p, [land.between(5, 13), land.between(24, 62), land.between(5, 13)], { sink: 3, lean: 0.24, tint: 0xf0f6ff })));

  const brain = new Shape().add(ball(2), [0x9d6a55, 0xffffff], { rough: 0.14, bumps: 6, size: [1, 0.74, 1], at: [0, 0.4, 0] });
  land.spread(brain.build(), stone, land.spots(90, 11, 70).map((p) => land.item(p, land.between(1.4, 5.2), { tint: pick() })));

  // Branches with bright tips.
  const branch = new Shape();
  for (let i = 0; i < 11; i += 1) {
    const a = i * 2.399;
    const out = 0.35 + (i % 4) * 0.2;
    const h = 0.75 + ((i * 7) % 5) * 0.13;
    branch.add(tube([[0, 0, 0], [Math.cos(a) * out * 0.5, h * 0.42, Math.sin(a) * out * 0.5], [Math.cos(a) * out, h, Math.sin(a) * out]], 0.07, 4, 4), [0x8f7480, 0xffffff]);
    branch.add(globe(5, 3), 0xffffff, { at: [Math.cos(a) * out, h, Math.sin(a) * out], size: 0.09, glow: 0.7 });
  }
  land.spread(branch.build(), stone, land.spots(100, 9, 62).map((p) => land.item(p, land.between(2.6, 8), { tint: pick(), sink: 0.4 })));

  const table = new Shape().add(turned([[0.12, 0], [0.09, 0.5], [0.3, 0.72], [1, 0.86], [1.04, 0.92], [0.2, 0.94], [0, 0.95]], 13), [0x6a5560, 0xffffff], { rough: 0.07, bumps: 5 });
  land.spread(table.build(), stone, land.spots(64, 12, 80).map((p) => land.item(p, [land.between(3, 8), land.between(3, 9), land.between(3, 8)], { tint: pick(), lean: 0.3 })));

  // Tube sponges: glowing throats.
  const sponge = new Shape();
  for (let i = 0; i < 7; i += 1) {
    const a = i * 2.1;
    const r = i ? 0.42 : 0;
    const h = 0.6 + ((i * 3) % 7) * 0.12;
    sponge.add(rod(0.2, 0.13, 9, 1, true), [0x7a5a90, 0xffffff], { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], size: [1, h, 1] });
    sponge.add(rod(0.17, 0.17, 9), 0xffe9a0, { at: [Math.cos(a) * r, h - 0.04, Math.sin(a) * r], size: [1, 0.03, 1], glow: 1.6 });
  }
  const sponges = land.spots(56, 10, 52);
  land.spread(sponge.build(), solid(env, ['CAUSTICS'], {}, T.DoubleSide), sponges.map((p) => land.item(p, land.between(3, 7), { tint: pick() })));
  for (const p of sponges) land.glows.add([p.p.x, p.p.y + 5, p.p.z], 0xffd98a, 9, 0.35);

  // Kelp that moves with the water.
  const kelp = new Shape();
  for (let k = 0; k < 3; k += 1) {
    const x = (k - 1) * 0.55;
    kelp.add(new T.PlaneGeometry(0.16, 15, 1, 9), [0x1d5a35, 0x9ac94a], { at: [x, 7.5 - k, k * 0.3 - 0.3], turn: [0, k * 1.1, 0] });
    for (let i = 0; i < 9; i += 1) kelp.add(new T.CircleGeometry(1, 4), 0x7fb23e, { at: [x + (i % 2 ? 0.5 : -0.5), 1.4 + i * 1.42 - k * 0.6, k * 0.3 - 0.3], size: [0.62, 0.2, 1], turn: [0, k * 1.1, i % 2 ? 0.7 : -0.7] });
  }
  const leaves = land.spots(110, 10, 50).map((p) => land.item(p, [1.3, land.between(0.7, 1.7), 1.3], { sink: 0.5 }));
  land.spread(kelp.build(), solid(env, ['SWAY'], {}, T.DoubleSide), leaves, true);

  ruins(land, stone);
  arches(land, stone);
  life(land);
  land.shafts(46, 12, 90, 120, 9, 0x9ff4ff, 0.34);
}

/** Columns, a temple front and jars of a town that went down long ago. */
function ruins(land: Land, stone: T.Material): void {
  const marble = [0x9db7b4, 0xf0ead6] as const;
  const column = new Shape()
    .add(rod(0.42, 0.5, 12, 1), marble, { at: [0, 4, 0], size: [1, 7.4, 1] })
    .add(box(), 0xe8e2cc, { at: [0, 0.2, 0], size: [1.5, 0.4, 1.5] })
    .add(rod(0.72, 0.46, 14), 0xf2ecd8, { at: [0, 7.85, 0], size: [1, 0.4, 1] })
    .add(box(), 0xe8e2cc, { at: [0, 8.2, 0], size: [1.5, 0.35, 1.5] })
    .add(ball(1), 0xf25ca2, { at: [0.35, 2.2, 0.3], size: 0.35, rough: 0.3 })
    .add(ball(1), 0x3ddad7, { at: [-0.4, 5.4, 0.2], size: 0.28, rough: 0.3 });
  const items: Item[] = [];
  for (const [from, to] of [[300, 460], [980, 1180]] as const) for (let s = from; s < to; s += 20) for (const side of [-1, 1]) {
    const it = land.on(s, 1.55, side * 9.6, -7.5, 0, true);
    items.push(it);
  }
  for (const p of land.spots(18, 20, 50)) items.push(land.item(p, 1.7, { lean: 1.1 }));
  land.spread(column.build(), stone, items);

  const front = new Shape();
  for (let i = 0; i < 6; i += 1) front.add(rod(0.42, 0.5, 12), marble, { at: [(i - 2.5) * 2.4, 4.4, 0], size: [1, 7.6, 1] });
  for (let i = 0; i < 3; i += 1) front.add(box(), 0xd6d2bd, { at: [0, 0.6 - i * 0.4, 0], size: [15.5 + i, 0.4, 5 + i] });
  front.add(box(), 0xece5cf, { at: [0, 8.7, 0], size: [15, 1, 4] });
  front.add(rod(1, 1, 3), 0xf4eedb, { at: [0, 10.3, 0], turn: [Math.PI / 2, Math.PI / 2, 0], size: [2.6, 3.6, 8.6] });
  front.add(ring(0.12, 6, 20), 0xffd66b, { at: [0, 10.1, 1.95], size: 0.8, glow: 1.2 });
  land.spread(front.build(), stone, land.spots(9, 30, 52).map((p) => land.item(p, 2.1, { turn: Math.atan2(p.frame.p.x - p.p.x, p.frame.p.z - p.p.z), lean: 0.16, sink: 2 })));
}

/** Gates of rock and coral that the road goes through. */
function arches(land: Land, stone: T.Material): void {
  const gate = new Shape().add(ring(0.2, 9, 26, Math.PI), [0x2f5268, 0x7e9aa0], { size: [15, 17, 13], rough: 0.09, bumps: 5 });
  for (let i = 0; i < 26; i += 1) {
    const a = 0.12 + (i / 25) * (Math.PI - 0.24);
    const k = i % 3 === 0 ? 1.8 : 1.1;
    gate.add(ball(1), CORALS[(i * 3) % CORALS.length]!, { at: [Math.cos(a) * 12.4, Math.sin(a) * 14.4, (i % 5) - 2], size: [k, k * 0.8, k], rough: 0.25, bumps: 4, glow: i % 4 === 0 ? 0.35 : 0 });
  }
  const at = [210, 560, 742, 905, 1290, 1420, 1600];
  land.spread(gate.build(), stone, at.map((s, i) => land.on(s, [1.05, 1 + (i % 3) * 0.12, 1.3], 0, -4.5, 0, true)));
  for (const s of at) for (const x of [-9, 0, 9]) land.glows.add(new T.Vector3().setFromMatrixPosition(land.on(s, 1, x, x ? 5 : 11).matrix), x ? 0xff7fb6 : 0x8ffcff, 8, 0.5);
}

/** Fish, jellyfish, mantas and one whale. */
function life(land: Land): void {
  const { env } = land;
  const school = (paint: readonly [number, number], n: number, wide: number, long: number): T.BufferGeometry => {
    const g = new Shape();
    for (let i = 0; i < n; i += 1) {
      const orbit = [wide * (0.55 + 0.45 * land.roll()), (land.roll() - 0.5) * wide * 0.6, land.roll() * 6.283, 0.34 + land.roll() * 0.1] as const;
      const o = { size: [long * 0.13, long * 0.24, long * 0.5] as const, turn: [0, Math.PI / 2, 0] as const };
      g.add(globe(5, 4), paint, { ...o, size: [long * 0.5, long * 0.24, long * 0.12], turn: [0, 0, 0] }, orbit);
      g.add(spike(3), paint[1], { at: [long * 0.62, 0, 0], turn: [0, 0, Math.PI / 2], size: [long * 0.24, long * 0.36, 0.03] }, orbit);
    }
    return g.build();
  };
  const fish = solid(env, ['ORBIT', 'SWAY'], {}, T.DoubleSide);
  for (const [paint, n, wide, long, count, dMin, dMax] of [
    [[0xffb03a, 0xfff0c0], 20, 7, 0.9, 20, 9, 36], [[0x3f7bff, 0xbfe8ff], 24, 10, 0.6, 16, 10, 44], [[0xff4f7a, 0xffd0dc], 14, 5, 1.2, 14, 8, 30],
  ] as const) {
    land.spread(school(paint, n, wide, long), fish, land.spots(count, dMin, dMax).map((p) => land.item(p, 1, { y: p.frame.p.y + land.between(-6, 9), turn: 0 })), true);
  }

  const jelly = new Shape().add(dome(16, 7), [0xff8fd8, 0xfff0ff], { glow: 0.55 });
  jelly.add(globe(8, 6), 0xffd0f4, { at: [0, 0.3, 0], size: 0.36, glow: 1.6 });
  for (let i = 0; i < 9; i += 1) {
    const a = i * 0.698;
    jelly.add(tube([[Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72], [Math.cos(a + 0.4) * 0.6, -1.3, Math.sin(a + 0.4) * 0.6], [Math.cos(a) * 0.7, -2.5 - (i % 3) * 0.6, Math.sin(a) * 0.7]], 0.035, 7, 4), 0xffb8ea, { glow: 0.9 });
  }
  const jellies = land.spots(52, 9, 46);
  const items = jellies.map((p, i) => land.item(p, land.between(1.2, 3.4), { y: p.frame.p.y + land.between(-4, 15), tint: [0xffffff, 0x9fd8ff, 0xffd8a0][i % 3], lean: 0.5 }));
  land.spread(jelly.build(), solid(env, ['PULSE', 'GLASS'], {}, T.DoubleSide), items);
  for (const it of items) land.glows.add(new T.Vector3().setFromMatrixPosition(it.matrix), 0xff9fe4, 11, 0.4);

  // A manta: a flat body with wings that beat (SWAY bends it by its width).
  const manta = new Shape();
  const wing = new T.PlaneGeometry(2, 1, 14, 5);
  for (const under of [0, 1]) manta.add(wing, under ? 0xe8f6ff : 0x1c4460, { turn: [Math.PI / 2, 0, 0], bend: (p) => { const w = 1 - Math.abs(p.x) ** 1.4; p.z = p.z * (0.14 + w * 0.9) + Math.abs(p.x) * 0.42; p.y = (under ? -0.1 : 0.12) * w * (1 - Math.abs(p.z)); p.x *= 1.5; } }, [46, 0, 0, 0.16]);
  manta.add(rod(0.01, 0.03, 5), 0x1c4460, { at: [0, 0, 1.1], turn: [Math.PI / 2, 0, 0], size: [1, 1.6, 1] }, [46, 0, 0, 0.16]);
  land.spread(manta.build(), fish, [250, 700, 1120, 1530].map((s, i) => { const f = land.on(s, 1, 0, 0, 0, true); const m = new T.Matrix4().makeScale(5, 5, 5); m.setPosition(new T.Vector3().setFromMatrixPosition(f.matrix).add(new T.Vector3(i % 2 ? 130 : -130, 90, 0).multiplyScalar(0.2).setY(20))); m.elements[0] = 5; return { s, matrix: m }; }));

  const whale = new Shape();
  const orbit = [70, 0, 0, -0.075] as const;
  whale.add(globe(18, 12), [0xcfe4ea, 0x27536e], { size: [9, 2.5, 2.7], bend: (p) => { const k = ease(-9, 9, p.x); p.y = p.y * (0.25 + 0.95 * (1 - k * 0.85)) + k * 0.7; p.z *= 0.24 + 0.86 * (1 - k * 0.9); } }, orbit);
  for (const side of [-1, 1]) {
    whale.add(globe(8, 5), 0x27536e, { at: [-3, -1.2, side * 3.2], size: [1.1, 0.16, 2.6], turn: [side * 0.4, side * 0.5, 0] }, orbit);
    whale.add(globe(8, 5), 0x27536e, { at: [9.3, 0.8, side * 1.5], size: [1, 0.16, 1.9], turn: [0, side * -0.55, 0] }, orbit);
  }
  land.spread(whale.build(), solid(env, ['ORBIT', 'CAUSTICS']), [470, 1330].map((s) => { const m = new T.Matrix4().setPosition(new T.Vector3().setFromMatrixPosition(land.on(s, 1).matrix).add(new T.Vector3(0, 24, 0))); return { s, matrix: m.scale(new T.Vector3(1.7, 1.7, 1.7)) }; }));
}
