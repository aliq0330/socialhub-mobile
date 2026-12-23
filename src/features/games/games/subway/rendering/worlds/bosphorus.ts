import * as T from 'three';

import { Glows, solid } from '../material.ts';
import { ball, box, dome, globe, ring, rod, Shape, spike, tube, turned } from '../shape.ts';
import { ease, hills, type GroundRule, type Item, type Land } from '../land.ts';

/** Neon Boğaz: Istanbul in the rain, some night in the future. The sea lies at height 0. */
export const bosphorusGround: GroundRule = (g, d, x, z) => {
  const bank = ease(84, 150, d + (hills(x, z, 60) - 0.5) * 30);
  return { y: -7 + bank * (10 + 34 * hills(x, z, 110)), color: bank > 0.4 ? 0x1d1f3e : 0x141528 };
};

export function buildBosphorus(land: Land): { sea: T.Mesh } {
  const { env } = land;
  land.terrain([], 260, 12);
  const plain = solid(env, []);
  const lit = solid(env, ['WINDOWS']);

  // Houses and towers on both banks.
  const block = (k: number): T.BufferGeometry => {
    const g = new Shape();
    g.add(box(), [0x14162e, 0x2a2c56], { at: [0, 0.5, 0], size: [1, 1, 1] });
    if (k === 0) g.add(box(), 0xff48c8, { at: [0, 1.004, 0], size: [1.02, 0.012, 1.02], glow: 1.8 });
    if (k === 1) {
      g.add(box(), [0x14162e, 0x2f3470], { at: [0, 1.12, 0], size: [0.62, 0.26, 0.62] });
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) g.add(box(), 0x28e4ff, { at: [x, 0.5, z], size: [0.025, 1, 0.025], glow: 1.8 });
      g.add(rod(0.01, 0.02, 5), 0x9aa0d0, { at: [0, 1.42, 0], size: [1, 0.4, 1] });
    }
    if (k === 2) {
      g.add(rod(0.56, 0.62, 12), [0x1b1d3c, 0x3a3f84], { at: [0, 0.62, 0], size: [0.8, 1.24, 0.8] });
      for (let i = 0; i < 4; i += 1) g.add(ring(0.018, 4, 18), 0xffb84a, { at: [0, 0.4 + i * 0.26, 0], turn: [Math.PI / 2, 0, 0], size: 0.5, glow: 2 });
    }
    return g.build();
  };
  for (let k = 0; k < 3; k += 1) {
    const items = land.spots(k === 0 ? 210 : 72, 98, k === 0 ? 170 : 215).map((p) => {
      const wide = land.between(9, 20);
      const high = k === 0 ? land.between(14, 44) : land.between(60, 150);
      return land.item(p, [wide, high, wide * land.between(0.8, 1.3)], { sink: 5, tint: [0xffffff, 0xd8c8ff, 0xb8e0ff][Math.floor(land.roll() * 3)] });
    });
    land.spread(block(k), lit, items);
    if (k) for (const it of items) { const p = new T.Vector3(0, 1.6, 0).applyMatrix4(it.matrix); land.glows.add(p, k === 1 ? 0xff3355 : 0xffb84a, 14, 0.8); }
  }

  mosques(land, plain);
  towers(land, lit, plain);
  greatBridge(land, plain);
  ridden(land, plain);
  signs(land);
  boats(land, lit);

  const beams = land.spots(12, 105, 190).map((p) => p);
  void beams;
  land.shafts(22, 96, 180, 190, 11, 0x6a7cff, 0.3, 0.8);

  const geo = new T.PlaneGeometry(2400, 2400, 1, 1).rotateX(-Math.PI / 2);
  const tint = new Float32Array(16);
  for (let i = 0; i < 4; i += 1) tint.set([0.03, 0.05, 0.16, 1], i * 4);
  geo.setAttribute('tint', new T.BufferAttribute(tint, 4));
  const sea = new T.Mesh(geo, solid(env, ['RIVER']));
  sea.frustumCulled = false;
  const paint = (sea.material as T.ShaderMaterial);
  // The lights of the town stand in the water as long coloured streaks.
  paint.fragmentShader = paint.fragmentShader.replace('o=mix(o,water,smoothstep(.3,.6,glow));', `
  float turn=atan(v.x,v.z);float wave=texture2D(noise,vP.xz*vec2(.02,.055)+vec2(0.,time*.05)).r;
  float col=texture2D(noise,vec2(turn*2.6+wave*.05,.31)).r*texture2D(noise,vec2(turn*7.3+wave*.03,.83)).a;
  vec3 hue=mix(vec3(1.7,.32,1.25),vec3(.2,1.15,1.7),smoothstep(.42,.6,texture2D(noise,vec2(turn*1.7,.55)).r));hue=mix(hue,vec3(1.8,1.05,.4),step(.52,texture2D(noise,vec2(turn*4.1,.12)).a));
  water+=hue*smoothstep(.24,.42,col)*smoothstep(.36,.62,wave)*smoothstep(700.,60.,length(vP-cameraPosition))*.75;
  o=water;`);
  return { sea };
}

