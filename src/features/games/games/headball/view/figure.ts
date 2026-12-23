import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { joinStill } from '../../../kit/stage/still';
import { BODY, HEAD, KICK, NECK, headSize, type Man } from '../engine/sim';
import { HAIR, SHIRT, SKIN } from '../skins';

export const RIVAL_SHIRT = 'blue';
export interface Outfit { head: string; skin: string; shirt: string }

export function buildFigure(look: Outfit, side: 1 | -1, detail: number) {
  const root = new THREE.Group();
  const segs = detail < 1 ? 20 : 32;
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[look.skin] ?? SKIN.tan!, roughness: 0.6, envMapIntensity: 0.5 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR[look.head] ?? HAIR.short!, roughness: 0.85, envMapIntensity: 0.3 });
  const cloth = new THREE.MeshStandardMaterial({ color: SHIRT[look.shirt] ?? SHIRT.red!, roughness: look.shirt === 'gold' ? 0.28 : 0.75, metalness: look.shirt === 'gold' ? 0.75 : 0, envMapIntensity: look.shirt === 'gold' ? 1 : 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1C1C28', roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3, envMapIntensity: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: '#11131C', roughness: 0.15, envMapIntensity: 1 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };

  // Shirt, shorts, legs. The figure looks along +x; the camera sees it from +z.
  const trunk = new THREE.Group();
  root.add(trunk);
  add(new THREE.CapsuleGeometry(BODY * 0.66, 0.16, 5, segs), cloth, 0, 0.5, 0, trunk);
  add(new THREE.CylinderGeometry(BODY * 0.62, BODY * 0.66, 0.16, segs), look.shirt === 'stripes' ? dark : white, 0, 0.31, 0, trunk);
  if (look.shirt === 'stripes') for (const x of [-0.13, 0, 0.13]) add(new THREE.BoxGeometry(0.055, 0.34, 0.03), dark, x, 0.52, Math.sqrt(Math.max(0, 0.056 - x * x)) + 0.005, trunk);
  const boots = [1, -1].map((z) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.32, z * 0.12);
    add(new THREE.CapsuleGeometry(0.065, 0.13, 4, 12), skin, 0, -0.1, 0, leg);
    add(new THREE.CylinderGeometry(0.072, 0.07, 0.09, 14), cloth, 0, -0.17, 0, leg);
    add(new RoundedBoxGeometry(0.31, 0.13, 0.17, 3, 0.055), dark, 0.07, -0.255, 0, leg);
    add(new THREE.BoxGeometry(0.31, 0.028, 0.16), cloth, 0.07, -0.312, 0, leg);
    trunk.add(leg);
    return leg;
  });
  const arms = [1, -1].map((z) => { const a = new THREE.Group(); a.position.set(0, 0.62, z * 0.24); add(new THREE.CapsuleGeometry(0.06, 0.15, 4, 10), cloth, 0, -0.08, 0, a); add(new THREE.SphereGeometry(0.07, 12, 10), skin, 0, -0.21, 0, a); trunk.add(a); return a; });

  // The head, half turned to the camera so that one sees the face.
  const head = new THREE.Group();
  head.position.y = NECK;
  root.add(head);
  const face = new THREE.Group();
  face.rotation.y = -side * 0.62;
  head.add(face);
  const R = HEAD;
  const skull = add(new THREE.SphereGeometry(R, segs, Math.round(segs * 0.75)), skin, 0, 0, 0, face);
  skull.scale.set(0.97, 1, 0.92);
  const on = (yaw: number, up: number, out = 1): [number, number, number] => [Math.cos(up) * Math.cos(yaw) * R * 0.97 * out, Math.sin(up) * R * out, Math.cos(up) * Math.sin(yaw) * R * 0.92 * out];
  for (const s of [1, -1]) { const ear = add(new THREE.SphereGeometry(0.11, 14, 10), skin, ...on(s * 1.75, -0.05, 1), face); ear.scale.set(0.7, 1.1, 0.6); }
  add(new THREE.SphereGeometry(0.085, 14, 10), skin, ...on(0, -0.12, 1.03), face);
  const pupils: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  for (const s of [1, -1]) {
    const eye = new THREE.Group();
    eye.position.set(...on(s * 0.42, 0.16, 0.95));
    eye.rotation.y = -s * 0.42;
    face.add(eye);
    const ball = add(new THREE.SphereGeometry(0.125, 18, 14), white, 0, 0, 0, eye);
    ball.scale.set(0.5, 1.12, 0.92);
    pupils.push(add(new THREE.SphereGeometry(0.058, 14, 10), black, 0.05, 0, 0, eye));
    const lid = add(new THREE.SphereGeometry(0.133, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, 0, 0, eye);
    lid.scale.set(0.56, 1.1, 0.95);
    lids.push(lid);
    const brow = add(new RoundedBoxGeometry(0.05, 0.045, 0.2, 2, 0.02), hair, ...on(s * 0.42, 0.47, 1.0), face);
    brow.rotation.y = -s * 0.42;
    brows.push(brow);
  }
  const mouth = add(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshStandardMaterial({ color: '#5A1420', roughness: 0.6 }), ...on(0, -0.52, 0.94), face);
  const teeth = add(new THREE.BoxGeometry(0.03, 0.035, 0.13), white, ...on(0, -0.45, 0.985), face);

  // Hair.
  const cap = (theta: number, size = 1.035, m: THREE.Material = hair) => { const g = add(new THREE.SphereGeometry(R * size, segs, 14, 0, Math.PI * 2, 0, theta), m, -0.03, 0.02, 0, face); g.scale.set(0.99, 1, 0.95); g.rotation.z = 0.32; return g; };
  if (look.head === 'mohawk') {
    cap(0.95, 1.012).scale.set(0.97, 1, 0.4);
    for (let i = 0; i < 8; i += 1) { const a = 0.35 + i * 0.32; const s = add(new THREE.ConeGeometry(0.1, 0.3, 10), hair, Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, 0, face); s.rotation.z = a - Math.PI / 2; s.scale.z = 0.55; }
  } else if (look.head === 'curly') {
    const curls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 12, 9), hair, 46);
    const o = new THREE.Object3D();
    for (let i = 0; i < 46; i += 1) { const y = 1 - i / 52; const a = i * 2.39996; const w = Math.sqrt(Math.max(0, 1 - y * y)); o.position.set(Math.cos(a) * w * R * 1.03 - 0.1, y * R * 1.06 + 0.03, Math.sin(a) * w * R * 1.0); if (o.position.x > 0.33 && y < 0.72) o.scale.setScalar(0.001); else o.scale.setScalar(0.85 + ((i * 7) % 5) * 0.08); o.updateMatrix(); curls.setMatrixAt(i, o.matrix); }
    face.add(curls);
  } else if (look.head === 'cap') {
    cap(1.45, 1.045, cloth);
    const brim = add(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 28, 1, false, 0, Math.PI), cloth, 0.42, 0.27, 0, face);
    brim.rotation.z = -0.12;
    add(new THREE.SphereGeometry(0.05, 10, 8), white, -0.18, R * 1.04, 0, face);
  } else if (look.head === 'beard') {
    cap(0.9, 1.02).rotation.z = 0.5;
    const beard = add(new THREE.SphereGeometry(R * 1.03, segs, 14, 0, Math.PI * 2, Math.PI * 0.66, Math.PI * 0.34), hair, 0.015, -0.01, 0, face);
    beard.scale.set(0.98, 1.05, 0.93);
    beard.rotation.z = 0.28;
    add(new RoundedBoxGeometry(0.05, 0.05, 0.25, 2, 0.02), hair, ...on(0, -0.31, 1.02), face);
  } else if (look.head === 'ponytail') {
    cap(1.5);
    const band = add(new THREE.TorusGeometry(0.09, 0.035, 8, 18), cloth, -0.5, 0.32, 0, face);
    band.rotation.y = Math.PI / 2;
    for (let i = 0; i < 5; i += 1) add(new THREE.SphereGeometry(0.15 - i * 0.02, 12, 10), hair, -0.6 - i * 0.07, 0.3 - i * i * 0.035 - i * 0.05, 0, face);
  } else if (look.head === 'party') {
    cap(1.35);
    const hat = add(new THREE.ConeGeometry(0.3, 0.68, 24), cloth, -0.08, R * 1.28, 0, face);
    hat.rotation.z = 0.16;
    for (let i = 0; i < 3; i += 1) { const ring = add(new THREE.TorusGeometry(0.27 - i * 0.085, 0.022, 6, 24).rotateX(Math.PI / 2), white, -0.03 - i * 0.03, R * 1.02 + i * 0.19, 0, face); ring.rotation.z = 0.16; }
    add(new THREE.SphereGeometry(0.085, 14, 10), white, -0.14, R * 1.28 + 0.36, 0, face);
  } else if (look.head === 'bunny') {
    cap(1.3);
    const inner = new THREE.MeshStandardMaterial({ color: '#FFB3C8', roughness: 0.7 });
    for (const s of [1, -1]) { const ear = add(new THREE.CapsuleGeometry(0.1, 0.46, 6, 14), white, -0.1, R * 1.42, s * 0.2, face); ear.rotation.x = s * 0.16; ear.scale.x = 0.6; const pink = add(new THREE.CapsuleGeometry(0.055, 0.36, 5, 12), inner, -0.045, R * 1.42, s * 0.2, face); pink.rotation.x = s * 0.16; pink.scale.x = 0.5; }
    const band = add(new THREE.TorusGeometry(R * 1.03, 0.045, 8, 36, Math.PI), cloth, -0.08, 0.04, 0, face);
    band.rotation.y = Math.PI / 2;
  } else if (look.head === 'viking') {
    const iron = new THREE.MeshStandardMaterial({ color: '#AAB4C2', metalness: 0.9, roughness: 0.32 });
    const horn = new THREE.MeshStandardMaterial({ color: '#F6EBD2', roughness: 0.45 });
    cap(1.3, 1.07, iron);
    const rim = add(new THREE.TorusGeometry(R * 1.05, 0.055, 8, 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#D9A441', metalness: 0.95, roughness: 0.28 }), -0.05, 0.17, 0, face);
    rim.rotation.z = 0.32;
    rim.scale.set(0.97, 1, 0.93);
    for (const s of [1, -1]) for (let i = 0; i < 4; i += 1) add(new THREE.SphereGeometry(0.12 - i * 0.024, 12, 10), horn, -0.12, 0.34 + i * i * 0.05 + i * 0.05, s * (R * 0.95 + 0.06 + i * 0.075), face);
    add(new THREE.SphereGeometry(R * 1.02, segs, 12, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), hair, 0.02, -0.02, 0, face).rotation.z = 0.28;
  } else if (look.head === 'robot') {
    const steel = new THREE.MeshStandardMaterial({ color: '#8FA3B8', metalness: 0.85, roughness: 0.3 });
    const lamp = new THREE.MeshStandardMaterial({ color: '#35F0FF', emissive: '#1FC8E8', emissiveIntensity: 1.1, roughness: 0.3 });
    cap(1.35, 1.06, steel);
    for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 20).rotateX(Math.PI / 2), steel, 0, 0.02, s * R * 0.98, face);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), steel, -0.08, R * 1.16, 0, face);
    add(new THREE.SphereGeometry(0.075, 14, 10), lamp, -0.08, R * 1.16 + 0.19, 0, face);
    const line = add(new THREE.TorusGeometry(R * 1.075, 0.022, 6, 36, Math.PI), lamp, -0.05, 0.05, 0, face);
    line.rotation.y = Math.PI / 2;
  } else if (look.head === 'crown') {
    cap(1.42);
    const gold = new THREE.MeshStandardMaterial({ color: '#FFC93A', metalness: 1, roughness: 0.2, envMapIntensity: 1.2 });
    const gem = new THREE.MeshStandardMaterial({ color: '#E0184A', roughness: 0.12, emissive: '#5A0418' });
    const crown = new THREE.Group();
    crown.position.set(-0.08, R * 0.92, 0);
    crown.rotation.z = 0.14;
    face.add(crown);
    add(new THREE.CylinderGeometry(0.36, 0.33, 0.16, 28, 1, true), Object.assign(gold.clone(), { side: THREE.DoubleSide }), 0, 0, 0, crown);
    for (let i = 0; i < 7; i += 1) { const a = (i * Math.PI * 2) / 7; add(new THREE.ConeGeometry(0.075, 0.22, 8), gold, Math.cos(a) * 0.35, 0.18, Math.sin(a) * 0.35, crown); add(new THREE.SphereGeometry(0.04, 10, 8), i % 2 ? white : gem, Math.cos(a) * 0.35, 0.31, Math.sin(a) * 0.35, crown); }
  } else { cap(1.42); for (let i = 0; i < 5; i += 1) { const s = add(new THREE.ConeGeometry(0.11, 0.24, 8), hair, 0.24 - i * 0.05, R * 0.86 + (i % 2) * 0.03, -0.24 + i * 0.12, face); s.rotation.z = -0.9; } }

  // Ice, fire and the arrow of the player's own figure.
  const ice = add(new RoundedBoxGeometry(1.35, 1.9, 1.2, 3, 0.16), new THREE.MeshPhysicalMaterial({ color: '#A9E4FF', transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }), 0, 0.86, 0, root);
  ice.visible = false;
  const arrow = add(new THREE.ConeGeometry(0.14, 0.24, 4), new THREE.MeshBasicMaterial({ color: SHIRT[look.shirt] ?? '#FFFFFF' }), 0, 2.05, 0, root);
  arrow.rotation.x = Math.PI;
  // What does not move by itself becomes one shape per part of the body and material.
  for (const p of [...boots, ...arms]) joinStill(p, [skin]);
  joinStill(trunk, [skin, ...boots, ...arms]);
  joinStill(face, [skin, ...pupils, ...lids, ...brows, mouth, teeth]);
  const warm = new THREE.Color('#FF5A10');
  let stride = 0;
  let joy = 0;
  let grim = 0;
  let blink = 2;
  let grown = 1;
  const eyeAt = new THREE.Vector3();
  trunk.rotation.y = side === 1 ? 0 : Math.PI;
  face.rotation.y = side === 1 ? -0.62 : Math.PI + 0.62;

  return {
    root,
    mood(happy: boolean) { if (happy) joy = 2.4; else grim = 2.4; },
    update(m: Man, x: number, y: number, vx: number, ball: { x: number; y: number }, dt: number, time: number, own: boolean, motion: boolean) {
      root.position.set(x, y, 0);
      grown += (headSize(m) / HEAD - grown) * Math.min(1, dt * 8);
      head.scale.setScalar(grown);
      const run = Math.min(1, Math.abs(vx) / 4);
      stride += dt * vx * side * 3.4;
      const bob = y > 0.02 ? 0 : Math.abs(Math.sin(stride)) * 0.05 * run;
      const idle = motion ? Math.sin(time * 2.6 + side) * 0.012 : 0;
      head.position.y = NECK + (grown - 1) * 0.45 + bob + idle;
      head.rotation.z = -vx * 0.035 + (y > 0.02 ? Math.sin(time * 9) * 0.03 : 0);
      if (joy > 0 && motion) { head.position.y += Math.abs(Math.sin(time * 9)) * 0.1; }
      trunk.rotation.z = -vx * 0.03;
      const swing = Math.sin(stride) * 0.75 * run;
      const kick = m.kick > 0 ? Math.sin(Math.min(1, m.kick / KICK) * Math.PI) : 0;
      boots[0]!.rotation.z = y > 0.02 ? 0.5 : swing;
      boots[1]!.rotation.z = y > 0.02 ? -0.35 : -swing;
      if (m.kick > 0) { boots[0]!.rotation.z = kick * 1.45; boots[0]!.position.x = kick * 0.16; } else boots[0]!.position.x = 0;
      arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * swing * 0.8; a.rotation.x = (i ? 1 : -1) * (joy > 0 ? 2.6 : 0.35 + (y > 0.02 ? 0.7 : 0)); });
      // The eyes follow the ball.
      eyeAt.set((ball.x - x) * side, ball.y - (y + NECK), 0);
      const d = Math.max(0.5, eyeAt.length());
      for (const p of pupils) { p.position.y = (eyeAt.y / d) * 0.06; p.position.z = eyeAt.x < 0 ? -0.045 * side : 0.02 * side; }
      blink -= dt;
      if (blink < 0) blink = 1.8 + Math.random() * 3;
      const shut = blink < 0.12 || grim > 0;
      for (const l of lids) l.rotation.z = shut ? -0.2 : 0.95;
      brows.forEach((b, i) => { b.rotation.x = (i ? 1 : -1) * (m.hot > 0 ? -0.35 : grim > 0 ? 0.4 : 0); b.position.y = Math.sin(0.47) * HEAD + (joy > 0 ? 0.05 : m.hot > 0 ? -0.04 : 0); });
      const wide = joy > 0 ? 1.25 : m.kick > 0 ? 1.1 : 0.8;
      mouth.scale.set(0.35, joy > 0 ? 0.95 : m.kick > 0 ? 0.7 : grim > 0 ? 0.3 : 0.38, wide);
      teeth.visible = joy > 0 || m.kick > 0;
      joy = Math.max(0, joy - dt);
      grim = Math.max(0, grim - dt);
      ice.visible = m.ice > 0;
      if (ice.visible) ice.rotation.z = m.ice < 40 && motion ? Math.sin(time * 60) * 0.02 : 0;
      skin.emissive.copy(warm).multiplyScalar(m.hot > 0 ? 0.25 + 0.15 * Math.sin(time * 12) : 0);
      arrow.visible = own;
      arrow.position.y = 1.78 + grown * 0.36 + (motion ? Math.sin(time * 4) * 0.05 : 0);
      arrow.rotation.y = time * 2;
    },
  };
}
