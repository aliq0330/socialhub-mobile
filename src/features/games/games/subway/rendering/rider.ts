import * as THREE from 'three';

import type { RiderId } from '../engine/rules.ts';
import { RIDERS, type RiderLook, type Tail } from '../riders.ts';
import { SUITS, type Suit } from '../skins.ts';

/*
 * The couriers, built from lofted shapes: no model or texture file. In board space +Y is up and -Z is forward; the underside of the board is at
 * the origin, its nozzles at (+/-.17, .105, 1.19). The way of building (class Part), the armour of the body, the lacquer and the cloth in the
 * slipstream began as "Lark" of the "Subway Game" (MIT, (c) 2026 avenoxai, see THIRD_PARTY.md); heads, boards, bodies and tails are ours.
 */
/** A colour: a hex number, or linear r, g, b (above 1 means "glows": the shader draws it unlit). */
type Color = number | number[];
type Vec3 = [number, number, number];
type Vec = THREE.Vector3;
const V = (x: number, y: number, z: number): Vec => new THREE.Vector3(x, y, z);
const PI = Math.PI,
  { sin, cos, sqrt } = Math;
// The colours: changed by `makeRider` before its parts are built.
let { shell, ember, gold, white, wine }: Suit = RIDERS.meltem.suit;
let ink = 0,
  carbon = 0,
  aqua: number[] = [],
  ice: number[] = [],
  fire: number[] = [];
const cold = 0xb6c7d4,
  steel = 0x596475,
  glass = 0x0a1827;
const rgb = (c: Color): number[] => (Array.isArray(c) ? c : new THREE.Color(c).toArray());
const rotation = (x: number, y: number, z: number): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const forward: Vec3 = [PI / 2, 0, 0];

// Section profiles travel along local Y, with optional swept centres.
// Separate rings at the color boundaries keep pinstripes crisp.
class Part {
  pos: number[] = [];
  col: number[] = [];
  indices: number[] = [];
  /** `rows`: [height along local Y, radius x, radius z, centre offset x, centre offset z] per section. */
  loft(
    rows: readonly (readonly number[])[],
    paint: Color | ((i: number) => Color | undefined),
    center: Vec3 = [0, 0, 0],
    angle: Vec3 = [0, 0, 0],
    n = 12,
    exponent = 1,
  ): void {
    const q = rotation(...angle),
      origin = V(...center);
    const power = (x: number): number => Math.sign(x) * Math.pow(Math.abs(x), exponent);
    let prev = 0,
      last: Color | undefined;
    const ring = (row: readonly number[], c: number[]): number => {
      const [height = 0, rx = 0, rz = 0, ox = 0, oz = 0] = row;
      let base = this.pos.length / 3;
      for (let j = 0; j < n; j++) {
        const theta = ((j + 0.5) * 2 * PI) / n;
        const p = V(rx * power(cos(theta)) + ox, height, rz * power(sin(theta)) + oz)
          .applyQuaternion(q)
          .add(origin);
        this.pos.push(p.x, p.y, p.z);
        this.col.push(...c);
      }
      return base;
    };
    for (let i = 0; i < rows.length - 1; i++) {
      const tint = (typeof paint === 'function' ? paint(i) : paint)!;
      const c = rgb(tint);
      const a = tint === last ? prev : ring(rows[i]!, c),
        b = ring(rows[i + 1]!, c);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        this.indices.push(a + j, b + j, b + k, a + j, b + k, a + k);
      }
      if (i === 0 || i === rows.length - 2) {
        for (const end of [false, true]) {
          if ((end && i !== rows.length - 2) || (!end && i !== 0)) continue;
          const cap = ring(rows[i + (end ? 1 : 0)]!, c);
          for (let k = 2; k < n; k++)
            this.indices.push(cap, cap + k - (end ? 0 : 1), cap + k - (end ? 1 : 0));
        }
      }
      prev = b;
      last = tint;
    }
  }
  box(c: Color, p: Vec3, [x, y, z]: Vec3, angle?: Vec3, bevel = 0.1): void {
    const u = x / 2,
      v = y / 2,
      w = z / 2,
      r = Math.min(u, v, w) * bevel;
    this.loft(
      [
        [-v, u - r, w - r],
        [-v + r, u, w],
        [v - r, u, w],
        [v, u - r, w - r],
      ],
      c,
      p,
      angle,
      8,
      0.13,
    );
  }
  ball(c: Color, p: Vec3, [x, y, z]: Vec3, angle?: Vec3, n = 12): void {
    const rings: number[][] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * PI * 0.124;
      rings.push([sin(a) * y, cos(a) * x, cos(a) * z]);
    }
    this.loft(rings, c, p, angle, n);
  }
  disk(c: Color, p: Vec3, r: number, h: number, angle?: Vec3): void {
    this.loft(
      [
        [-h * 0.5, r * 0.95, r * 0.95],
        [-h * 0.35, r, r],
        [h * 0.35, r, r],
        [h * 0.5, r * 0.95, r * 0.95],
      ],
      c,
      p,
      angle,
      20,
    );
  }
  mesh(material: THREE.Material, name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    return mesh;
  }
}

function lacquer(ghost: boolean, fabric = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: fabric ? 0 : 0.09,
    roughness: fabric ? 0.85 : 0.46,
    side: fabric ? THREE.DoubleSide : THREE.FrontSide,
    transparent: ghost,
  });
  m.customProgramCacheKey = () => (ghost ? 'afterimage' : 'lacquer');
  m.onBeforeCompile = (shader) => {
    const finish = ghost
      ? `
      float f = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      float scan = .5 + .5 * sin(gl_FragCoord.y*1.3);
      outgoingLight = outgoingLight*(.7+.12*scan) + vColor*.22 + vec3(.7,.9,1.3)*f;
      if (max(max(vColor.r,vColor.g),vColor.b)>1.1) outgoingLight = vColor;
      diffuseColor.a = clamp(.6+.4*f+.1*scan,0.,1.);`
      : `
      float f = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight += vec3(.34,.42,.52) * f;
      outgoingLight += vColor * .14;
      if (max(max(vColor.r,vColor.g),vColor.b)>1.1) outgoingLight = vColor;`;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      finish + '\n#include <opaque_fragment>',
    );
  };
  return m;
}