const STONE = [0x3a3a66, 0xb8a8d8] as const;
/** Domes and thin towers, lit from below. */
function mosques(land: Land, plain: T.Material): void {
  const g = new Shape();
  g.add(box(), STONE, { at: [0, 4, 0], size: [20, 8, 20], glow: 0.12 });
  g.add(rod(7.4, 7.6, 20), STONE, { at: [0, 9.4, 0], size: [1, 3, 1], glow: 0.15 });
  g.add(dome(20, 8), [0x9c86d8, 0x4a4a92], { at: [0, 10.8, 0], size: [7.4, 6.4, 7.4], glow: 0.1 });
  for (const [x, z] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) g.add(dome(14, 6), [0x8f7cd0, 0x44448a], { at: [x * 8, 8, z * 8], size: [4.6, 4, 4.6], glow: 0.1 });
  for (let i = 0; i < 16; i += 1) { const a = (i / 16) * 6.283; g.add(box(), 0xffc46a, { at: [Math.cos(a) * 7.55, 9.5, Math.sin(a) * 7.55], turn: [0, -a, 0], size: [0.12, 1.7, 0.8], glow: 1.8 }); }
  for (let i = 0; i < 5; i += 1) for (const z of [-10.05, 10.05]) g.add(box(), 0xffb050, { at: [(i - 2) * 3.7, 3.6, z], size: [1.4, 3.6, 0.1], glow: 1.4 });
  g.add(rod(0.06, 0.12, 6), 0xffd98a, { at: [0, 18, 0], size: [1, 2, 1], glow: 1.4 });
  for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]] as const) {
    g.add(rod(0.72, 0.95, 12), [0x6a6090, 0xd8c8f0], { at: [x, 14, z], size: [1, 28, 1], glow: 0.16 });
    for (const y of [16, 23]) g.add(rod(1.35, 0.95, 12), 0xffd08a, { at: [x, y, z], size: [1, 0.8, 1], glow: 1.1 });
    g.add(spike(12), 0x6a5cc0, { at: [x, 30.6, z], size: [0.86, 5.4, 0.86] });
  }
  const spots = land.spots(9, 96, 122);
  land.spread(g.build(), plain, spots.map((p) => land.item(p, land.between(1.2, 1.7), { sink: 2 })));
  for (const p of spots) land.glows.add([p.p.x, p.p.y + 18, p.p.z], 0xffb866, 70, 0.4);
}

