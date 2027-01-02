import * as THREE from 'three';

import type { ClawLook } from '../skins';

/** What a piece is made of: dark steel, bright steel, light in the colour of the rope, gold, bone. */
const STEEL = 0;
const BRIGHT = 1;
const LIGHT = 2;
const GOLD = 3;
const BONE = 4;
type Piece = readonly [THREE.BufferGeometry, number];

/** Joins pieces into one geometry without an index; `part` says what each corner is made of. */
function join(pieces: readonly Piece[]): THREE.BufferGeometry {
  const at: number[] = [];
  const n: number[] = [];
  const of: number[] = [];
  for (const [g, part] of pieces) {
    const q = g.index ? g.toNonIndexed() : g;
    for (const v of q.attributes.position!.array) at.push(v);
    for (const v of q.attributes.normal!.array) n.push(v);
    for (let i = 0; i < q.attributes.position!.count; i += 1) of.push(part);
    q.dispose(); g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  out.setAttribute('part', new THREE.Float32BufferAttribute(of, 1));
  return out;
}

/** A tube along points that gets thinner (`r` along it); pointed when it ends in 0. */
function horn(points: readonly (readonly [number, number, number])[], r: (t: number) => number, sides = 8, steps = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, steps, 1, sides, false);
  const p = g.attributes.position!;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i += 1) { curve.getPointAt(i / steps, c); for (let j = 0; j <= sides; j += 1) { const k = i * (sides + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r(i / steps)).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  return g;
}
const around = (count: number, make: (i: number) => Piece[], off = 0): Piece[] => Array.from({ length: count }, (_, i) => make(i).map(([g, part]) => [g.rotateZ(((i + off) / count) * Math.PI * 2), part] as const)).flat();
const pipe = (r1: number, r2: number, long: number, z: number, sides = 12) => new THREE.CylinderGeometry(r1, r2, long, sides).rotateX(Math.PI / 2).translate(0, 0, z);
const ring = (r: number, thick: number, z: number, sides = 18) => new THREE.TorusGeometry(r, thick, 7, sides).translate(0, 0, z);
const ball = (r: number, x: number, y: number, z: number) => new THREE.SphereGeometry(r, 12, 9).translate(x, y, z);

/** The head of a hook, pointing along +z: what flies at the end of the rope. */
export function clawShape(look: ClawLook): THREE.BufferGeometry {
  if (look === 'anchor') {
    const arm = (s: number): Piece[] => [
      [horn([[0, 0, 0.34], [s * 0.2, 0, 0.3], [s * 0.34, 0, 0.14], [s * 0.38, 0, -0.06]], (t) => 0.062 - t * 0.022), STEEL],
      [new THREE.ConeGeometry(0.105, 0.24, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateX(-Math.PI / 2).translate(s * 0.37, 0, -0.1), BRIGHT],
    ];
    return join([[pipe(0.052, 0.062, 0.76, -0.04), STEEL], [pipe(0.036, 0.036, 0.5, -0.27).rotateY(Math.PI / 2).translate(0.27, 0, -0.27), BRIGHT], [ball(0.055, 0.25, 0, -0.27), GOLD], [ball(0.055, -0.25, 0, -0.27), GOLD], [ring(0.085, 0.026, -0.5).rotateY(0), BRIGHT], [ball(0.09, 0, 0, 0.36), LIGHT], ...arm(1), ...arm(-1)]);
  }
  if (look === 'star') {
    const star = (big: number, small: number) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i += 1) { const r = i % 2 ? small : big; const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]; if (i) s.lineTo(x, y); else s.moveTo(x, y); } return s; };
    return join([
      [new THREE.ExtrudeGeometry(star(0.36, 0.175), { depth: 0.06, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 2 }).translate(0, 0, -0.03), GOLD],
      [new THREE.ExtrudeGeometry(star(0.25, 0.12), { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -0.1), LIGHT],
      [pipe(0.05, 0.075, 0.2, -0.2), STEEL],
    ]);
  }
  if (look === 'hand') {
    const finger = (x: number, long: number): Piece[] => [
      [ball(0.062, x, 0.03, 0.2), BRIGHT],
      [horn([[x, 0.03, 0.2], [x * 1.08, 0.055, 0.2 + long * 0.45], [x * 1.1, 0.02, 0.2 + long * 0.8], [x * 1.06, -0.06, 0.2 + long]], (t) => 0.056 - t * 0.012), STEEL],
      [ball(0.046, x * 1.06, -0.06, 0.2 + long), LIGHT],
    ];
    return join([
      [new THREE.SphereGeometry(0.25, 14, 10).scale(0.98, 0.42, 0.9).translate(0, 0, 0.04), STEEL], [new THREE.SphereGeometry(0.12, 12, 8).scale(1, 0.4, 1).translate(0, 0.09, 0.03), LIGHT],
      ...finger(-0.17, 0.3), ...finger(-0.058, 0.36), ...finger(0.058, 0.36), ...finger(0.17, 0.31),
      [horn([[0.2, 0, -0.02], [0.31, 0.01, 0.08], [0.34, -0.02, 0.2], [0.31, -0.07, 0.28]], (t) => 0.06 - t * 0.014), STEEL], [ball(0.046, 0.31, -0.07, 0.28), LIGHT],
      [pipe(0.15, 0.17, 0.12, -0.22, 16), BRIGHT], [ring(0.165, 0.025, -0.28), GOLD],
    ]);
  }
  if (look === 'dragon') return join([
    [new THREE.SphereGeometry(0.15, 14, 10), LIGHT], [ring(0.155, 0.04, -0.03), GOLD], [pipe(0.13, 0.06, 0.24, -0.18), STEEL], [ring(0.075, 0.026, -0.32), GOLD],
    ...around(5, () => [[horn([[0, 0.14, -0.06], [0, 0.31, 0.06], [0, 0.34, 0.28], [0, 0.2, 0.5]], (t) => 0.066 * (1 - t) ** 0.75 + 0.002, 8, 12), BONE], [ball(0.075, 0, 0.16, -0.03), GOLD]] as Piece[]),
    ...around(5, () => [[horn([[0, 0.1, -0.1], [0, 0.22, -0.2], [0, 0.28, -0.36]], (t) => 0.04 * (1 - t) + 0.001, 6, 6), STEEL]] as Piece[], 0.5),
  ]);
  return join([
    [pipe(0.1, 0.065, 0.3, -0.12), STEEL], [ring(0.1, 0.028, 0.02), LIGHT], [ring(0.062, 0.022, -0.28), BRIGHT],
    ...around(3, () => [[horn([[0, 0.07, 0], [0, 0.27, 0.08], [0, 0.3, 0.26], [0, 0.15, 0.44]], (t) => 0.05 - t * 0.036), BRIGHT]] as Piece[]),
  ]);
}

