import * as T from 'three';

import { smooth } from '../engine/math';
import type { VehicleShape, VehicleSpec } from '../engine/vehicles';
import type { RacingAssets } from './assets';
import { box, colored, merge, type RGB } from './materials';
import { buildPbrCar } from './pbrCar';
import type { CarStyle } from '../skins';

/**
 * VehicleVisuals. `buildCarModel` draws the real model of a car (`pbrCar.ts`, files in `assets/racing/cars`) and falls back to the
 * car built from code below when its files are missing or cannot be read.
 *
 * The procedural car (the bodies of phases 1 to 4, kept as the fallback):
 * The body is a loft of rounded cross-sections along the car (hood, roof line and tail differ per body style), with a glass
 * greenhouse, bumpers / skirts / diffuser, head and tail lights, exhausts and four wheels (tyre + rim + spokes) on steering pivots.
 *
 * Draw calls per car: paint, trim, glass, head lights, tail lights, 4 wheels = 9. Car-local axes: +z forward, +y up, +x LEFT
 * (three.js object space with heading θ: forward (sin θ, cos θ)); the car's origin is on the ground between the axles.
 */

export interface CarModel {
  root: T.Group;
  /** Rolls / pitches on the suspension. */
  body: T.Group;
  /** Front-left, front-right, rear-left, rear-right: `pivot` steers (front), `spin` rolls. */
  wheels: { pivot: T.Group; spin: T.Object3D; front: boolean }[];
  /** Car-local exhaust tips (for nitro flames / smoke) and rear wheel contact points (skid marks, tyre smoke). */
  exhausts: T.Vector3[];
  rearWheels: T.Vector3[];
  frontWheels: T.Vector3[];
  /** Height of the roof above the ground (m), for markers above the car. */
  top: number;
  setPaint(c: RGB): void;
  setBrake(on: boolean): void;
  setHeadlights(intensity: number): void;
  /** Hidden parts for distant cars (lights stay, wheels keep spinning off). */
  setDetail(full: boolean): void;
  /** Ghost look of another driver in a multiplayer race: see-through (1 = solid). */
  setOpacity(alpha: number): void;
  dispose(): void;
}

const TRIM: RGB = [0.02, 0.02, 0.025];
const CHROME: RGB = [0.6, 0.62, 0.66];

/** Roof / deck line of the lower body, u = 0 at the tail, 1 at the nose (share of the body height). */
function bodyLine(style: VehicleShape['style'], u: number): number {
  const tail = style === 'hatch' ? 0.95 : style === 'supercar' ? 0.8 : 0.86;
  const noseDrop = style === 'supercar' ? 0.42 : style === 'muscle' ? 0.25 : 0.36;
  const hoodStart = style === 'muscle' ? 0.72 : 0.62;
  return (tail + (1 - tail) * smooth(0, 0.12, u)) * (1 - noseDrop * smooth(hoodStart, 1, u)) * (1 - 0.18 * smooth(0, 0.03, 0.03 - u));
}
/** Width share along the body: narrower at bumper corners, fender bulges over the wheels. */
function bodyWidth(shape: VehicleShape, u: number): number {
  const ends = 0.86 + 0.14 * smooth(0, 0.1, u) * smooth(1, 0.88, u);
  const axle = (shape.length - shape.wheelbase) / 2 / shape.length;
  const bulge = Math.exp(-(((u - axle) / 0.07) ** 2)) + Math.exp(-(((u - (1 - axle)) / 0.07) ** 2));
  return ends * (0.95 + 0.05 * bulge);
}

/**
 * A closed loft: `sections` stations along z, each a rounded-rectangle ring (superellipse) of `ring` points.
 * `at(u)` gives the ring's centre height, half width, half height and the flattening of its bottom.
 */