/** The Galata Tower on the bank and the Maiden's Tower in the sea. */
function towers(land: Land, lit: T.Material, plain: T.Material): void {
  const galata = new Shape()
    .add(rod(7.4, 8.2, 22), [0x4a4068, 0xc0a8c8], { at: [0, 17, 0], size: [1, 34, 1], glow: 0.1 })
    .add(rod(8.6, 7.6, 22), 0xffc070, { at: [0, 35, 0], size: [1, 1.4, 1], glow: 1.2 })
    .add(rod(6.8, 7, 22), STONE, { at: [0, 38.5, 0], size: [1, 6, 1] })
    .add(rod(7.9, 7.2, 22), 0xffc070, { at: [0, 42, 0], size: [1, 1, 1], glow: 1.2 })
    .add(spike(22), [0x7a6cff, 0x3a2c8a], { at: [0, 50, 0], size: [7.8, 15, 7.8], glow: 0.25 })
    .add(rod(0.12, 0.2, 6), 0xffe0a0, { at: [0, 59.4, 0], size: [1, 4, 1], glow: 1.6 });
  for (let r = 0; r < 4; r += 1) for (let i = 0; i < 10; i += 1) { const a = (i / 10) * 6.283 + r; galata.add(box(), 0xffb050, { at: [Math.cos(a) * 7.8, 8 + r * 7, Math.sin(a) * 7.8], turn: [0, -a, 0], size: [0.5, 2.2, 0.9], glow: 1.5 }); }
  land.spread(galata.build(), plain, [land.item(land.spots(1, 92, 98, 380, 400)[0]!, 1.35, { sink: 3 }), land.item(land.spots(1, 92, 98, 1580, 1600)[0]!, 1.35, { sink: 3 })]);
  const maiden = new Shape()
    .add(ball(2), 0x2a2a48, { size: [13, 2.6, 10], rough: 0.2 })
    .add(box(), STONE, { at: [0, 4, 0], size: [13, 4.4, 7.4], glow: 0.18 })
    .add(box(), STONE, { at: [-1, 9.6, 0], size: [5.4, 8, 5.4], glow: 0.2 })
    .add(rod(3.2, 3.2, 14), 0xffc070, { at: [-1, 14, 0], size: [1, 1, 1], glow: 1.2 })
    .add(rod(2.3, 2.4, 14), STONE, { at: [-1, 16, 0], size: [1, 3.4, 1], glow: 0.2 })
    .add(dome(14, 6), 0x6c5cd8, { at: [-1, 17.6, 0], size: [2.6, 2.6, 2.6], glow: 0.2 })
    .add(rod(0.06, 0.1, 6), 0xffe0a0, { at: [-1, 22, 0], size: [1, 5, 1], glow: 1.4 });
  for (let i = 0; i < 6; i += 1) maiden.add(box(), 0xffb050, { at: [(i - 2.5) * 2, 4, 3.75], size: [0.9, 1.7, 0.1], glow: 1.7 }).add(box(), 0xffb050, { at: [(i - 2.5) * 2, 4, -3.75], size: [0.9, 1.7, 0.1], glow: 1.7 });
  const at = [230, 1130, 1900].map((s, i) => { const it = land.on(s, 1.5, i % 2 ? -44 : 44, 0, 0.4, true); it.matrix.elements[13] = 1; return it; });
  land.spread(maiden.build(), plain, at);
  for (const it of at) land.glows.add(new T.Vector3().setFromMatrixPosition(it.matrix).setY(16), 0xffb866, 40, 0.6);
  void lit;
}