function board(p: Part): void {
  const keel: [number, number, number, number, number][] = [
    [-1.225, 0.11, 0.025, 0, -0.217],
    [-1.1, 0.225, 0.048, 0, -0.179],
    [-0.76, 0.293, 0.055, 0, -0.093],
    [-0.41, 0.303, 0.055, 0, -0.091],
    [0.15, 0.282, 0.049, 0, -0.092],
    [0.61, 0.305, 0.055, 0, -0.09],
    [0.91, 0.276, 0.045, 0, -0.114],
    [1.13, 0.15, 0.033, 0, -0.17],
  ];
  p.loft(keel, ink, [0, 0, 0], forward, 12, 0.25);
  const layers: [number, number, Color][] = [
    [-0.04, 0.024, aqua],
    [0.015, 0.035, white],
    [0.044, 0.014, carbon],
  ];
  for (const [y, d, c] of layers) {
    p.loft(
      keel.map(([z, w, h, x, v]) => [z * 0.99, w + (y > 0 ? 0.003 : 0.01), d, x, v - y]),
      c,
      [0, 0, 0],
      forward,
      12,
      0.25,
    );
  }
  p.loft(
    [
      [-1.216, 0.115, 0.035, 0, -0.215],
      [-1.05, 0.215, 0.04, 0, -0.19],
      [-0.7, 0.025, 0.02, 0, -0.133],
    ],
    shell,
    [0, 0, 0],
    forward,
    12,
    0.18,
  );
  p.box(steel, [0, 0.15, 0], [0.16, 0.015, 1.16]);
  p.box(ink, [0, 0.154, 0], [0.115, 0.014, 1.16]);
  p.loft(
    keel.map(([z, w, h, x, v]) => [z * 0.967, w - 0.029, 0.0165, x, v + 0.054]),
    carbon,
    [0, 0, 0],
    forward,
    12,
    0.24,
  );
  p.box(ink, [0, 0.018, 0], [0.235, 0.021, 0.727]);
  p.box(aqua, [0, 0.011, 0], [0.067, 0.011, 0.723]);
  p.box(shell, [0, 0.157, 0.82], [0.13, 0.032, 0.38], [-0.11, 0, 0]);
  for (const s of [-1, 1]) {
    // Blade-shaped pods curve away from the deck at the tail.
    p.loft(
      [
        [-0.67, 0.026, 0.021, s * 0.28, -0.095],
        [-0.28, 0.05, 0.038, s * 0.274, -0.091],
        [0.35, 0.06, 0.044, s * 0.26, -0.088],
        [0.73, 0.092, 0.053, s * 0.228, -0.095],
        [1.04, 0.11, 0.086, s * 0.175, -0.105],
        [1.147, 0.093, 0.067, s * 0.17, -0.105],
      ],
      (i) => [ember, carbon, carbon, shell, ink][i],
      [0, 0, 0],
      forward,
      12,
      0.5,
    );
    p.loft(
      [
        [0.46, 0.016, 0.018, 0.268 * s, -0.12],
        [0.91, 0.05, 0.072, 0.263 * s, -0.17],
        [1.205, 0.032, 0.027, 0.284 * s, -0.241],
        [1.225, 0.016, 0.013, 0.29 * s, -0.249],
      ],
      (i) => [white, ember, gold][i],
      [0, 0, 0],
      forward,
      8,
      0.25,
    );
    p.box(aqua, [s * 0.303, 0.096, 0.06], [0.018, 0.018, 0.88]);
    for (let i = 0; i < 3; i++)
      p.box(
        ink,
        [s * 0.201, 0.168 + 0.012 * i, 0.73 + i * 0.073],
        [0.135, 0.03, 0.034],
        [-0.11, s * 0.27, 0],
      );
    const nozzle: [number, number, number, Color][] = [
      [1.15, 0.105, 0.088, steel],
      [1.169, 0.098, 0.081, ink],
      [1.18, 0.083, 0.061, aqua],
      [1.19, 0.063, 0.036, ice],
    ];
    for (const [z, rx, ry, c] of nozzle) {
      p.loft(
        [
          [-0.016, rx, ry],
          [0.004, rx, ry],
        ],
        c,
        [0.17 * s, 0.105, z],
        forward,
        12,
        0.56,
      );
    }
    const discs: [number, Color, number][] = [
      [0.19, ink, 0.022],
      [0.167, cold, 0.014],
      [0.148, aqua, 0.012],
      [0.102, carbon, 0.009],
      [0.043, ice, 0.008],
    ];
    for (const [r, c, h] of discs) p.disk(c, [0, h, 0.521 * s], r, 0.016);
    for (let j = 0; j < 4; j++)
      p.box(
        j === 0 ? fire : steel,
        [s * 0.112, 0.014, 0.226 - j * 0.143],
        [0.095, 0.007, 0.049],
        [0, s * 0.35, 0],
      );
    for (let i = 0; i < 3; i++)
      p.box(
        i === 2 ? fire : shell,
        [s * 0.098, 0.153, -0.77 + i * 0.046],
        [0.155, 0.018, 0.02],
        [0.19, s * 0.5, 0],
      );
  }
}

function boot(p: Part, s: number): void {
  p.disk(ink, [0, -0.099, 0], 0.156, 0.055);
  p.loft(
    [
      [-0.087, 0.096, 0.182, 0, -0.057],
      [-0.056, 0.104, 0.194, 0, -0.057],
      [-0.043, 0.1, 0.19, 0, -0.055],
      [0.005, 0.102, 0.18, 0, -0.05],
      [0.04, 0.097, 0.123],
      [0.131, 0.103, 0.102],
      [0.149, 0.095, 0.091],
    ],
    (i) => [ink, fire, white, carbon, ink, shell][i],
    undefined,
    undefined,
    12,
    0.45,
  );
  p.box(ember, [0, 0.004, 0.107], [0.161, 0.127, 0.05], [0.16, 0, 0], 0.4);
  p.box(cold, [0, -0.004, -0.182], [0.17, 0.073, 0.11], [0.24, 0, 0], 0.55);
  p.box(steel, [0, 0.038, -0.089], [0.202, 0.047, 0.077], [0.39, 0, 0]);
  p.box(white, [0, 0.077, -0.086], [0.207, 0.037, 0.042], [0.16, 0, 0]);
  p.disk(steel, [s * 0.095, 0.031, 0.033], 0.042, 0.025, [0, 0, PI / 2]);
}


