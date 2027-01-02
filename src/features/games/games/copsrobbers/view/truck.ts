import * as THREE from 'three';

import { putMatrix } from '../../../kit/stage/instances';
import { CASTS } from '../../../kit/stage/castShadow';
import { floorAt } from '../engine/town';
import { LAP, TRUCK, placeOf, stands, type Truck } from '../engine/truck';

import type { Fine } from './fine';
import { Lump, bar } from './things';

/** The gang's old truck, made of a few boxes: green cab, wooden sides, the gold that was brought home lies in it. Five draw calls. */
const PILE = 18;
const box = (w: number, h: number, l: number, x: number, y: number, z: number, lean = 0): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(w, h, l); if (lean) g.rotateX(lean); return g.translate(x, y, z); };

function body(): THREE.BufferGeometry {
  const [green, dark, cream, wood, plank, iron, glass, chrome] = ['#2F7A62', '#235C4A', '#F1E3C2', '#A8703F', '#8C5A30', '#2B2F36', '#1C2A38', '#C9CFD6'];
  const l = new Lump();
  l.add(box(1.3, 0.16, 3.9, 0, 0.56, 0), iron!);
  // bonnet, mudguards, cab with a light roof
  l.add(box(1.06, 0.5, 0.86, 0, 0.92, 1.55), green!).add(box(0.94, 0.12, 0.8, 0, 1.2, 1.53), green!);
  for (const s of [-1, 1]) l.add(box(0.34, 0.2, 0.92, s * 0.7, 0.84, 1.4), dark!).add(box(0.3, 0.16, 0.3, s * 0.7, 0.7, 0.88), dark!).add(box(0.3, 0.12, 0.86, s * 0.72, 0.82, -1.28), dark!);
  l.add(box(1.6, 0.66, 0.96, 0, 1.0, 0.68), green!).add(box(1.48, 0.62, 0.84, 0, 1.58, 0.64), green!).add(box(1.58, 0.1, 1.0, 0, 1.93, 0.65), cream!).add(box(1.3, 0.08, 0.8, 0, 2.01, 0.64), cream!);
  l.add(box(1.28, 0.42, 0.04, 0, 1.6, 1.07), glass!).add(box(1.1, 0.32, 0.04, 0, 1.62, 0.21), glass!);
  for (const s of [-1, 1]) l.add(box(0.04, 0.4, 0.58, s * 0.745, 1.6, 0.66), glass!).add(box(0.05, 0.05, 0.16, s * 0.82, 1.14, 0.42), chrome!).add(box(0.05, 0.22, 0.14, s * 0.9, 1.56, 1.06), iron!);
  l.add(box(0.7, 0.42, 0.05, 0, 0.92, 2.0), chrome!); for (let i = 0; i < 5; i += 1) l.add(box(0.05, 0.36, 0.06, -0.24 + i * 0.12, 0.92, 2.01), iron!);
  l.add(box(1.56, 0.13, 0.1, 0, 0.58, 2.02), chrome!);
  // the floor of the back and three planks on every side
  l.add(box(1.7, 0.1, 2.24, 0, 0.84, -0.93), plank!);
  for (let i = 0; i < 3; i += 1) { const y = 1.0 + i * 0.2; for (const s of [-1, 1]) l.add(box(0.06, 0.15, 2.24, s * 0.83, y, -0.93), i % 2 ? plank! : wood!); l.add(box(1.7, 0.15, 0.06, 0, y, 0.16), wood!); if (i < 2) l.add(box(1.7, 0.15, 0.06, 0, y, -2.02), i % 2 ? plank! : wood!); }
  for (const s of [-1, 1]) for (const z of [0.1, -0.93, -1.98]) l.add(box(0.05, 0.62, 0.09, s * 0.87, 1.15, z), iron!);
  // the exhaust
  l.add(box(0.1, 0.1, 0.5, 0.5, 0.42, -1.88), iron!);
  return l.geometry();
}