/** A hanging bridge from bank to bank, high over the road. */
function greatBridge(land: Land, plain: T.Material): void {
  const g = new Shape();
  const W = 96;
  const cable = (x: number): number => 6 + ((Math.abs(x) - 0) / W) ** 2 * 46;
  for (const side of [-1, 1]) {
    for (const z of [-5, 5]) g.add(box(), [0x34386c, 0xc8d0ff], { at: [side * W, 12, z], size: [4.4, 96, 3], glow: 0.14 });
    for (const y of [0, 30, 56]) g.add(box(), 0x7a86e0, { at: [side * W, y, 0], size: [3.6, 3, 11], glow: 0.4 });
  }
  g.add(box(), [0x20223f, 0x3a3e74], { at: [0, 0, 0], size: [W * 2.9, 1.8, 11] });
  for (const z of [-5.6, 5.6]) {
    g.add(box(), 0x28e4ff, { at: [0, 0.2, z], size: [W * 2.9, 0.35, 0.2], glow: 2 });
    const line: [number, number, number][] = [];
    for (let i = -8; i <= 8; i += 1) line.push([(i / 8) * W, cable((i / 8) * W), z]);
    g.add(tube(line, 0.4, 48, 6), 0xff5ce0, { glow: 1.5 });
    for (const side of [-1, 1]) g.add(tube([[side * W, cable(W), z], [side * W * 1.45, 1, z]], 0.4, 4, 6), 0xff5ce0, { glow: 1.5 });
    for (let i = -15; i <= 15; i += 1) { const x = (i / 16) * W; g.add(rod(0.07, 0.07, 4), 0xc8b8ff, { at: [x, cable(x) / 2, z], size: [1, cable(x), 1], glow: 0.7 }); }
  }
  const at = [560, 1690];
  const items = at.map((s) => { const it = land.on(s, 1, 0, 19, 0, true); return it; });
  land.spread(g.build(), plain, items);
  for (const it of items) for (let i = -12; i <= 12; i += 1) { const x = (i / 12) * W; for (const z of [-5.6, 5.6]) land.glows.add(new T.Vector3(x, cable(x), z).applyMatrix4(it.matrix), i % 2 ? 0x9fe8ff : 0xff8ae8, 5, 1); }
}

/** Where the road itself is the bridge: gates over it and cables that hold it on both sides. */
function ridden(land: Land, plain: T.Material): void {
  const gate = new Shape();
  for (const side of [-1, 1]) gate.add(box(), [0x2a2e5c, 0xd0d8ff], { at: [side * 9.4, 6, 0], turn: [0, 0, side * 0.09], size: [1.9, 62, 2.6], glow: 0.14 }).add(box(), 0xff48c8, { at: [side * 8.4, 8, 1.35], turn: [0, 0, side * 0.09], size: [0.16, 56, 0.1], glow: 2 });
  for (const y of [13, 24, 34]) gate.add(box(), 0x8a96f0, { at: [0, y, 0], size: [18, 1.7, 2.2], glow: 0.3 }).add(box(), 0x28e4ff, { at: [0, y - 0.95, 0], size: [15, 0.16, 1.2], glow: 2.2 });
  const step = 80;
  const items: Item[] = [];
  const stay = new Shape();
  for (const from of [760, 1960]) {
    for (let i = 0; i < 3; i += 1) items.push(land.on(from + i * step, 1, 0, 0, 0, true));
    const a = new T.Vector3();
    const b = new T.Vector3();
    for (let i = 0; i < 2; i += 1) for (const side of [-1, 1]) {
      const p: [number, number, number][] = [];
      for (let k = 0; k <= 10; k += 1) {
        const s = from + (i + k / 10) * step;
        const high = 4 + 28 * (2 * (k / 10) - 1) ** 2;
        a.setFromMatrixPosition(land.on(s, 1, side * 7.6, high, 0, true).matrix);
        p.push([a.x, a.y, a.z]);
        if (k > 0 && k < 10) {
          b.setFromMatrixPosition(land.on(s, 1, side * 6, 0, 0, true).matrix);
          stay.add(tube([[a.x, a.y, a.z], [b.x, b.y, b.z]], 0.06, 1, 4), 0xc8b8ff, { glow: 0.8 });
          land.glows.add(a, 0xff8ae8, 3.4, 0.9);
        }
      }
      stay.add(tube(p, 0.26, 24, 6), 0xff5ce0, { glow: 1.6 });
    }
    const mesh = new T.Mesh(stay.build(), plain);
    land.show(mesh, from, from + step * 2);
  }
  land.spread(gate.build(), plain, items);
}