type Vec2 = readonly [number, number];
/** A ring of rows around the up axis: [height, radius]. */
const round = (rows: readonly Vec2[]): number[][] => rows.map(([y, r]) => [y, r, r]);
/** A pointed horn or fin from `a` to `b` that bows by `bow`. */
function horn(p: Part, c: Color, a: Vec3, b: Vec3, r: number, bow: Vec3 = [0, 0, 0], tip?: Color): void {
  const from = V(...a),
    to = V(...b),
    q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize()),
    e = new THREE.Euler().setFromQuaternion(q),
    l = from.distanceTo(to),
    side = V(...bow).applyQuaternion(q.clone().invert());
  const rows: number[][] = [];
  for (let i = 0; i <= 5; i++) {
    const k = i / 5, w = r * (1 - k * 0.94), o = sin(k * PI) ;
    rows.push([l * k, w, w, side.x * o, side.z * o]);
  }
  p.loft(rows, (i) => (tip !== undefined && i > 2 ? tip : c), a, [e.x, e.y, e.z], 7);
}
const skullCap = (p: Part, c: Color, w = 1): void => {
  p.loft([[-0.2, 0.1, 0.13, 0, -0.02], [-0.12, 0.17 * w, 0.2, 0, 0], [0, 0.198 * w, 0.225, 0, 0.012], [0.1, 0.185 * w, 0.205, 0, 0.016], [0.18, 0.125 * w, 0.14, 0, 0.016], [0.215, 0.03, 0.035, 0, 0.014]], c, undefined, undefined, 22, 0.94);
};

/** Meltem: a glass bubble with a shell collar, leaves of coral at the ears and a long plait. */
function headMeltem(p: Part): void {
  p.ball(glass, [0, 0.005, -0.035], [0.196, 0.2, 0.19], undefined, 22);
  p.box(aqua, [0, -0.018, -0.222], [0.2, 0.02, 0.012], [0, 0, 0], 0.5);
  for (const s of [-1, 1]) p.box(aqua, [s * 0.125, 0.002, -0.186], [0.075, 0.02, 0.02], [0, -s * 0.66, s * 0.5]);
  p.ball(cold, [0.085, 0.105, -0.17], [0.034, 0.02, 0.014], [0, -0.4, -0.6], 8);
  p.loft([[-0.09, 0.216, 0.216], [-0.02, 0.232, 0.23], [0.1, 0.212, 0.212], [0.17, 0.158, 0.158]], (i) => [white, shell, white][i], [0, 0.0, 0.055], [1.25, 0, 0], 26);
  p.loft(round([[-0.25, 0.12], [-0.225, 0.16], [-0.18, 0.165], [-0.15, 0.13]]), (i) => [ink, white, gold][i], undefined, undefined, 24);
  p.loft([[-0.02, 0.228, 0.226], [0.006, 0.23, 0.228]], aqua, [0, 0, -0.05], [1.25, 0, 0], 26);
  for (const s of [-1, 1]) {
    p.disk(gold, [s * 0.225, -0.02, 0.05], 0.075, 0.05, [0, 0, PI / 2]);
    p.disk(aqua, [s * 0.255, -0.02, 0.05], 0.036, 0.02, [0, 0, PI / 2]);
    horn(p, gold, [s * 0.215, 0.02, 0.07], [s * 0.36, 0.22, 0.3], 0.036, [s * 0.05, 0.03, 0], white);
    horn(p, gold, [s * 0.215, 0, 0.09], [s * 0.36, 0.06, 0.34], 0.03, [s * 0.05, 0, 0], white);
  }
  for (let i = 0; i < 9; i++) p.ball(i % 4 === 3 ? gold : 0x5a2c1e, [0.02 * sin(i * 1.4), -0.02 - i * 0.012, 0.25 + i * 0.075], [0.062 - i * 0.0045, 0.055 - i * 0.004, 0.06]);
}
/** Poyraz: a hood with a wreath of fur, a dark face with one slit of light, a beard of ice. */
function headPoyraz(p: Part): void {
  skullCap(p, ink, 0.92);
  p.loft([[-0.27, 0.19, 0.15, 0, 0.03], [-0.16, 0.24, 0.2, 0, 0.05], [0.02, 0.262, 0.235, 0, 0.06], [0.16, 0.225, 0.205, 0, 0.075], [0.26, 0.12, 0.13, 0, 0.12], [0.3, 0.03, 0.05, 0, 0.17]], (i) => [wine, ember, shell, shell, ember][i], undefined, undefined, 20, 0.9);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 2 * PI;
    p.ball(i % 2 ? white : cold, [sin(a) * 0.205, cos(a) * 0.235 - 0.01, -0.125 - 0.02 * cos(a * 3)], [0.062, 0.062, 0.058], undefined, 7);
  }
  p.box(ice, [0, 0.03, -0.222], [0.245, 0.03, 0.022], [0, 0, 0], 0.4);
  for (const s of [-1, 1]) {
    p.box(aqua, [s * 0.1, 0.052, -0.207], [0.09, 0.02, 0.02], [0, -s * 0.4, s * 0.45]);
    horn(p, white, [s * 0.05, 0.27, 0.02], [s * 0.1, 0.42, 0.1], 0.03, undefined, aqua);
  }
  for (let i = -2; i <= 2; i++) horn(p, cold, [i * 0.045, -0.13, -0.19], [i * 0.05, -0.31 + Math.abs(i) * 0.045, -0.225], 0.032, undefined, white);
}
/** Lodos: a brass diver's helmet with a round window, bolts and a comb of waves. */
function headLodos(p: Part): void {
  const brass = gold;
  p.ball(brass, [0, 0.02, 0.01], [0.255, 0.255, 0.26], undefined, 22);
  p.loft(round([[-0.27, 0.19], [-0.235, 0.225], [-0.185, 0.225], [-0.16, 0.2]]), (i) => [wine, brass, white][i], undefined, undefined, 22);
  for (let i = 0; i < 10; i++) p.ball(white, [sin(i * 0.628) * 0.224, -0.21, cos(i * 0.628) * 0.224], [0.022, 0.022, 0.022], undefined, 6);
  const window = (at: Vec3, turn: Vec3, r: number): void => {
    p.disk(wine, at, r * 1.32, 0.05, turn);
    p.disk(brass, at, r * 1.18, 0.075, turn);
    p.disk(aqua, at, r * 0.92, 0.09, turn);
    p.disk(ice, at, r * 0.5, 0.1, turn);
  };
  window([0, 0.03, -0.255], [PI / 2, 0, 0], 0.13);
  for (const s of [-1, 1]) {
    window([s * 0.245, 0.03, -0.02], [0, 0, PI / 2], 0.07);
    p.box(wine, [s * 0.055, 0.03, -0.312], [0.016, 0.24, 0.016]);
  }
  p.box(wine, [0, 0.03, -0.312], [0.24, 0.016, 0.016]);
  for (let i = 0; i < 6; i++) { const a = -0.75 + i * 0.42; horn(p, ember, [0, cos(a) * 0.25, 0.01 + sin(a) * 0.25], [0, cos(a) * (0.4 + 0.03 * i), 0.09 + sin(a) * 0.42], 0.05, [0, 0, 0.03], white); }
}
/** Karayel: a faceted black mask, two horns, eyes like embers. */
function headKarayel(p: Part): void {
  p.loft([[-0.25, 0.05, 0.07, 0, -0.13], [-0.16, 0.13, 0.17, 0, -0.045], [-0.02, 0.195, 0.23, 0, 0], [0.1, 0.185, 0.215, 0, 0.02], [0.19, 0.11, 0.15, 0, 0.04], [0.235, 0.03, 0.06, 0, 0.06]], (i) => [ember, shell, ink, shell, shell][i], undefined, undefined, 8, 0.7);
  p.loft([[-0.22, 0.025, 0.03, 0, -0.2], [-0.05, 0.075, 0.05, 0, -0.215], [0.09, 0.06, 0.05, 0, -0.21], [0.24, 0.02, 0.05, 0, -0.05]], (i) => [ember, white, ember][i], undefined, undefined, 6, 0.8);
  for (const s of [-1, 1]) {
    p.box(fire, [s * 0.1, 0.022, -0.207], [0.125, 0.034, 0.03], [0, -s * 0.52, s * 0.42], 0.3);
    p.box(ice, [s * 0.088, 0.017, -0.222], [0.05, 0.014, 0.02], [0, -s * 0.52, s * 0.42]);
    horn(p, shell, [s * 0.13, 0.13, -0.06], [s * 0.3, 0.5, 0.16], 0.055, [s * 0.09, 0, -0.03], ember);
    horn(p, ember, [s * 0.18, 0, 0.05], [s * 0.3, 0.06, 0.36], 0.04, [s * 0.05, 0.02, 0]);
    p.box(white, [s * 0.13, -0.1, -0.12], [0.05, 0.13, 0.12], [0.3, s * 0.45, 0], 0.4);
  }
}
/** İmbat: a leather cap, big goggles, a moustache and a crown of sun rays. */
function headImbat(p: Part): void {
  p.ball(0xe8b088, [0, -0.03, -0.035], [0.155, 0.185, 0.17], undefined, 16);
  p.loft([[-0.17, 0.165, 0.13, 0, 0.055], [-0.06, 0.2, 0.18, 0, 0.045], [0.06, 0.21, 0.222, 0, 0.012], [0.15, 0.165, 0.18, 0, 0.012], [0.215, 0.06, 0.07, 0, 0.012], [0.225, 0.01, 0.01, 0, 0.012]], (i) => [wine, wine, ember, wine, ember][i], undefined, undefined, 20, 0.92);
  p.loft([[0.055, 0.214, 0.224, 0, 0.008], [0.1, 0.207, 0.218, 0, 0.008]], white, undefined, undefined, 20, 0.92);
  for (const s of [-1, 1]) {
    p.disk(gold, [s * 0.078, 0.028, -0.196], 0.082, 0.07, [PI / 2, 0, -s * 0.28]);
    p.disk(aqua, [s * 0.08, 0.028, -0.215], 0.06, 0.05, [PI / 2, 0, -s * 0.28]);
    p.disk(ice, [s * 0.09, 0.045, -0.234], 0.02, 0.03, [PI / 2, 0, -s * 0.28]);
    horn(p, 0x3a1c12, [s * 0.008, -0.085, -0.205], [s * 0.15, -0.045, -0.17], 0.034, [0, -0.035, -0.01]);
    p.disk(gold, [s * 0.205, -0.02, 0.03], 0.07, 0.05, [0, 0, PI / 2]);
    p.disk(wine, [s * 0.235, -0.02, 0.03], 0.04, 0.03, [0, 0, PI / 2]);
  }
  p.ball(0xd89a74, [0, -0.035, -0.21], [0.026, 0.032, 0.03], undefined, 8);
  for (let i = 0; i < 7; i++) { const a = -1.05 + i * 0.35; horn(p, gold, [sin(a) * 0.17, 0.06 + cos(a) * 0.12, 0.07], [sin(a) * 0.36, 0.09 + cos(a) * 0.31, 0.16], 0.03, undefined, aqua); }
}
const HEADS: Readonly<Record<RiderId, (p: Part) => void>> = { meltem: headMeltem, poyraz: headPoyraz, lodos: headLodos, karayel: headKarayel, imbat: headImbat };