function loft(stations: number, ring: number, zFrom: number, zTo: number, at: (u: number) => { y: number; hw: number; hh: number; tumble: number }): T.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const z = zFrom + (zTo - zFrom) * u;
    const s = at(u);
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const ex = 2 / 5; // superellipse exponent: boxy but rounded
      let x = Math.sign(ca) * Math.pow(Math.abs(ca), ex) * s.hw;
      const y = Math.sign(sa) * Math.pow(Math.abs(sa), ex) * s.hh;
      if (y > 0) x *= 1 - s.tumble * (y / s.hh); // the sides lean in toward the top
      pos.push(x, s.y + y, z);
    }
  }
  for (let i = 0; i < stations; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k,
        b = i * ring + ((k + 1) % ring),
        c = (i + 1) * ring + k,
        d = (i + 1) * ring + ((k + 1) % ring);
      idx.push(a, c, b, b, c, d);
    }
  }
  // Caps at both ends (fans around the end rings' centres).
  const capA = pos.length / 3;
  const s0 = at(0),
    s1 = at(1);
  pos.push(0, s0.y, zFrom);
  const capB = capA + 1;
  pos.push(0, s1.y, zTo);
  const last = stations * ring;
  for (let k = 0; k < ring; k++) {
    idx.push(capA, k, (k + 1) % ring);
    idx.push(capB, last + ((k + 1) % ring), last + k);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function wheelGeometry(r: number, width: number, rim: RGB): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  const tyre = new T.CylinderGeometry(r, r, width, 18, 1);
  tyre.rotateZ(Math.PI / 2);
  parts.push(colored(tyre, [0.025, 0.025, 0.03]));
  const disc = new T.CylinderGeometry(r * 0.66, r * 0.66, width + 0.02, 18, 1);
  disc.rotateZ(Math.PI / 2);
  parts.push(colored(disc, [0.08, 0.08, 0.09]));
  for (let k = 0; k < 5; k++) {
    const sp = new T.BoxGeometry(width + 0.04, r * 1.18, r * 0.16);
    sp.rotateX((k / 5) * Math.PI);
    parts.push(colored(sp, rim));
  }
  const hub = new T.CylinderGeometry(r * 0.16, r * 0.16, width + 0.06, 8, 1);
  hub.rotateZ(Math.PI / 2);
  parts.push(colored(hub, CHROME));
  return merge(parts);
}

export interface CarMaterials {
  paint: T.MeshPhongMaterial;
  trim: T.MeshPhongMaterial;
  glass: T.MeshPhongMaterial;
  head: T.MeshBasicMaterial;
  tail: T.MeshBasicMaterial;
  wheel: T.MeshPhongMaterial;
}

export interface CarLook {
  assets: RacingAssets;
  /** The followed car: full-size pictures, clear coat, brakes. */
  full: boolean;
  /** Strength of the sky's reflections. */
  envK: number;
  night: boolean;
  shadows: boolean;
  /** Wheels, livery and underglow I wear (only my own car). */
  style?: CarStyle;
}

export function buildCarModel(spec: VehicleSpec, paint: RGB, look: CarLook): CarModel {
  const car = look.assets.car(spec.id);
  if (car) {
    try {
      return buildPbrCar(spec, paint, look.assets.env, car, look);
    } catch {
      /* the procedural car below */
    }
  }
  return buildProceduralCarModel(spec, paint, null);
}