/** Painted metal from one formula: no lamps, no picture. `tone` is the colour of the rope. */
export function clawMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'attribute float part; varying float p; varying vec3 n; varying vec3 w; void main() { p = part; vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; varying float p; varying vec3 n; varying vec3 w;
      void main() {
        vec3 m = normalize(n); vec3 eye = normalize(cameraPosition - w); vec3 r = reflect(-eye, m);
        vec3 col = p < 0.5 ? vec3(0.075, 0.085, 0.115) : p < 1.5 ? vec3(0.52, 0.57, 0.66) : p < 2.5 ? tone : p < 3.5 ? vec3(0.80, 0.47, 0.11) : vec3(0.72, 0.62, 0.46);
        float metal = p > 3.5 ? 0.25 : 1.0;
        // a street seen in metal: bright above, a band of light, dark below
        float sky = smoothstep(-0.25, 0.75, r.y) * 0.75 + smoothstep(0.06, 0.0, abs(r.y - 0.12)) * 0.7 + 0.16;
        float lit = 0.35 + 0.65 * max(dot(m, normalize(vec3(0.3, 0.85, 0.35))), 0.0);
        float rim = pow(1.0 - max(dot(m, eye), 0.0), 3.0);
        vec3 shown = col * mix(lit, sky * 1.35, metal) + vec3(1.0, 0.95, 0.9) * pow(max(dot(r, normalize(vec3(0.3, 0.85, 0.35))), 0.0), 40.0) * 0.9 + tone * rim * 0.55;
        if (p > 1.5 && p < 2.5) shown = tone * (1.15 + rim * 0.9) + vec3(0.35) * pow(max(dot(m, eye), 0.0), 6.0);
        gl_FragColor = vec4(shown, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