/** What a courier carries on the chest and the back. */
function gear(id: RiderId, p: Part): void {
  if (id === 'meltem') {
    // A drop-shaped shell on the back.
    p.loft([[0.1, 0.03, 0.03, 0, 0.17], [0.2, 0.1, 0.07, 0, 0.19], [0.34, 0.13, 0.085, 0, 0.2], [0.46, 0.07, 0.05, 0, 0.18]], (i) => [gold, white, shell][i], undefined, undefined, 14, 0.9);
    p.ball(aqua, [0, 0.31, 0.285], [0.045, 0.045, 0.02]);
  } else if (id === 'poyraz') {
    for (let i = 0; i < 11; i++) { const a = -1.9 + i * 0.38; p.ball(i % 2 ? white : cold, [sin(a) * 0.27, 0.5 + 0.02 * cos(a), cos(a) * 0.19 + 0.02], [0.085, 0.075, 0.08], undefined, 8); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) horn(p, ember, [s * (0.22 + i * 0.03), 0.5, 0.03 - i * 0.02], [s * (0.3 + i * 0.09), 0.72 - i * 0.07, 0.08], 0.05, undefined, aqua);
    p.box(aqua, [0, 0.33, -0.163], [0.05, 0.05, 0.02], [0, 0, PI / 4]);
  } else if (id === 'lodos') {
    for (const s of [-1, 1]) {
      p.ball(gold, [s * 0.29, 0.44, 0], [0.13, 0.13, 0.14], undefined, 14);
      p.disk(wine, [s * 0.4, 0.45, 0], 0.07, 0.04, [0, 0, PI / 2]);
      // Two bottles of air.
      p.loft([[0.06, 0.04, 0.04, s * 0.1, 0.22], [0.1, 0.085, 0.085, s * 0.1, 0.22], [0.38, 0.085, 0.085, s * 0.1, 0.22], [0.44, 0.045, 0.045, s * 0.1, 0.22], [0.5, 0.03, 0.03, s * 0.1, 0.22]], (i) => [gold, gold, white, wine][i], undefined, undefined, 12);
      p.box(wine, [s * 0.1, 0.25, 0.22], [0.19, 0.035, 0.19]);
    }
    p.disk(gold, [0, 0.32, -0.16], 0.075, 0.04, [PI / 2, 0, 0]);
    p.disk(aqua, [0, 0.32, -0.18], 0.045, 0.03, [PI / 2, 0, 0]);
  } else if (id === 'karayel') {
    // Two swords across the back, blades at the shoulders.
    for (const s of [-1, 1]) {
      p.box(ink, [s * 0.02, 0.3, 0.2], [0.055, 0.78, 0.035], [0, 0, s * 0.62]);
      p.box(fire, [s * 0.02, 0.3, 0.222], [0.012, 0.7, 0.012], [0, 0, s * 0.62]);
      p.box(gold, [s * -0.225, 0.585, 0.2], [0.13, 0.022, 0.05], [0, 0, s * 0.62]);
      p.box(wine, [s * -0.275, 0.655, 0.2], [0.035, 0.15, 0.035], [0, 0, s * 0.62]);
      horn(p, shell, [s * 0.24, 0.46, 0], [s * 0.47, 0.62, 0.1], 0.06, [0, 0.03, 0], ember);
      horn(p, shell, [s * 0.23, 0.41, 0], [s * 0.44, 0.46, 0.12], 0.05, [0, 0.02, 0], ember);
    }
  } else {
    // A sun of brass with rays, and a strap.
    p.disk(gold, [0, 0.33, 0.2], 0.15, 0.04, [PI / 2, 0, 0]);
    p.disk(aqua, [0, 0.33, 0.225], 0.085, 0.03, [PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; horn(p, i % 2 ? gold : ember, [sin(a) * 0.15, 0.33 + cos(a) * 0.15, 0.2], [sin(a) * (i % 2 ? 0.3 : 0.25), 0.33 + cos(a) * (i % 2 ? 0.3 : 0.25), 0.21], 0.032); }
    p.box(wine, [0.02, 0.32, -0.148], [0.06, 0.42, 0.03], [0, 0, 0.72]);
    p.disk(gold, [0.02, 0.32, -0.165], 0.04, 0.03, [PI / 2, 0, 0]);
  }
}

/** What makes each board its own, on top of the shared deck. */
function boardOf(id: RiderId, p: Part): void {
  for (const s of [-1, 1]) {
    if (id === 'meltem') {
      // A dolphin: fins at the sides and a tail.
      horn(p, shell, [s * 0.28, 0.1, -0.35], [s * 0.62, 0.14, 0.12], 0.06, [s * 0.04, 0, -0.06], white);
      horn(p, shell, [s * 0.1, 0.16, 1.1], [s * 0.5, 0.34, 1.55], 0.075, [s * 0.06, 0, 0.06], white);
    } else if (id === 'poyraz') {
      // A sledge: runners that curl up in front.
      p.loft([[-1.0, 0.03, 0.03, s * 0.36, 0], [1.05, 0.035, 0.035, s * 0.36, 0]], cold, [0, 0.03, 0], forward, 8);
      for (let i = 0; i < 6; i++) { const a = i * 0.42; p.ball(i === 5 ? aqua : cold, [s * 0.36, 0.03 + (1 - cos(a)) * 0.2, -1.0 - sin(a) * 0.2], [0.042, 0.05, 0.06], undefined, 7); }
      for (const z of [-0.6, 0, 0.6]) p.box(ember, [s * 0.32, 0.07, z], [0.12, 0.03, 0.06]);
    } else if (id === 'lodos') {
      // Barrels at the sides and a broad plate of brass.
      p.loft([[-0.2, 0.06, 0.06], [-0.12, 0.13, 0.13], [0.6, 0.13, 0.13], [0.72, 0.1, 0.1], [0.78, 0.075, 0.075]], (i) => [gold, shell, gold, aqua][i], [s * 0.38, 0.12, 0.2], forward, 14);
      p.loft([[0.0, 0.137, 0.137], [0.05, 0.137, 0.137]], gold, [s * 0.38, 0.12, 0.3], forward, 14);
      p.loft([[0.0, 0.137, 0.137], [0.05, 0.137, 0.137]], gold, [s * 0.38, 0.12, 0.6], forward, 14);
      p.ball(gold, [s * 0.16, 0.16, -1.12], [0.05, 0.05, 0.05]);
    } else if (id === 'karayel') {
      // Blades: long in front, hooked behind.
      horn(p, ink, [s * 0.12, 0.13, -0.8], [s * 0.05, 0.27, -1.75], 0.075, [s * 0.1, 0, 0], fire);
      horn(p, ink, [s * 0.26, 0.1, 0.4], [s * 0.6, 0.2, 1.35], 0.06, [s * 0.1, 0, 0], fire);
      horn(p, ink, [s * 0.27, 0.1, -0.3], [s * 0.52, 0.12, 0.3], 0.045, [s * 0.05, 0, 0], ember);
    } else {
      // Wings of a small aeroplane, with a rudder.
      p.loft([[0.2, 0.2, 0.02, 0, 0], [0.62, 0.15, 0.014, 0.05, 0], [0.7, 0.08, 0.01, 0.07, 0]], (i) => [shell, gold][i], [0, 0.12, -0.08], [0, 0, -s * (PI / 2 - 0.12)], 10, 0.5);
      p.loft([[0.12, 0.11, 0.016], [0.36, 0.08, 0.012, 0.03, 0]], ember, [0, 0.14, 1.02], [0, 0, -s * (PI / 2 - 0.12)], 10, 0.5);
      p.disk(aqua, [s * 0.7, 0.21, -0.02], 0.03, 0.03);
    }
  }
  if (id === 'imbat') p.loft([[0, 0.02, 0.16], [0.26, 0.014, 0.09, 0, 0.05]], (i) => (i ? gold : shell), [0, 0.18, 1.02], undefined, 8, 0.6);
}

function hips(p: Part): void {
  p.loft(
    [
      [-0.11, 0.121, 0.102],
      [-0.058, 0.182, 0.132],
      [0.061, 0.191, 0.139],
      [0.115, 0.15, 0.105],
    ],
    (i) => [ink, carbon, ink][i],
    undefined,
    undefined,
    16,
    0.75,
  );
  p.loft(
    [
      [0.029, 0.19, 0.141],
      [0.081, 0.186, 0.133],
    ],
    ink,
    undefined,
    undefined,
    16,
    0.75,
  );
  for (const s of [-1, 1]) {
    p.box(steel, [s * 0.16, 0.062, 0.083], [0.061, 0.077, 0.079], [0, s * 0.66, 0]);
    p.box(ember, [s * 0.173, 0.047, -0.034], [0.063, 0.105, 0.108], [0, -s * 0.21, 0], 0.3);
  }
  p.box(cold, [0, 0.046, 0.14], [0.136, 0.066, 0.042]);
  p.box(aqua, [0, 0.05, 0.164], [0.073, 0.021, 0.011]);
}

function torso(p: Part): void {
  p.loft(
    [
      [0.048, 0.149, 0.111],
      [0.092, 0.168, 0.115],
      [0.188, 0.159, 0.12],
      [0.282, 0.198, 0.129],
      [0.397, 0.249, 0.151],
      [0.48, 0.251, 0.14],
      [0.53, 0.142, 0.103],
    ],
    (i) => [ink, carbon, ink, ember, shell, white][i],
    undefined,
    undefined,
    20,
    0.77,
  );
  p.loft(
    [
      [0.49, 0.102, 0.098],
      [0.624, 0.102, 0.096],
    ],
    ink,
  );
  for (const s of [-1, 1]) {
    p.loft(
      [
        [0.14, 0.029, 0.076, s * 0.155, 0],
        [0.231, 0.04, 0.087, s * 0.174, 0],
        [0.267, 0.042, 0.088, s * 0.181, 0],
        [0.39, 0.05, 0.122, s * 0.195, 0],
      ],
      (i) => [ember, white, carbon][i],
      undefined,
      undefined,
      10,
      0.61,
    );
    p.box(white, [s * 0.083, 0.371, -0.14], [0.149, 0.065, 0.021], [0, -s * 0.15, s * 0.36], 0.36);
    p.box(cold, [s * 0.173, 0.421, 0.109], [0.072, 0.149, 0.063], [0.12, s * 0.47, -s * 0.26], 0.4);
    p.box(wine, [s * 0.149, 0.292, 0.097], [0.076, 0.126, 0.061], [0, s * 0.37, -s * 0.12], 0.21);
    p.box(ink, [s * 0.106, 0.335, 0.164], [0.045, 0.241, 0.059], [0.03, 0, -s * 0.082], 0.26);
    p.box(fire, [s * 0.109, 0.317, 0.194], [0.017, 0.112, 0.019], [0.03, 0, -s * 0.082]);
  }
  // Ceramic dorsal plate. The double V repeats the board's cut-out chevrons.
  p.loft(
    [
      [0.142, 0.065, 0.037, 0, 0.116],
      [0.205, 0.096, 0.053, 0, 0.142],
      [0.396, 0.121, 0.057, 0, 0.157],
      [0.467, 0.092, 0.046, 0, 0.153],
    ],
    (i) => [ink, shell, ember][i],
    undefined,
    undefined,
    12,
    0.28,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      p.box(
        i ? white : gold,
        [s * 0.047, 0.264 + i * 0.074, 0.205 + i * 0.005],
        [0.117, 0.044, 0.017],
        [0.08, 0, s * 0.55],
        0.15,
      );
    }
    p.box(ice, [0.026 * s, 0.405, 0.213], [0.015, 0.041, 0.015]);
  }
  p.loft(
    [
      [0.473, 0.168, 0.16],
      [0.516, 0.193, 0.173],
      [0.557, 0.155, 0.148],
      [0.59, 0.141, 0.139],
    ],
    (i) => [wine, ember, shell][i],
    undefined,
    undefined,
    16,
    0.8,
  );
  p.ball(ember, [-0.064, 0.524, 0.137], [0.089, 0.073, 0.077]);
}