export function buildProceduralCarModel(spec: VehicleSpec, paint: RGB, env: T.CubeTexture | null): CarModel {
  const sh = spec.shape;
  const L = sh.length,
    W = sh.width,
    H = sh.height;
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const floor = sh.ride + 0.06;

  const mats: CarMaterials = {
    paint: new T.MeshPhongMaterial({ color: new T.Color(...paint), specular: new T.Color(0.55, 0.55, 0.55), shininess: 70, envMap: env, combine: T.MixOperation, reflectivity: 0.16 }),
    trim: new T.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: new T.Color(0.2, 0.2, 0.2), envMap: env, combine: T.MixOperation, reflectivity: 0.12 }),
    glass: new T.MeshPhongMaterial({ color: new T.Color(0.02, 0.03, 0.05), specular: new T.Color(1, 1, 1), shininess: 120, envMap: env, combine: T.MixOperation, reflectivity: 0.65 }),
    head: new T.MeshBasicMaterial({ color: new T.Color(1, 0.96, 0.85) }),
    tail: new T.MeshBasicMaterial({ color: new T.Color(0.5, 0.02, 0.02) }),
    wheel: new T.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: new T.Color(0.3, 0.3, 0.3), envMap: env, combine: T.MixOperation, reflectivity: 0.2 }),
  };

  // Lower body (paint).
  const hh = H / 2;
  const lower = loft(28, 20, -L / 2, L / 2, (u) => {
    const top = bodyLine(sh.style, u) * H;
    return { y: floor + top / 2, hw: (W / 2) * bodyWidth(sh, u), hh: top / 2, tumble: 0.08 };
  });
  const paintMesh = new T.Mesh(lower, mats.paint);
  body.add(paintMesh);

  // Greenhouse (glass) with a painted roof cap.
  const cabFront = L / 2 - sh.cabinStart * L;
  const cabRear = cabFront - sh.cabinLength * L;
  const fast = sh.style === 'supercar' || sh.style === 'coupe';
  const roofTop = (u: number) => {
    // u = 0 rear of the cabin, 1 = windshield base
    const rise = smooth(0, fast ? 0.42 : 0.18, u) * smooth(1, fast ? 0.62 : 0.7, u);
    return sh.cabinHeight * rise;
  };
  const deckAt = (z: number) => bodyLine(sh.style, (z + L / 2) / L) * H + floor;
  const glass = loft(18, 16, cabRear, cabFront, (u) => {
    const z = cabRear + (cabFront - cabRear) * u;
    const base = deckAt(z) - 0.06;
    const h = Math.max(0.02, roofTop(u));
    return { y: base + h / 2, hw: W * 0.43 * (1 - 0.06 * (1 - u)), hh: h / 2, tumble: 0.28 };
  });
  body.add(new T.Mesh(glass, mats.glass));
  const roofLen = (cabFront - cabRear) * (fast ? 0.32 : 0.5);
  const roofZ = cabRear + (cabFront - cabRear) * (fast ? 0.5 : 0.45);
  const roofY = deckAt(roofZ) - 0.06 + sh.cabinHeight;
  const roof = new T.BoxGeometry(W * 0.56, 0.04, roofLen);
  roof.translate(0, roofY - 0.01, roofZ);
  body.add(new T.Mesh(roof, mats.paint));

  // Trim: bumpers, skirts, diffuser, grille, mirrors, exhausts, optional spoiler.
  const trim: T.BufferGeometry[] = [];
  trim.push(box(W * 0.92, 0.14, 0.22, 0, floor + 0.06, L / 2 - 0.08, TRIM));
  trim.push(box(W * 0.6, H * 0.2, 0.05, 0, floor + H * 0.28, L / 2 - 0.03, [0.01, 0.01, 0.012]));
  trim.push(box(W * 0.92, 0.18, 0.22, 0, floor + 0.08, -L / 2 + 0.08, TRIM));
  trim.push(box(W * 0.7, 0.1, 0.3, 0, floor - 0.02, -L / 2 + 0.25, [0.04, 0.04, 0.045]));
  for (const side of [-1, 1]) {
    trim.push(box(0.06, 0.1, sh.wheelbase * 0.7, side * (W / 2 - 0.02), floor + 0.02, 0, TRIM));
    trim.push(box(0.18, 0.08, 0.12, side * (W * 0.5 + 0.04), deckAt(cabFront) + 0.12, cabFront - 0.2, TRIM));
  }
  const exhausts: T.Vector3[] = [];
  for (const side of sh.style === 'muscle' || sh.style === 'supercar' ? [-1, 1] : [1]) {
    const x = side * W * 0.28;
    const pipe = new T.CylinderGeometry(0.055, 0.055, 0.22, 10);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(x, floor + 0.06, -L / 2 - 0.02);
    trim.push(colored(pipe, CHROME));
    exhausts.push(new T.Vector3(x, floor + 0.06, -L / 2 - 0.14));
  }
  if (sh.spoiler) {
    const sy = deckAt(-L / 2 + 0.3) + 0.26;
    trim.push(box(W * 0.9, 0.04, 0.32, 0, sy, -L / 2 + 0.25, sh.accent));
    for (const side of [-1, 1]) trim.push(box(0.05, 0.24, 0.12, side * W * 0.3, sy - 0.13, -L / 2 + 0.3, TRIM));
  }
  // Accent stripe on the hood (muscle) or side line (others).
  if (sh.style === 'muscle') {
    const hood = loft(12, 12, L * 0.05, L / 2 - 0.15, (u) => {
      const z = L * 0.05 + (L / 2 - 0.15 - L * 0.05) * u;
      return { y: deckAt(z) + 0.004, hw: 0.18, hh: 0.006, tumble: 0 };
    });
    trim.push(colored(hood, sh.accent));
  } else {
    for (const side of [-1, 1]) trim.push(box(0.02, 0.05, L * 0.6, side * (W / 2 + 0.004) * 0.97, floor + H * 0.45, 0, sh.accent));
  }
  body.add(new T.Mesh(merge(trim), mats.trim));

  // Lights.
  const head: T.BufferGeometry[] = [];
  const noseY = floor + bodyLine(sh.style, 0.97) * H * 0.62;
  for (const side of [-1, 1]) head.push(box(W * 0.2, 0.07, 0.06, side * W * 0.32, noseY, L / 2 - 0.12, [1, 1, 1], 0.25));
  body.add(new T.Mesh(merge(head), mats.head));
  const tail: T.BufferGeometry[] = [];
  const tailY = floor + bodyLine(sh.style, 0.02) * H * 0.78;
  if (sh.style === 'sedan' || sh.style === 'supercar') tail.push(box(W * 0.84, 0.05, 0.04, 0, tailY, -L / 2 + 0.01, [1, 1, 1]));
  else for (const side of [-1, 1]) tail.push(box(W * 0.24, 0.08, 0.04, side * W * 0.3, tailY, -L / 2 + 0.01, [1, 1, 1]));
  body.add(new T.Mesh(merge(tail), mats.tail));

  // Wheels.
  const wheelGeo = wheelGeometry(sh.wheelRadius, 0.26, sh.accent);
  const wheels: CarModel['wheels'] = [];
  const frontWheels: T.Vector3[] = [];
  const rearWheels: T.Vector3[] = [];
  const track = W / 2 - 0.16;
  for (const [z, front] of [[sh.wheelbase / 2, true], [-sh.wheelbase / 2, false]] as const) {
    for (const side of [1, -1]) {
      const pivot = new T.Group();
      pivot.position.set(side * track, sh.wheelRadius, z);
      const spin = new T.Mesh(wheelGeo, mats.wheel);
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front });
      (front ? frontWheels : rearWheels).push(new T.Vector3(side * track, 0.02, z));
    }
  }
  void hh;

  let braking = false;
  let lightsOn = 1;
  const applyTail = () => mats.tail.color.setRGB(braking ? 1.6 : 0.35 + 0.25 * lightsOn, braking ? 0.06 : 0.02, braking ? 0.05 : 0.02);
  applyTail();
  return {
    root,
    body,
    wheels,
    exhausts,
    rearWheels,
    frontWheels,
    top: floor + H + sh.cabinHeight,
    setPaint: (c) => mats.paint.color.setRGB(c[0], c[1], c[2]),
    setBrake: (on) => {
      if (on !== braking) {
        braking = on;
        applyTail();
      }
    },
    setHeadlights: (k) => {
      lightsOn = k;
      mats.head.color.setRGB(0.6 + 0.6 * k, 0.58 + 0.56 * k, 0.5 + 0.45 * k);
      applyTail();
    },
    setDetail: (full) => {
      for (const w of wheels) w.spin.visible = full;
    },
    setOpacity: (alpha) => {
      for (const m of Object.values(mats)) {
        m.transparent = alpha < 1;
        m.opacity = alpha;
        m.depthWrite = alpha >= 1;
        m.needsUpdate = true;
      }
      // A see-through car on a dark circuit almost disappears: a ghost also glows faintly in its own paint.
      mats.paint.emissive.copy(mats.paint.color).multiplyScalar(alpha < 1 ? 0.5 : 0);
    },
    dispose: () => {
      lower.dispose();
      glass.dispose();
      roof.dispose();
      wheelGeo.dispose();
      root.traverse((o) => {
        const m = o as T.Mesh;
        if (m.isMesh && m.geometry !== wheelGeo) m.geometry.dispose();
      });
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