export function createTruck(night: boolean, fine: Fine | null = null) {
  const group = new THREE.Group();
  group.name = 'truck'; // i18n-ignore: name in the scene
  group.visible = false;
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const sky = new THREE.Color(1, 1, 1);
  fine?.body(paint, sky, true);
  const car = new THREE.Mesh(body(), paint);
  const wheel = new Lump().add(new THREE.CylinderGeometry(0.37, 0.37, 0.22, 14).rotateZ(Math.PI / 2), '#22252B').add(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 8).rotateZ(Math.PI / 2), '#F1E3C2').add(new THREE.BoxGeometry(0.25, 0.08, 0.3), '#7D848F').geometry();
  const wheels = new THREE.InstancedMesh(wheel, paint, 4);
  const lamps = new THREE.Mesh(new Lump().add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10).rotateX(Math.PI / 2).translate(-0.56, 0.98, 1.95), '#FFE9B0').add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10).rotateX(Math.PI / 2).translate(0.56, 0.98, 1.95), '#FFE9B0').add(box(0.12, 0.1, 0.05, -0.7, 0.74, -2.05), '#FF3B30').add(box(0.12, 0.1, 0.05, 0.7, 0.74, -2.05), '#FF3B30').geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const gold = new THREE.InstancedMesh(new Lump().add(bar(0, 0, 0, 0), '#FFC02E').geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#5A3600') }), PILE);
  gold.count = 0;
  // the shadow under it and, at night, the light in front of it, in one piece
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).scale(9, 1, 16).translate(0, 0.03, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, uniforms: { shine: { value: night ? 1 : 0 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float shine; varying vec2 p;
      void main() {
        vec2 q = max(abs(p) - vec2(0.72, 1.85), 0.0); float dark = 0.62 * (1.0 - smoothstep(0.0, 0.55, length(q)));
        float far = p.y - 2.0; float cone = smoothstep(0.0, 0.7, far) * (1.0 - smoothstep(3.0, 7.8, far)) * (1.0 - smoothstep(0.35, 1.0, abs(p.x) / (0.9 + max(far, 0.0) * 0.4)));
        float glow = cone * 0.30 * shine; float a = max(dark, glow);
        if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.80, 0.48) * step(dark, glow), a);
        #include <colorspace_fragment>
      }`,
  }));
  ground.renderOrder = 1;
  group.add(ground, car, wheels, lamps, gold);
  for (const m of [car, wheels, lamps, gold, ground]) m.frustumCulled = false;
  if (fine) for (const m of [car, wheels, gold]) m.layers.enable(CASTS);

  const o = new THREE.Object3D();
  for (let i = 0; i < PILE; i += 1) { const row = Math.floor(i / 9); const n = i % 9; o.position.set(-0.45 + (n % 3) * 0.45, 0.9 + row * 0.13, -0.3 - Math.floor(n / 3) * 0.55); o.rotation.set(0, Math.sin(i * 5) * 0.35, 0); o.scale.setScalar(1.75); o.updateMatrix(); putMatrix(gold, i, o.matrix); }
  let at = -1;
  let turn = 0;
  let shake = 0;
  /** Where it is seen now: a little behind or ahead of the last word of the server, so that it runs smoothly. */
  const now = { x: 0, y: 0, z: 0, r: 0, drives: false, shown: false };
  return {
    group, now,
    update(dt: number, v: Truck | null, driving: boolean, loot: number, light: THREE.Color, time: number, motion: boolean): void {
      group.visible = now.shown = !!v;
      if (!v) return;
      let off = v.at - at;
      off -= Math.round(off / LAP) * LAP;
      now.drives = driving && !stands(v);
      if (at < 0 || Math.abs(off) > 3) at = v.at;
      else { const go = now.drives ? TRUCK.speed * dt : 0; at += go + (off - go) * Math.min(1, dt * 5); turn += now.drives ? (TRUCK.speed * dt) / 0.37 : 0; }
      const [x, z, r] = placeOf(at);
      let bend = r - now.r;
      bend -= Math.round(bend / (Math.PI * 2)) * Math.PI * 2;
      now.x = x; now.z = z; now.y = floorAt(x, z, 0); now.r += bend * Math.min(1, dt * 7);
      shake += ((v.horn > 0 ? 1 : now.drives ? 0.35 : 0.15) - shake) * Math.min(1, dt * 8);
      group.position.set(x, now.y, z); group.rotation.y = now.r;
      const hum = motion ? Math.sin(time * 34) * 0.012 * shake : 0;
      car.position.y = lamps.position.y = gold.position.y = hum; car.rotation.z = lamps.rotation.z = gold.rotation.z = motion ? Math.sin(time * 27) * 0.008 * shake : 0;
      if (fine) sky.copy(light); else paint.color.copy(light);
      for (let i = 0; i < 4; i += 1) { o.position.set(i % 2 ? 0.72 : -0.72, 0.37, i < 2 ? 1.4 : -1.3); o.rotation.set(turn, 0, 0); o.scale.setScalar(1); o.updateMatrix(); putMatrix(wheels, i, o.matrix); }
      gold.count = Math.min(PILE, loot);
    },
  };
}