function thigh(p: Part, s: number): void {
  p.loft(
    [
      [-0.067, 0.069, 0.065],
      [0.013, 0.116, 0.12],
      [0.12, 0.119, 0.125],
      [0.263, 0.095, 0.099],
      [0.323, 0.079, 0.088],
      [0.42, 0.076, 0.075],
    ],
    (i) => [carbon, carbon, ink, carbon, ink][i],
  );
  p.loft(
    [
      [0.046, 0.055, 0.081, s * 0.07, 0],
      [0.11, 0.056, 0.115, s * 0.079, 0],
      [0.215, 0.054, 0.104, s * 0.068, 0.004],
      [0.231, 0.055, 0.097, s * 0.063, 0.007],
      [0.289, 0.039, 0.082, s * 0.058, 0.016],
    ],
    (i) => [ember, shell, white, steel][i],
    undefined,
    undefined,
    10,
    0.59,
  );
  p.loft(
    [
      [0.271, 0.102, 0.104],
      [0.305, 0.098, 0.101],
    ],
    ink,
  );
  p.box(cold, [0.094 * s, 0.286, 0.019], [0.021, 0.054, 0.087]);
}

function shin(p: Part, s: number): void {
  p.ball(ink, [0, 0, 0], [0.092, 0.096, 0.091]);
  p.loft(
    [
      [0.014, 0.074, 0.073],
      [0.135, 0.084, 0.103],
      [0.19, 0.077, 0.087],
      [0.32, 0.063, 0.061],
      [0.389, 0.071, 0.067],
    ],
    (i) => [carbon, ink, carbon, ink][i],
  );
  p.loft(
    [
      [-0.056, 0.061, 0.041, 0, 0.053],
      [0.003, 0.088, 0.055, 0, 0.062],
      [0.054, 0.082, 0.056, 0, 0.064],
      [0.125, 0.067, 0.045, 0, 0.066],
      [0.24, 0.034, 0.035, 0, 0.052],
    ],
    (i) => [cold, white, shell, ember][i],
    undefined,
    undefined,
    12,
    0.53,
  );
  p.box(white, [s * 0.077, 0.143, 0.003], [0.036, 0.162, 0.057], [0, 0, s * 0.099]);
  p.disk(steel, [s * 0.086, 0, 0], 0.043, 0.02, [0, 0, PI / 2]);
  p.loft(
    [
      [0.241, 0.087, 0.083],
      [0.263, 0.083, 0.083],
      [0.28, 0.077, 0.079],
    ],
    (i) => (i ? fire : ink),
  );
}