/** Signs of light: tulips, a whirling wheel, bright boards without any words. */
function signs(land: Land): void {
  const glass = solid(land.env, ['GLASS'], {}, T.DoubleSide);
  const tulip = new Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * 6.283;
    tulip.add(turned([[0.05, 0], [0.62, 0.55], [0.72, 1.2], [0.4, 2], [0.06, 2.6]], 5), i % 2 ? 0xff3f9f : 0xff8ad0, { size: [0.52, 1, 0.8], turn: [0, -a, 0], at: [Math.cos(a) * 0.42, 1.4, Math.sin(a) * 0.42], glow: 1.1 });
  }
  tulip.add(tube([[0, 1.5, 0], [0.12, 0, 0], [0, -2, 0]], 0.06, 8, 5), 0x3dffb0, { glow: 1.6 });
  for (const side of [-1, 1]) tulip.add(globe(8, 5), 0x3dffb0, { at: [side * 0.5, -0.7, 0], size: [0.16, 1.3, 0.3], turn: [0, 0, side * -0.42], glow: 1.1 });
  const flowers = [120, 480, 700, 1040, 1520, 1830, 2080].map((s, i) => land.on(s, 5.4, (i % 2 ? -1 : 1) * 24, 7, i, true));
  land.spread(tulip.build(), glass, flowers);
  for (const it of flowers) land.glows.add(new T.Vector3().setFromMatrixPosition(it.matrix), 0xff48b8, 46, 0.5);

  const board = new Shape().add(box(), 0x0c0e22, { size: [8, 5, 0.5] });
  const hues = [0xff48c8, 0x28e4ff, 0xffb84a, 0x8a5cff];
  for (let i = 0; i < 7; i += 1) board.add(box(), hues[i % 4]!, { at: [0, 2 - i * 0.66, 0.3], size: [7.2 - ((i * 5) % 4), 0.26, 0.1], glow: 2 });
  for (const [x, y, w, h] of [[0, 2.6, 8.2, 0.14], [0, -2.6, 8.2, 0.14], [-4.1, 0, 0.14, 5.3], [4.1, 0, 0.14, 5.3]] as const) board.add(box(), 0x28e4ff, { at: [x, y, 0.2], size: [w, h, 0.4], glow: 2.2 });
  board.add(rod(0.2, 0.3, 6), 0x3a3e74, { at: [0, -20, 0], size: [1, 36, 1] });
  land.spread(board.build(), solid(land.env, []), Array.from({ length: 22 }, (_, i) => land.on(90 + i * 96, 1.15, (i % 2 ? -1 : 1) * land.between(12.5, 17), land.between(3, 8), (i % 2 ? 1 : -1) * 0.5, true)));

  const hoop = new Shape().add(ring(0.018, 5, 48), 0x28e4ff, { size: 9.5, glow: 2.2 }).add(ring(0.01, 4, 48), 0xff48c8, { size: 10.3, glow: 2.2 });
  land.spread(hoop.build(), solid(land.env, []), [350, 380, 410, 1260, 1300, 1340, 1380, 1420, 1460].map((s) => land.on(s, 1, 0, 1.5)));
}

function boats(land: Land, lit: T.Material): void {
  const orbit = [16, 0, 0, 0.05] as const;
  void orbit;
  const g = new Shape()
    .add(box(), [0x1a1c38, 0xd8dcff], { at: [0, 1.4, 0], size: [7, 2.6, 26], bend: (p) => { const k = Math.abs(p.z) / 13; if (k > 0.95) p.x *= 0.35; } })
    .add(box(), [0x30346a, 0xe8e4ff], { at: [0, 4, 0], size: [6, 2.8, 19], glow: 0.1 })
    .add(box(), [0x30346a, 0xe8e4ff], { at: [0, 6.6, -1], size: [5, 2.2, 13], glow: 0.1 })
    .add(rod(0.9, 1, 10), 0xffb84a, { at: [0, 9.4, 1], size: [1, 3.6, 1], glow: 0.5 });
  const items = land.spots(26, 22, 76).map((p) => { const it = land.item(p, land.between(0.9, 1.4), { y: 0, turn: Math.atan2(p.frame.f.x, p.frame.f.z) + land.between(-0.4, 0.4) }); return it; });
  land.spread(g.build(), lit, items);
  for (const it of items) land.glows.add(new T.Vector3().setFromMatrixPosition(it.matrix).setY(6), 0xffc070, 22, 0.5);
}
void Glows;
