// Lark, a courier in split ceramic fairings. One merged mesh per moving part.
// In board space +Y is up and -Z is forward. Both nozzle centres are at
// (+/-.17, .105, 1.19); the underside of the magnetic skate is at the origin.
import * as THREE from 'three';

import { SUITS } from '../skins.ts';

/*
 * "Lark", the courier on the hoverboard (and her violet afterimage), of the "Subway Game" (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md).
 * Built procedurally from lofted shapes: no model or texture file. Both rider and ghost share one material each.
 */
/** A colour: a hex number, or linear r, g, b (above 1 means "glows": the shader draws it unlit). */
type Color = number | number[];
type Vec3 = [number, number, number];
type Vec = THREE.Vector3;
const V = (x: number, y: number, z: number): Vec => new THREE.Vector3(x, y, z);
const PI = Math.PI,
  { sin, cos, sqrt } = Math;
// The suit (skins.ts): changed by `makeRider` before its parts are built.
let { shell, ember, gold, white, wine } = SUITS.lark!;
const cold = 0xb6c7d4,
  ink = 0x111321,
  carbon = 0x282d40;
const steel = 0x596475,
  glass = 0x0a1827;
const aqua = [0.4, 3.6, 4.4],
  ice = [3, 5.1, 5.5],
  fire = [4.5, 0.53, 0.03];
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
      float l = dot(vColor,vec3(.55,.3,.15));
      float scan = .5 + .5 * sin(gl_FragCoord.y*1.77);
      outgoingLight = vec3(.44,.19,1.48) * (.64+l*.75+scan*.17)
                    + vec3(.86,.92,1.6) * (f+.084);
      diffuseColor.a = clamp(.32+.55*f+.38*l+scan*.08,.3,.94);`
      : `
      float f = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight += vec3(.23,.32,.41) * f;
      outgoingLight += vColor * .12;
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