function sleeve(p: Part): void {
  p.ball(ink, [0, 0.026, 0.003], [0.103, 0.118, 0.102]);
  p.loft(
    [
      [0, 0.097, 0.099],
      [0.136, 0.085, 0.091],
      [0.219, 0.074, 0.077],
      [0.283, 0.066, 0.068],
      [0.33, 0.061, 0.065],
    ],
    (i) => [carbon, ink, carbon, ink][i],
  );
  p.loft(
    [
      [-0.087, 0.045, 0.055, 0, 0.04],
      [-0.043, 0.095, 0.103, 0, 0.039],
      [0.061, 0.114, 0.098, 0, 0.041],
      [0.092, 0.11, 0.09, 0, 0.042],
      [0.151, 0.087, 0.062, 0, 0.047],
    ],
    (i) => [white, shell, white, ember][i],
    undefined,
    undefined,
    12,
    0.69,
  );
  p.box(wine, [0, 0.028, 0.137], [0.109, 0.045, 0.016], [0.04, 0, 0.18]);
  p.box(white, [0, 0.028, 0.146], [0.068, 0.021, 0.007], [0.04, 0, 0.18]);
  p.loft(
    [
      [0.202, 0.083, 0.085],
      [0.234, 0.08, 0.084],
    ],
    white,
  );
}

