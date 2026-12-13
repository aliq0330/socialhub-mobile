import * as T from 'three';

/*
 * The city, deck, hazards and landmarks of the "Subway Game" (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md). Everything is built once
 * from vertex-coloured batches; nothing is loaded from a file.
 */
import {
  V,
  Y,
  axes,
  L,
  PI,
  sin,
  cos,
  C,
  gaps,
  jaws,
  jawEdge,
  cuts,
  cutterAngle,
  clamp,
  mix,
  smooth,
  road,
  type RoadPoint,
} from '../engine/course.ts';
import type { Pose, Run } from '../engine/sim.ts';
const ivory = 0xf8dfaa,
  gold = 0xd78836,
  amber = [3.6, 1.34, 0.15],
  milk = [3.4, 2.56, 1.26],
  night = 0x122139,
  iron = 0x294055,
  cream = 0xbcaa88,
  keel = 0x091729,
  danger = [5, 0.047, 0.009],
  scarlet = 0xe2301a;
const box = new T.BoxGeometry(),
  shaft = new T.CylinderGeometry(1, 1, 1, 16),
  spike = new T.CylinderGeometry(0.02, 1, 1, 8);
/** A colour: a hex number, or linear r, g, b (above 1 means "glows": the shader draws it unlit). */
type Color = number | number[];
type Vec = T.Vector3;
const colors = new Map<Color, number[]>();
function tint(c: Color): number[] {
  if (!colors.has(c)) colors.set(c, Array.isArray(c) ? c : new T.Color(c).toArray());
  return colors.get(c)!;
}
// Build faceted architecture in one vertex-colored batch per moving part.
class Batch {
  pos: number[] = [];
  col: number[] = [];
  ids: number[] = [];
  pieces: number[] = [];
  tag: number[] = [0, 0, 0, 0];
  segments = false;
  point(p: Vec, c: Color): void {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(...tint(c));
    if (this.segments) this.pieces.push(...this.tag);
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, color: Color): void {
    const i = this.pos.length / 3;
    this.point(a, color);
    this.point(b, color);
    this.point(c, color);
    this.point(d, color);
    this.ids.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  solid(geo: T.BufferGeometry, c: Color, p: Vec, s: Vec, q?: T.Quaternion): void {
    const a = geo.attributes.position!;
    let base = this.pos.length / 3;
    for (let i = 0; i < a.count; i++) {
      const v = V().fromBufferAttribute(a, i).multiply(s);
      if (q) v.applyQuaternion(q);
      this.point(v.add(p), c);
    }
    for (const i of geo.index!.array) this.ids.push(base + i);
  }
  box(c: Color, p: Vec, s: Vec, q?: T.Quaternion): void {
    this.solid(box, c, p, s, q);
  }
  mesh(parent: T.Object3D): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    if (this.segments) g.setAttribute('piece', new T.Float32BufferAttribute(this.pieces, 4));
    g.setIndex(this.ids);
    g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.66,
      metalness: 0.12,
      side: T.DoubleSide,
    });
    const collapse = { value: -1 };
    const moving = this.segments;
    m.customProgramCacheKey = () => (moving ? 'shear' : 'brass');
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(max(vColor.r,max(vColor.g,vColor.b))>1.05)outgoingLight=vColor;
      outgoingLight+=vColor*.06;
      #include <opaque_fragment>`,
      );
      if (moving) {
        s.uniforms.collapse = collapse;
        s.vertexShader =
          'attribute vec4 piece;uniform float collapse;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `
      vec3 transformed=position;
      float k=max(0.,collapse-min(.43,piece.w*.0024));
      float h=sin(piece.w*36.71);
      float a=k*(2.+h*4.);
      vec3 v=(position-piece.xyz)*(1.-smoothstep(.44,1.31,k));
      v.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xy;
      transformed=piece.xyz+v+vec3(h*14.*k,-k*8.-k*k*47.,cos(piece.w)*k*19.);
      `,
          );
      }
    };
    const mesh = new T.Mesh(g, m);
    mesh.userData.collapse = collapse;
    parent.add(mesh);
    return mesh;
  }
}
type Pt = Pick<RoadPoint, 'p' | 'r' | 'u'>;
const rot = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
function buildDeck(scene: T.Object3D) {
  const b = new Batch();
  b.segments = true;
  const divs = 400;
  for (let i = 0; i < divs; i++) {
    const s = (i * L) / divs,
      e = ((i + 1) * L) / divs;
    if (gaps.some(([a, z]) => s >= a && s < z)) continue;
    const a = road(s),
      d = road(e),
      mid = road((s + e) / 2);
    b.tag = [...mid.p.toArray(), s];
    function pt(o: Pt, l = 0, h = 0): Vec {
      return o.p
        .clone()
        .addScaledVector(o.r, l)
        .addScaledVector(o.u, h - 0.22);
    }
    function stripe(l: number, r: number, h: number, col: Color, shift = 0): void {
      b.quad(
        pt(a, l * a.w, h),
        pt(a, r * a.w, h),
        pt(d, r * d.w + shift, h),
        pt(d, l * d.w + shift, h),
        col,
      );
    }
    stripe(-1, 1, 0, i % 2 ? 0x365466 : 0x385668);
    stripe(-0.67, 0.67, 0.009, i % 4 ? 0x26364c : 0x293d53);
    stripe(-0.85, 0.85, -0.54, night);
    for (const sign of [-1, 1]) {
      const w = sign * mid.w;
      b.quad(
        pt(a, sign * a.w),
        pt(d, sign * d.w),
        pt(d, 0.85 * sign * d.w, -0.54),
        pt(a, 0.85 * sign * a.w, -0.54),
        iron,
      );
      stripe(0.675 * sign, 0.69 * sign, 0.016, cream);
      stripe(0.83 * sign, 0.96 * sign, 0.021, i % 8 >= 6 ? gold : ivory);
      stripe(0.967 * sign, sign, 0.027, i % 7 ? amber : keel);
      stripe(0.35 * sign, 0.36 * sign, 0.016, 0x597280);
      if (i % 4 === 0) {
        b.box(gold, pt(mid, 0.91 * w, -0.31), V(0.37, 0.76, 0.26), mid.q);
        b.box(milk, pt(mid, 0.91 * w, 0.16), V(0.14, 0.32, 0.11), mid.q);
      }
      if (i % 7 === 0) b.box(ivory, pt(mid, 0.76 * w, 0.028), V(0.096, 0.011, 1.14), mid.q);
      if (i % 9 === 0 && i > 0) {
        b.box(iron, pt(mid, 1.06 * w, 0.67), V(0.28, 2.55, 0.4), mid.q);
        b.box(amber, pt(mid, 1.06 * w, 1.35), V(0.3, 0.91, 0.42), mid.q);
      }
      if (gaps.some(([v]) => v - s > 1 && v - s < 18) && i % 2 === 0)
        b.quad(
          pt(a, sign * 1.52, 0.04),
          pt(a, sign * 2.14, 0.04),
          pt(d, sign * 0.44, 0.04),
          pt(d, 0, 0.04),
          amber,
        );
    }
    b.box(keel, pt(a, 0, 0.012), V(a.w * 1.99, 0.014, i % 4 ? 0.023 : 0.08), a.q);
    if (i % 4 === 0) {
      b.box(iron, pt(mid, 0, -0.6), V(mid.w * 1.87, 0.31, 0.81), mid.q);
      b.box(gold, pt(mid, 0, -0.77), V(0.75, 0.6, 2.21), mid.q);
    }
  }
  return b.mesh(scene);
}
function ring(batch: Batch, r: number, w: number, z: number, depth: number, c: Color, steps = 96): void {
  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) * 2 * PI) / steps;
    batch.box(
      c,
      V(-sin(a) * r, cos(a) * r, z),
      V((r + w * 0.39) * 2 * Math.tan(PI / steps), w, depth),
      rot(0, 0, a),
    );
  }
}
function landmark(scene: T.Object3D) {
  const b = new Batch(),
    d = new Batch();
  // The sun clock: an escapement the size of a cathedral, turning around the knot.
  ring(b, 38, 2.1, 0, 3.6, night);
  ring(b, 36.9, 0.36, 0, 3.9, gold);
  ring(b, 36.56, 0.22, 0, 3.91, amber);
  for (let z of [-1.86, 1.86]) {
    ring(b, 38.6, 0.27, z, 0.28, ivory);
    ring(b, 37.5, 0.59, z, 0.24, gold);
  }
  ring(b, 42, 0.26, 0, 0.31, milk);
  ring(b, 45, 0.6, 0, 0.71, gold);
  ring(d, 33, 0.18, 0, 0.21, amber);
  for (let i = 0; i < 72; i++) {
    let a = (i * PI) / 36,
      Q = rot(0, 0, a);
    const at = (y: number, z = 0): Vec => V(-sin(a) * y, cos(a) * y, z);
    d.box(i % 3 === 0 ? milk : gold, at(34.05), V(0.28, i % 3 === 0 ? 2.6 : 1.2, 0.52), Q);
    b.box(i % 3 === 0 ? gold : cream, at(39.9), V(0.92, 2.3, 0.99), Q);
    if (i % 6 === 0) {
      const l = i % 18 ? 8 : 23;
      b.box(iron, at(43), V(2.7, 9, 2.2), Q);
      b.solid(spike, gold, at(47 + l / 2), V(2.7, l, 1.85), Q);
      for (let z of [-1.5, 1.5]) {
        b.box(amber, at(43, z), V(0.56, 8, 0.36), Q);
        b.box(ivory, at(38.1, z * 1.4), V(3.23, 3.23, 0.38), rot(0, 0, a + PI / 4));
        b.box(night, at(38.1, z * 1.6), V(2.43, 2.43, 0.48), rot(0, 0, a + PI / 4));
        b.box(amber, at(38.1, z * 1.81), V(1.5, 1.5, 0.4), rot(0, 0, a + PI / 4));
      }
    }
  }
  const root = new T.Group();
  scene.add(root);
  root.position.set(2, 10, -100);
  root.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.89, -0.455, 0).normalize());
  b.mesh(root);
  return d.mesh(root);
}
function metropolis(scene: T.Object3D): void {
  const b = new Batch();
  function tower(x: number, z: number, r: number, y: number): void {
    const base = -282;
    const cyl = (c: Color, Y: number, R: number, h: number): void => b.solid(shaft, c, V(x, Y, z), V(R, h, R));
    cyl(night, (base + y) / 2, r, y - base);
    for (let i = 0; i < 16; i++) {
      let a = (PI * i) / 8;
      const at = (d: number, h: number): Vec => V(x + sin(a) * d, h, z + cos(a) * d);
      const top = y - (i % 2) * r;
      b.box(
        i % 2 ? iron : 0x355567,
        at(r * 0.97, (base + top) / 2),
        V(0.16 * r, top - base, r * 0.19),
        rot(0, a),
      );
      b.box(i % 2 ? gold : cream, at(r * 1.071, top - 4 * r), V(0.042 * r, 8 * r, 0.03 * r), rot(0, a));
      b.box(
        i % 2 ? amber : ivory,
        at(r * 1.076, top - 0.5 * r),
        V(0.06 * r, 1.0 * r, 0.05 * r),
        rot(0, a),
      );
    }
    for (let h of [y, y - 4 * r, y - 11 * r, y - 14 * r]) {
      cyl(iron, h, r * 1.13, 0.44 * r);
      cyl(gold, h + 0.27 * r, r * 1.18, 0.11 * r);
      cyl(amber, h - 0.14 * r, 1.15 * r, 0.044 * r);
    }
    cyl(cream, y + 0.4 * r, r * 0.89, r * 0.6);
    b.solid(spike, night, V(x, y + 1.88 * r, z), V(0.9 * r, 2.6 * r, 0.9 * r));
    b.solid(spike, gold, V(x, y + 3.4 * r, z), V(0.33 * r, 2.8 * r, 0.33 * r));
  }
  const towers: [number, number, number, number][] = [
    [-29, 13, 23, 148],
    [3, 25, 9, 41],
    [38, 6, 12, 26],
    [85, 36, 17, 73],
    [130, -15, 8, 14],
    [-75, 42, 13, 7],
    [-99, -2, 9, 92],
    [-68, -17, 8, 21],
    [54, -37, 9, -57],
    [56, 116, 10, 38],
    [-43, 124, 16, 87],
    [-124, 116, 15, 22],
    [-173, 26, 13, 90],
    [-166, -65, 11, 42],
    [-114, -106, 13, 32],
    [105, -182, 8, -60],
    [201, -54, 11, 39],
    [214, 36, 26, 113],
    [152, 130, 12, 35],
  ];
  for (const a of towers) tower(a[0], a[1], a[2], a[3]);
  // Suspended obelisks define the salom, even after the deck breaks.
  for (let i = 0; i < 56; i++) {
    let s = ((i + 0.5) * L) / 56;
    if ((s > C[15]! && s < C[36]!) || s < 65 || s > L - 70) continue;
    let { p, u, r, q } = road(s),
      side = i % 2 ? 1 : -1;
    p.addScaledVector(r, side * 9.55).addScaledVector(u, -4.8);
    b.box(iron, p, V(1.41, 12.6, 1.26), q);
    b.box(gold, p.clone().addScaledVector(u, 5.2), V(1.61, 1.73, 1.49), q);
    b.box(amber, p.clone().addScaledVector(u, 6.46), V(0.97, 0.91, 0.94), q);
    b.solid(
      spike,
      night,
      p.clone().addScaledVector(u, -10.6),
      V(0.97, 9, 0.97),
      q.clone().multiply(rot(PI)),
    );
  }
  b.mesh(scene);
}
function finishGate(scene: T.Object3D) {
  const b = new Batch(),
    c = new Batch();
  ring(b, 8.4, 0.92, 0, 1.1, night, 48);
  ring(b, 7.88, 0.16, 0, 1.21, amber, 48);
  ring(b, 8.91, 0.16, 0, 1.21, gold, 48);
  for (let i = 0; i < 48; i++) {
    let a = (i * PI) / 24;
    for (let j = 0; j < 2; j++)
      for (let side of [-1, 1]) {
        let r = 8.17 + 0.45 * j;
        b.box(
          (i + j) % 2 ? ivory : keel,
          V(-sin(a) * r, cos(a) * r, 0.561 * side),
          V(1.09, 0.43, 0.07),
          rot(0, 0, a),
        );
      }
  }
  for (let s of [-1, 1]) {
    b.box(gold, V(s * 8.6, -3, 0), V(1.65, 19, 2));
    b.box(milk, V(s * 7.71, -2.3, 0), V(0.18, 16, 1.32));
    for (let k = 0; k < 4; k++) b.box(iron, V(s * (9 + k), -0.2, 0), V(0.95, 19 - 2 * k, 1.3));
    for (let k = 0; k < 12; k++) c.box(amber, V(7 * s, -7 + k * 1.24, 0), V(0.25, 1.14, 0.34));
  }
  const root = new T.Group();
  scene.add(root);
  root.position.copy(road(0).p);
  root.position.y += 1;
  root.rotation.y = PI / 2;
  b.mesh(root);
  return c.mesh(root);
}
function hazard(cut = false): T.Group {
  const b = new Batch(),
    o = new T.Group();
  if (!cut) {
    b.box(night, V(4.5, 2.07, 0), V(8.7, 4.76, 2.41));
    for (const z of [-1, 1]) {
      b.box(0xad2520, V(3.64, 2.32, 1.21 * z), V(6.8, 4.31, 0.26));
      for (let i = 0; i < 7; i++)
        b.box(i % 2 ? night : scarlet, V(3.54, 0.47 + i * 0.59, 1.38 * z), V(6.68, 0.49, 0.28));
      for (let i = 0; i < 3; i++)
        for (let h of [-1, 1])
          b.box(
            i ? ivory : danger,
            V(1.42 + i * 1.46, 2.21 + h * 0.79, z * 1.59),
            V(0.35, 2.17, 0.18),
            rot(0, 0, -h * 0.73),
          );
    }
    b.box(danger, V(0.085, 2.27, 0), V(0.21, 4.87, 2.96));
    b.box(0x771423, V(0.3, 2.35, 0), V(0.25, 5.6, 2.78));
    b.box(iron, V(6, 3, 0), V(1.8, 8.13, 3.64));
  } else {
    // One moving fan-shaped guillotine. The glowing inner arc defines the lethal sector.
    for (let i = -5; i <= 5; i++) {
      let a = i * 0.149;
      const at = (r: number, z = 0): Vec => V(-sin(a) * r, cos(a) * r, z),
        q = rot(0, 0, a);
      b.box(i % 2 ? scarlet : night, at(2.89), V(0.46, 3.34, 0.52), q);
      b.box(iron, at(4.77), V(0.81, 0.89, 0.82), q);
      b.box(danger, at(1.72), V(0.13, 2.52, 0.59), q);
      for (let z of [-1, 1]) b.box(danger, at(3.7, z * 0.48), V(0.63, 0.22, 0.16), q);
      if (i % 2 === 0) b.box(gold, at(4.67), V(0.32, 1.31, 1.05), q);
    }
    for (let j of [-1, 1]) {
      const a = 0.794 * j;
      b.box(danger, V(-sin(a) * 2.72, cos(a) * 2.72, 0), V(0.104, 4.65, 0.67), rot(0, 0, a));
    }
  }
  b.mesh(o);
  return o;
}
/** The moving parts of the course (rams, blades, deck collapse, finish gate), updated once per frame. */
export type CityUpdate = (g: Run, t: number, cam: T.Camera) => void;
export function makeCity(scene: T.Object3D): CityUpdate {
  const deck = buildDeck(scene),
    clock = landmark(scene),
    line = finishGate(scene);
  metropolis(scene);
  const rams: T.Group[] = [],
    blades: T.Group[] = [];
  for (let n = 0; n < jaws.length; n++) {
    let b = hazard();
    rams.push(b);
    scene.add(b);
  }
  for (const c of cuts) {
    let b = hazard(true);
    blades.push(b);
    scene.add(b);
  }
  let last: Run | null = null,
    locked: Pose[] = [];
  return function update(g, t) {
    const elapsed = t - (g.gate ?? 100);
    deck.visible = elapsed < 1.79;
    deck.userData.collapse.value = elapsed;
    clock.rotation.z = 0.24 * t;
    line.visible = g.mode === 'done' ? sin(35 * t) > 0 : true;
    rams.forEach((b, i) => {
      const j = jaws[i]!,
        [s, a] = j,
        r = road(s);
      b.visible = elapsed < 0.5;
      b.position.copy(r.p).addScaledVector(r.r, a * jawEdge(j, t));
      b.quaternion.copy(r.q);
      b.scale.x = -a;
      if (elapsed > 0) b.position.y -= elapsed * elapsed * 103;
    });
    if (g.gate && last !== g) {
      last = g;
      locked = cuts.map(([s]) => g.sample(s));
    }
    blades.forEach((b, i) => {
      b.visible = elapsed > 0.03;
      if (!b.visible) return;
      const v = locked[i]!;
      b.position.copy(v.p);
      b.quaternion.copy(v.q).multiply(rot(0, 0, -cutterAngle(cuts[i]!, t)));
      b.scale.setScalar(smooth(0.03, 0.57, elapsed));
    });
  };
}