// Sports helmet with a projecting chin, smoked glass, white fins and a
// wraparound retrieval beacon visible from the chase camera.
function helmet(p: Part): void {
  p.loft(
    [
      [-0.212, 0.103, 0.135, 0, -0.058],
      [-0.181, 0.153, 0.182, 0, -0.047],
      [-0.112, 0.185, 0.222, 0, -0.006],
      [-0.046, 0.202, 0.24, 0, 0.012],
      [0.052, 0.207, 0.238, 0, 0.018],
      [0.129, 0.191, 0.208, 0, 0.022],
      [0.18, 0.143, 0.157, 0, 0.024],
      [0.214, 0.084, 0.087, 0, 0.022],
      [0.222, 0.019, 0.029, 0, 0.014],
    ],
    (i) => [ink, white, ember, shell, shell, shell, shell, shell][i],
    undefined,
    undefined,
    28,
    0.85,
  );
  p.loft(
    [
      [-0.128, 0.142, 0.114, 0, -0.118],
      [-0.079, 0.199, 0.159, 0, -0.108],
      [0.039, 0.21, 0.174, 0, -0.093],
      [0.095, 0.187, 0.158, 0, -0.077],
      [0.112, 0.148, 0.146, 0, -0.071],
    ],
    (i) => [ink, glass, 0x183345, ink][i],
    undefined,
    undefined,
    28,
    0.72,
  );
  p.loft(
    [
      [-0.031, 0.208, 0.171, 0, -0.103],
      [-0.022, 0.209, 0.171, 0, -0.102],
    ],
    aqua,
    undefined,
    undefined,
    28,
    0.72,
  );
  p.loft(
    [
      [-0.14, 0.062, 0.067, 0, -0.103],
      [-0.052, 0.065, 0.08, 0, -0.114],
      [0.096, 0.063, 0.079, 0, -0.144],
      [0.174, 0.052, 0.062, 0, -0.096],
      [0.216, 0.044, 0.066, 0, -0.015],
      [0.224, 0.034, 0.041, 0, 0.021],
    ],
    white,
    undefined,
    undefined,
    12,
    0.35,
  );
  p.loft(
    [
      [-0.215, 0.039, 0.018, 0, -0.092],
      [-0.112, 0.039, 0.017, 0, -0.18],
      [0.017, 0.036, 0.011, 0, -0.215],
      [0.122, 0.031, 0.012, 0, -0.178],
      [0.197, 0.019, 0.011, 0, -0.118],
    ],
    white,
    [0, 0, 0],
    forward,
    8,
    0.39,
  );
  p.box(ink, [0, -0.155, -0.221], [0.122, 0.048, 0.025], [-0.24, 0, 0]);
  for (const s of [-1, 1]) {
    const caps: [number, number, Color][] = [
      [0.189, 0.103, ink],
      [0.203, 0.087, white],
      [0.213, 0.057, steel],
      [0.222, 0.043, ink],
      [0.232, 0.026, aqua],
    ];
    for (const [x, r, c] of caps) p.disk(c, [s * x, -0.022, 0.001], r, 0.022, [0, 0, PI / 2]);
    p.loft(
      [
        [-0.014, 0.014, 0.05, s * 0.181, -0.061],
        [0.11, 0.04, 0.067, s * 0.17, -0.063],
        [0.239, 0.026, 0.034, s * 0.156, -0.082],
        [0.304, 0.009, 0.008, s * 0.152, -0.101],
      ],
      (i) => (i === 2 ? ember : white),
      [0, 0, 0],
      forward,
      8,
      0.48,
    );
    p.box(white, [s * 0.129, -0.079, 0.19], [0.041, 0.091, 0.049], [-0.25, s * 0.59, 0.22 * s], 0.3);
    p.box(wine, [s * 0.099, 0.103, 0.197], [0.02, 0.056, 0.024], [-0.46, s * 0.51, -0.18 * s], 0.4);
  }
  p.loft(
    [
      [-0.066, 0.135, 0.05, 0, 0.204],
      [-0.037, 0.156, 0.052, 0, 0.209],
      [0.035, 0.156, 0.054, 0, 0.21],
      [0.05, 0.137, 0.047, 0, 0.205],
    ],
    (i) => [wine, ink, wine][i],
    undefined,
    undefined,
    20,
    0.7,
  );
  p.box(aqua, [0, -0.003, 0.258], [0.215, 0.022, 0.014]);
  p.box(ice, [0, -0.002, 0.267], [0.049, 0.014, 0.005]);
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

// Tails are analytic travelling waves in the slipstream, so seeking a replay
// never depends on a previous draw call.
function scarf(root: THREE.Object3D, ghost: boolean) {
  const segments = 27;
  const g = new THREE.BufferGeometry(),
    count = 4 * (segments + 1);
  const xyz = new THREE.BufferAttribute(new Float32Array(3 * count), 3).setUsage(THREE.DynamicDrawUsage);
  const colors: number[] = [],
    indices: number[] = [];
  for (let a = 0; a < 2; a++)
    for (let i = 0; i <= segments; i++) {
      const j = colors.length / 3;
      const c =
        i === segments - 4 || i === segments - 5
          ? white
          : i === segments - 6
            ? gold
            : i > segments - 4
              ? shell
              : a
                ? ember
                : shell;
      colors.push(...rgb(c), ...rgb(c));
      if (i < segments) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
  g.setAttribute('position', xyz);
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  const mesh = new THREE.Mesh(g, lacquer(ghost, true));
  mesh.frustumCulled = false;
  mesh.name = 'Slipstream pennants';
  root.add(mesh);
  return function update(t: number, origin: Vec, steer: number, air: number): void {
    for (let a = 0; a < 2; a++)
      for (let i = 0; i <= segments; i++) {
        const u = i / segments,
          phase = u * 10.9 - t * 19 + a * 1.65;
        const x = origin.x + u * ((a ? 0.32 : -0.42) + steer * 0.65 + 0.15 * sin(phase * 0.62));
        const y =
          origin.y +
          u * ((a ? 0.075 : 0.245) - air * 0.36 + 0.096 * sin(phase) + 0.064 * cos(t * 9 - u * 4.2));
        const z = origin.z + u * (a ? 1.29 : 1.76);
        const twist = sin(phase * 0.85) * 0.84 + 0.35 + u * 0.4;
        const w = (1 - 0.41 * u) * (a ? 0.052 : 0.081);
        const j = (a * (segments + 1) + i) * 2;
        xyz.setXYZ(j, x + w * cos(twist), y + w * sin(twist), z);
        xyz.setXYZ(j + 1, x - w * cos(twist), y - w * sin(twist), z - (i === segments ? 0.102 : 0));
      }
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

/**
 * Pose inputs are simulation time in seconds, signed carve (-1..1, right
 * positive), airtime weight (0..1), compression (0..1), and signed flair.
 * Rotate root externally to follow the ground frame, do rolls or yaw tricks.
 */
export interface Rider {
  root: THREE.Group;
  /** time (s), signed carve -1..1, airtime 0..1, compression 0..1, signed flair. */
  pose(time: number, steer?: number, air?: number, tuck?: number, style?: number): void;
}
export function makeRider(ghost = false, suit = 'lark'): Rider {
  ({ shell, ember, gold, white, wine } = (ghost ? undefined : SUITS[suit]) ?? SUITS.lark!);
  const root = new THREE.Group(),
    material = lacquer(ghost);
  root.name = ghost ? 'Afterimage' : 'Lark';
  const add = (name: string, build: (p: Part, s: number) => void, s = 0): THREE.Mesh => {
    const p = new Part();
    build(p, s);
    const m = p.mesh(material, name);
    root.add(m);
    return m;
  };
  add('Maglev', board);
  const pelvis = add('Belt', hips),
    chest = add('Fairing', torso),
    head = add('Beacon', helmet);
  const limbs = [-1, 1].map((s) => {
    const foot = add('Binding', boot, s);
    foot.position.set(0, 0.259, 0.391 * s);
    foot.rotation.y = s === 1 ? -1.77 : -1.105;
    return {
      s,
      foot,
      upper: add('Thigh', thigh, s),
      lower: add('Shin', shin, s),
      arm: add('Shoulder', sleeve, s),
      hand: add('Glove', gauntlet, s),
    };
  });
  const stream = scarf(root, ghost);
  function pose(time: number, steer = 0, air = 0, tuck = 0, style = 0): void {
    const load = Math.abs(steer);
    const flex = 0.013 * sin(13 * time) + 0.008 * sin(23 * time + 2.7);
    const center = V(
      -0.09 + steer * 0.25 + style * 0.046,
      0.858 - 0.118 * tuck - 0.091 * load - 0.086 * air + flex,
      0.037 + 0.091 * tuck + 0.061 * air + 0.036 * style,
    );
    const lean = -0.42 - 0.24 * tuck - 0.073 * air + 0.037 * style + 0.017 * sin(time * 8.7);
    const roll = -0.54 * steer + 0.18 * style;
    const turn = -0.851 + 0.24 * steer + 0.37 * style;
    pelvis.position.copy(center);
    pelvis.rotation.set(-0.105, -1.212 + 0.15 * steer + 0.16 * style, roll * 0.23, 'XZY');
    chest.position.copy(center);
    chest.rotation.set(lean, turn, roll, 'ZXY');
    const local = (x: number, y: number, z: number): Vec => V(x, y, z).applyQuaternion(chest.quaternion).add(center);
    head.position.copy(local(0, 0.728, -0.053));
    head.rotation.set(
      0.106 - 0.097 * tuck + 0.055 * air + 0.025 * cos(time * 9),
      -0.185 - steer * 0.71 + 0.12 * style,
      roll * 0.53,
      'ZXY',
    );
    stream(time, local(-0.064, 0.519, 0.154), steer, air);
    for (const { s, foot, upper, lower, arm, hand } of limbs) {
      const hip = V(0.116 * s, -0.009, 0)
        .applyQuaternion(pelvis.quaternion)
        .add(center);
      const ankle = foot.position;
      const kneeDir = V(1, 0.37, s * 0.86 - 0.19 + steer * 0.25);
      const knee = bend(hip, ankle, kneeDir.clone(), 0.416, 0.393);
      aim(upper, hip, knee, kneeDir, 0.416);
      aim(lower, knee, ankle, kneeDir, 0.393);
      const shoulder = local(0.246 * s, 0.444, 0);
      const inside = Math.max(0, s * steer),
        outside = Math.max(0, -s * steer);
      const reach = V(
        s * (0.293 + 0.083 * load + 0.139 * air + 0.072 * style) - 0.147 * steer,
        -0.338 +
          0.21 * tuck +
          0.34 * outside -
          0.19 * inside +
          0.19 * air +
          s * 0.245 * style +
          0.031 * sin(11 * time + s),
        (s === 1 ? 0.422 : 0.063) + tuck * 0.087 + outside * 0.061 - air * 0.096,
      );
      // Leading arm dips toward the binding in the air.
      if (s < 0) reach.lerp(ankle.clone().sub(shoulder), air * 0.84);
      reach.clampLength(0.24, 0.608);
      const wrist = shoulder.clone().add(reach);
      const elbow = bend(shoulder, wrist, V(s * 0.76, 0.13, 1), 0.333, 0.28);
      aim(arm, shoulder, elbow, V(s, 0.7, 0.38 * s), 0.333);
      aim(hand, elbow, wrist, V(s, 0.7, 0.14 * s), 0.28);
    }
  }
  pose(0);
  return { root, pose };
}