function gauntlet(p: Part, s: number): void {
  p.ball(ink, [0, 0, 0], [0.072, 0.071, 0.073]);
  p.loft(
    [
      [0.011, 0.06, 0.06],
      [0.084, 0.081, 0.08],
      [0.181, 0.071, 0.067],
      [0.22, 0.061, 0.058],
      [0.235, 0.062, 0.061],
      [0.278, 0.05, 0.05],
    ],
    (i) => [ink, ember, white, aqua, ink][i],
  );
  p.loft(
    [
      [-0.045, 0.041, 0.031, 0, 0.069],
      [0.045, 0.072, 0.054, 0, 0.053],
      [0.173, 0.058, 0.042, 0, 0.046],
      [0.202, 0.046, 0.02, 0, 0.043],
    ],
    (i) => [cold, white, shell][i],
    undefined,
    undefined,
    10,
    0.55,
  );
  p.box(carbon, [0, 0.089, 0.098], [0.064, 0.074, 0.023], [-0.125, 0, 0]);
  p.box(aqua, [0, 0.101, 0.112], [0.036, 0.02, 0.009], [-0.125, 0, 0]);
  p.loft(
    [
      [0.255, 0.049, 0.048],
      [0.323, 0.058, 0.054],
      [0.368, 0.062, 0.044],
      [0.413, 0.047, 0.032, 0, -0.019],
      [0.431, 0.029, 0.023, 0, -0.039],
    ],
    (i) => [ink, carbon, ink, ink][i],
    undefined,
    undefined,
    10,
    0.54,
  );
  p.box(ember, [0, 0.324, 0.051], [0.109, 0.062, 0.02], [-0.11, 0, 0], 0.35);
  p.ball(ink, [s * 0.049, 0.338, -0.022], [0.023, 0.054, 0.028], [0.15, 0.24, s * 0.17]);
  for (let i = 0; i < 4; i++)
    p.ball(i === 0 ? white : steel, [(i - 1.5) * 0.027, 0.366, 0.031], [0.013, 0.023, 0.019]);
}


/** How wide a tail is at `u` (0 = shoulder, 1 = end), as a share of its width. */
function cutOf(cut: Tail['cut'], u: number): number {
  if (cut === 'silk') return (0.62 + 0.5 * u) * (u > 0.93 ? Math.max(0.12, (1 - u) / 0.07) : 1);
  if (cut === 'cape') return 1.06 + 0.42 * u - (u > 0.72 ? ((u - 0.72) / 0.28) * 1.32 : 0);
  if (cut === 'rope') return u > 0.9 ? 3.4 * sin(((1 - u) / 0.1) * PI * 0.5 + 0.55) : u > 0.3 && u < 0.34 ? 2.1 : 1;
  if (cut === 'blade') return u < 0.86 ? 0.75 + 0.5 * u : Math.max(0.02, ((1 - u) / 0.14) * 1.18);
  // A string with small flags.
  const k = (u * 6.999) % 1;
  return u < 0.08 ? 0.12 : k < 0.12 ? 0.1 : Math.max(0.1, 1 - (k - 0.12) * 1.16);
}

// Tails are travelling waves in the slipstream, worked out anew from the time, so a jump in time never tears them.
function cloth(root: THREE.Object3D, ghost: boolean, look: RiderLook, suit: Suit) {
  const SEG = 30;
  const count = look.tails.length * (SEG + 1) * 2;
  const g = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(3 * count), 3).setUsage(THREE.DynamicDrawUsage);
  const colors: number[] = [],
    indices: number[] = [];
  const widths = look.tails.map((t) => Array.from({ length: SEG + 1 }, (_, i) => cutOf(t.cut, i / SEG) * t.width));
  look.tails.forEach((t) => {
    for (let i = 0; i <= SEG; i++) {
      const j = colors.length / 3;
      const n = t.cut === 'kite' ? Math.floor((i / SEG) * 6.999) % t.colors.length : Math.min(t.colors.length - 1, Math.floor((i / SEG) * t.colors.length));
      const c = rgb(suit[t.colors[n]!]);
      colors.push(...c, ...c);
      if (i < SEG) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
  });
  g.setAttribute('position', xyz);
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  const mesh = new THREE.Mesh(g, lacquer(ghost, true));
  mesh.frustumCulled = false;
  mesh.name = 'Tails';
  root.add(mesh);
  return function update(t: number, origin: Vec, across: Vec, steer: number, air: number, rush: number): void {
    look.tails.forEach((tail, a) => {
      const [high, long, pace] = tail.wave;
      const flat = tail.cut === 'cape';
      const sx = origin.x + across.x * tail.at[0],
        sy = origin.y + across.y * tail.at[0] + tail.at[1],
        sz = origin.z + across.z * tail.at[0] + tail.at[2];
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG,
          shift = flat ? a * 0.22 : a * 1.65,
          phase = u * long - t * pace * (1 + rush * 0.35) + shift;
        const free = u * (1.25 - 0.25 * u);
        const x = sx + free * (tail.drift[0] + steer * 0.75 + 0.2 * sin(phase * 0.62));
        const y = sy + free * (tail.drift[1] - 0.18 - air * 0.42 + high * sin(phase) * 1.1 + 0.06 * cos(t * 9 - u * 4.2));
        const z = sz + u * tail.length * (0.9 + rush * 0.16);
        const twist = flat ? 0.16 * sin(phase * 0.7) : sin(phase * 0.8) * 0.8 + 0.3 + u * 0.4;
        const w = widths[a]![i]!;
        const j = (a * (SEG + 1) + i) * 2;
        xyz.setXYZ(j, x + w * cos(twist), y + w * sin(twist), z);
        xyz.setXYZ(j + 1, x - w * cos(twist), y - w * sin(twist), z - (tail.cut === 'kite' ? w * 0.4 : 0));
      }
    });
    xyz.needsUpdate = true;
    g.computeVertexNormals();
  };
}

function aim(mesh: THREE.Object3D, a: Vec, b: Vec, face: Vec, len: number): void {
  const y = b.clone().sub(a);
  mesh.scale.y = y.length() / len;
  y.normalize();
  const x = y.clone().cross(face).normalize();
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  mesh.position.copy(a);
}

// Two segment IK with the knee/elbow projected toward an explicit bend pole.
function bend(a: Vec, b: Vec, pole: Vec, l1: number, l2: number): Vec {
  const direction = b.clone().sub(a),
    d = Math.min(l1 + l2 - 0.0001, direction.length());
  direction.normalize();
  const h = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const rise = sqrt(Math.max(0, l1 * l1 - h * h));
  return a
    .clone()
    .addScaledVector(direction, h)
    .addScaledVector(pole.addScaledVector(direction, -pole.dot(direction)).normalize(), rise);
}

/** A courier on a board. */
export interface Rider {
  root: THREE.Group;
  /** time (s), signed carve -1..1 (right positive), airtime 0..1, compression 0..1, signed flair, and how hard one is pushed 0..1. */
  pose(time: number, steer?: number, air?: number, tuck?: number, style?: number, rush?: number): void;
  dispose(): void;
}
/** `suit`: a suit of the store, or `lark` = the courier's own colours. `ghost`: somebody else, drawn a little like glass. */
export function makeRider(id: RiderId, suit = 'lark', ghost = false): Rider {
  const look = RIDERS[id];
  const worn = suit === 'lark' ? look.suit : (SUITS[suit] ?? look.suit);
  ({ shell, ember, gold, white, wine } = worn);
  ink = look.dark;
  carbon = look.mid;
  const c = new THREE.Color(look.light);
  aqua = [c.r * 4 + 0.05, c.g * 4 + 0.05, c.b * 4 + 0.05];
  ice = [c.r * 3 + 2, c.g * 3 + 2, c.b * 3 + 2];
  const f = new THREE.Color(ember);
  fire = [f.r * 3.4 + 0.5, f.g * 3.4 + 0.08, f.b * 3.4 + 0.03];
  const root = new THREE.Group(),
    material = lacquer(ghost);
  root.name = id;
  const add = (name: string, build: (p: Part, s: number) => void, s = 0): THREE.Mesh => {
    const p = new Part();
    build(p, s);
    const m = p.mesh(material, name);
    root.add(m);
    return m;
  };
  const { tall, broad } = look;
  add('Maglev', (p) => { board(p); boardOf(id, p); });
  const pelvis = add('Belt', hips),
    chest = add('Fairing', (p) => { torso(p); gear(id, p); }),
    head = add('Beacon', (p) => HEADS[id](p));
  pelvis.scale.set(broad, tall, broad);
  chest.scale.set(broad, tall, broad);
  const thick = 0.55 + broad * 0.45;
  const L1 = 0.416 * tall,
    L2 = 0.393 * tall,
    A1 = 0.333 * tall,
    A2 = 0.28 * tall;
  const limbs = [-1, 1].map((s) => {
    const foot = add('Binding', boot, s);
    foot.position.set(0, 0.259, 0.391 * s);
    foot.rotation.y = s === 1 ? -1.77 : -1.105;
    foot.scale.set(thick, 1, thick);
    const limb = { s, foot, upper: add('Thigh', thigh, s), lower: add('Shin', shin, s), arm: add('Shoulder', sleeve, s), hand: add('Glove', gauntlet, s) };
    for (const m of [limb.upper, limb.lower, limb.arm, limb.hand]) m.scale.set(thick, 1, thick);
    return limb;
  });
  const stream = cloth(root, ghost, look, worn);
  const across = V(1, 0, 0);
  function pose(time: number, steer = 0, air = 0, tuck = 0, style = 0, rush = 0): void {
    const load = Math.abs(steer);
    const flex = 0.013 * sin(13 * time) + 0.008 * sin(23 * time + 2.7);
    const center = V(
      -0.09 + steer * 0.25 + style * 0.046,
      0.27 + (0.588 - 0.118 * tuck - 0.091 * load - 0.086 * air) * tall + flex - rush * 0.09,
      0.037 + 0.091 * tuck + 0.061 * air + 0.036 * style,
    );
    const lean = -0.42 - 0.24 * tuck - 0.073 * air + 0.037 * style + 0.017 * sin(time * 8.7) - rush * 0.3;
    const roll = -0.54 * steer + 0.18 * style;
    const turn = -0.851 + 0.24 * steer + 0.37 * style;
    pelvis.position.copy(center);
    pelvis.rotation.set(-0.105, -1.212 + 0.15 * steer + 0.16 * style, roll * 0.23, 'XZY');
    chest.position.copy(center);
    chest.rotation.set(lean, turn, roll, 'ZXY');
    const local = (x: number, y: number, z: number): Vec => V(x * broad, y * tall, z * broad).applyQuaternion(chest.quaternion).add(center);
    head.position.copy(local(0, 0.74, -0.053));
    head.rotation.set(0.106 - 0.097 * tuck + 0.055 * air + 0.025 * cos(time * 9) + rush * 0.24, -0.185 - steer * 0.71 + 0.12 * style, roll * 0.53, 'ZXY');
    across.set(1, 0, 0).applyQuaternion(chest.quaternion);
    stream(time, local(0, 0.5, 0.17), across, steer, air, rush);
    for (const { s, foot, upper, lower, arm, hand } of limbs) {
      const hip = V(0.116 * s * broad, -0.009, 0).applyQuaternion(pelvis.quaternion).add(center);
      const ankle = foot.position;
      const kneeDir = V(1, 0.37, s * 0.86 - 0.19 + steer * 0.25);
      const knee = bend(hip, ankle, kneeDir.clone(), L1, L2);
      aim(upper, hip, knee, kneeDir, 0.416);
      aim(lower, knee, ankle, kneeDir, 0.393);
      const shoulder = local(0.246 * s, 0.444, 0);
      const inside = Math.max(0, s * steer),
        outside = Math.max(0, -s * steer);
      const reach = V(
        s * (0.293 + 0.083 * load + 0.139 * air + 0.072 * style) - 0.147 * steer,
        -0.338 + 0.21 * tuck + 0.34 * outside - 0.19 * inside + 0.19 * air + s * 0.245 * style + 0.031 * sin(11 * time + s) + rush * 0.12,
        (s === 1 ? 0.422 : 0.063) + tuck * 0.087 + outside * 0.061 - air * 0.096 + rush * 0.22,
      );
      // Leading arm dips toward the binding in the air.
      if (s < 0) reach.lerp(ankle.clone().sub(shoulder), air * 0.84);
      reach.clampLength(0.24, A1 + A2 - 0.005);
      const wrist = shoulder.clone().add(reach);
      const elbow = bend(shoulder, wrist, V(s * 0.76, 0.13, 1), A1, A2);
      aim(arm, shoulder, elbow, V(s, 0.7, 0.38 * s), 0.333);
      aim(hand, elbow, wrist, V(s, 0.7, 0.14 * s), 0.28);
    }
  }
  pose(0);
  return {
    root,
    pose,
    dispose: () => root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }),
  };
}
