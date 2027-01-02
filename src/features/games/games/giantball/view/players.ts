import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import { clipPace, type AvatarCreatorConfig } from '@/features/avatar/public';

import { Softener } from '../../../kit/stage/mover';
import { Turner } from '../../../kit/stage/soft';
import { createFigure, edgeOf, figureOf, type Figure } from '../../../kit/stage/figure';
import { MID } from '../engine/body';
import { FLAG } from '../engine/sim';
import { TEAMS, type ClawLook, type GliderLook } from '../skins';

import { clawMaterial, clawShape } from './claws';
import { wingPicture } from './wings';

import type { Fx } from '../../../kit/stage/fx';
import { CASTS } from '../../../kit/stage/castShadow';
import { MIRRORED } from './street';

export interface Shown {
  x: number; y: number; z: number; r: number; vx: number; vy: number; vz: number;
  flags: number;
  /** End of the rope: a house, or the ball. */
  hook: readonly [number, number, number] | null;
  team: number;
  /** A clip that is played instead of the movement (dances, waiting). */
  clip?: string;
  light: THREE.Color;
}
export interface PlayerStyle { rope: string | null; glider: GliderLook; claw: ClawLook; trails: boolean }
interface Man {
  rig: CreatorAvatarRig | null; thin: Figure | null; config: AvatarCreatorConfig; paint: Map<THREE.MeshStandardMaterial, THREE.Color>; bones: Partial<Record<Part, THREE.Object3D>>;
  mark: THREE.Mesh; wing: THREE.Group; rope: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; claw: THREE.Mesh; doll: THREE.Mesh; clip: string; up: THREE.Vector3; roll: number; far: number; shoot: number; tone: THREE.Color;
  /** Takes the edge off every change between running, flying, swinging and falling. */ ease: Softener | null; pose: string; /** Time its bones have waited. */ rest: number; turn: Turner;
}
const PARTS = ['RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'] as const; // i18n-ignore: names of bones
type Part = typeof PARTS[number];

/** Everybody in the street: the players' own avatars, with a hook and wings. No clip shows flying, so those poses are worked out here. */
export function createPlayers(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], mine: number, quality: { detail: number }, style: PlayerStyle) {
  let closed = false;
  const team = TEAMS.map((c) => new THREE.Color(c));
  const markGeo = new THREE.ConeGeometry(0.24, 0.4, 4).rotateX(Math.PI);
  const ropeGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 14, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  const clawGeo = clawShape('claw');
  const ownClaw = style.claw === 'claw' ? clawGeo : clawShape(style.claw);
  const dollGeo = new THREE.CapsuleGeometry(0.3, 1.05, 3, 10).translate(0, 0.85, 0);
  /** Cloth of the wings: two swept triangles with a little belly, stripes along the edge. */
  const wingOf = (cloth: THREE.Color, stripe: string, drawn?: GliderLook[2]): THREE.Group => {
    const g = new THREE.Group();
    const v: number[] = []; const c: number[] = []; const [a, b, white] = [cloth, new THREE.Color(stripe), new THREE.Color(1, 1, 1)];
    const at = (s: number, u: number, w: number): [number, number, number] => [s * u * 1.75, Math.sin(u * Math.PI) * 0.16 + Math.sin(w * Math.PI) * 0.1, 0.62 - w * (1.35 - u * 0.95) - u * 0.55];
    const [N, M] = drawn ? [12, 7] : [7, 4];
    const inked = (i: number, j: number): boolean => !drawn && (j === 3 || i === N - 1 || i === 3);
    const uv: number[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < N; i += 1) for (let j = 0; j < M; j += 1) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => at(s, x! / N, y! / M));
      const t = drawn ? white : inked(i, j) ? b : a;
      const u = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => [x! / N, y! / M] as const);
      for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { v.push(...q[k]!); uv.push(...u[k]!); c.push(t.r, t.g, t.b); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const map = drawn ? wingPicture(a, b, drawn) : null;
    g.add(new THREE.Mesh(geo, map ? new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: 0.3 }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: a.clone().multiplyScalar(0.3) })));
    return g;
  };
  const men: Man[] = configs.map((config, i) => {
    const mark = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false }));
    const wing = wingOf(new THREE.Color('#FFFFFF'), '#FFFFFF');
    const rope = new THREE.Mesh(ropeGeo, new THREE.ShaderMaterial({
      uniforms: { tone: { value: new THREE.Color() }, len: { value: 1 }, k: { value: 1 }, time: { value: 0 } },
      vertexShader: 'uniform float len; uniform float k; uniform float time; varying float v; void main() { v = position.z; vec3 p = position; float loose = (1.0 - k) * sin(v * 3.14159); p.x += (sin(v * 24.0 + time * 30.0) * loose * 1.4) / 0.05; p.y += (cos(v * 19.0 + time * 26.0) * loose * 1.1) / 0.05; vec4 q = modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: 'uniform vec3 tone; uniform float len; uniform float time; varying float v; void main() { float dash = 0.75 + 0.55 * smoothstep(0.6, 1.0, sin(v * len * 2.2 - time * 26.0)); gl_FragColor = vec4(mix(tone, vec3(1.0), 0.35) * dash * 1.5, 1.0);\n#include <colorspace_fragment>\n}',
    }));
    const claw = new THREE.Mesh(i === mine ? ownClaw : clawGeo, clawMaterial());
    const doll = new THREE.Mesh(dollGeo, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.75 }));
    wing.name = `wing${i}`; rope.name = `rope${i}`; // i18n-ignore: names for the store's photographs
    for (const o of [mark, wing, rope, claw, doll]) { o.visible = false; o.frustumCulled = false; scene.add(o); }
    rope.layers.enable(MIRRORED); doll.layers.enable(MIRRORED); doll.layers.enable(CASTS);
    return { rig: null, thin: null, config, paint: new Map(), bones: {}, mark, wing, rope, claw, doll, clip: '', up: new THREE.Vector3(0, 1, 0), roll: 0, far: 0, shoot: 0, tone: new THREE.Color(1, 1, 1), ease: null, pose: '', rest: 0, turn: new Turner() };
  });
  const dress = (m: Man, i: number, t: number) => {
    const own = i === mine;
    const color = team[t]!;
    const rope = own && style.rope ? new THREE.Color(style.rope) : color;
    (m.mark.material as THREE.MeshBasicMaterial).color.copy(color).lerp(new THREE.Color('#FFFFFF'), 0.25);
    m.rope.material.uniforms.tone!.value.copy(rope); (m.claw.material as THREE.ShaderMaterial).uniforms.tone!.value.copy(rope);
    (m.doll.material as THREE.MeshLambertMaterial).color.copy(color);
    const old = m.wing;
    m.wing = wingOf(own && style.glider[0] ? new THREE.Color(style.glider[0]) : color, own ? style.glider[1] : '#FFFFFF', own ? style.glider[2] : undefined);
    m.wing.name = old.name; m.wing.visible = false; m.wing.traverse((o) => { o.frustumCulled = false; o.layers.enable(MIRRORED); o.layers.enable(CASTS); });
    scene.remove(old); old.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose(); });
    scene.add(m.wing);
  };
  const dressed: number[] = [];

  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    const rig = await createRigFor(m.config).catch(() => null);
    if (!rig) return;
    if (closed) { rig.dispose(); return; }
    rig.root.visible = false;
    rig.root.name = `crew${i}`; // i18n-ignore: name for the store's photographs
    rig.root.traverse((o) => {
      const part = PARTS.find((p) => o.name.endsWith(p)); // the first match of "Arm" would be "ForeArm": names are compared from "mixamorig" on
      if (part && o.name.replace(/^mixamorig:?/, '') === part) m.bones[part] = o;
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      mesh.layers.enable(MIRRORED); mesh.frustumCulled = false;
      const mat = mesh.material as THREE.MeshStandardMaterial; if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone());
    });
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    m.thin = createFigure(rig, figureOf(quality.detail, i === mine));
    if (m.thin.material) m.paint.set(m.thin.material, new THREE.Color(1, 1, 1));
    rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.layers.enable(CASTS); }); // the thin ones too
    m.ease = new Softener(PARTS.map((n) => m.bones[n]).filter((o): o is THREE.Object3D => !!o));
    rig.play('Idle'); // i18n-ignore: clip name
    rig.update(0.01 + i * 0.37, 0);
    m.rig = rig;
    m.clip = '';
  };
  const first = build(mine >= 0 ? mine : 0);
  const all = (async () => {
    await first;
    // on a weak phone the furthest stay simple figures in the colour of their team
    for (let i = 0; i < configs.length && !closed; i += 1) if (i !== (mine >= 0 ? mine : 0)) { await build(i); await new Promise((r) => setTimeout(r, 16)); }
  })();

  /* ------------------------------------------------ poses */
  const [va, vb, vc, side, front, up] = Array.from({ length: 6 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const [qa, qb, qc] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  const basis = new THREE.Matrix4();
  /** Turns a bone so that it points along `dir` (world); `k` how much of the way. */
  const point = (m: Man, bone: Part, child: Part, dir: THREE.Vector3, k: number) => {
    const [a, b] = [m.bones[bone], m.bones[child]];
    if (!a || !b || k <= 0.01) return;
    a.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false);
    va.setFromMatrixPosition(a.matrixWorld); vb.setFromMatrixPosition(b.matrixWorld).sub(va).normalize();
    qa.setFromUnitVectors(vb, vc.copy(dir).normalize());
    if (k < 1) qa.slerp(qb.identity(), 1 - k);
    a.parent!.getWorldQuaternion(qb); qc.copy(qb).invert();
    a.quaternion.premultiply(qa.premultiply(qc).multiply(qb));
  };
  const d1 = new THREE.Vector3();
  /** A direction in the body's own frame: to the side, up, forwards. */
  const local = (x: number, y: number, z: number) => d1.set(0, 0, 0).addScaledVector(side, x).addScaledVector(up, y).addScaledVector(front, z);
  const chest = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const burning = new THREE.Color(1.9, 1.0, 0.45);
  let near = false;
  /** Who is not in the picture (nor in its mirror on the wet ground) does not move its bones; who is far away moves them with every second one. */
  const sight = new THREE.Frustum();
  const eyes = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 3);
  let picture = 0;
  const seen = (s: Shown): boolean => {
    ball.center.set(s.x, s.y + 1, s.z);
    if (sight.intersectsSphere(ball)) return true;
    ball.center.y = -s.y - 1;
    return sight.intersectsSphere(ball);
  };
  return {
    first,
    /** Everybody this phone draws as a person is there (or could not be loaded). */
    all,
    /** The winners stand close to the camera: whole figures. */
    close(on: boolean) { near = on; },
    ready: () => men.filter((m) => m.rig).length,
    update(dt: number, time: number, list: readonly (Shown | null)[], camera: THREE.Camera, fx: Fx | null) {
      picture += 1;
      sight.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      men.forEach((m, i) => {
        const s = list[i] ?? null;
        const rig = m.rig;
        if (rig) rig.root.visible = !!s;
        m.doll.visible = !!s && !rig;
        for (const o of [m.mark, m.wing, m.rope, m.claw]) o.visible = false;
        if (!s) { m.turn.reset(); return; }
        if (dressed[i] !== s.team) { dressed[i] = s.team; dress(m, i, s.team); }
        const has = (f: number) => (s.flags & f) !== 0;
        const down = has(FLAG.down);
        const air = !has(FLAG.ground) && !s.clip;
        const speed = Math.hypot(s.vx, s.vz);
        vel.set(s.vx, s.vy, s.vz);
        const flight = vel.length();
        /* where the body's head points to */
        goal.set(0, 1, 0);
        if (s.clip) { /* stands */ }
        else if (has(FLAG.charge) && flight > 1) goal.copy(vel).normalize().addScaledVector(vc.set(0, 1, 0), 0.12);
        else if (down) goal.set(-s.vx, 0.35, -s.vz).normalize();
        else if (has(FLAG.swing) && s.hook) goal.set(s.hook[0] - s.x, s.hook[1] - s.y - 1.4, s.hook[2] - s.z).normalize().multiplyScalar(0.8).addScaledVector(vc.set(0, 1, 0), 0.35).addScaledVector(vel, 0.012);
        else if (has(FLAG.glide) && speed > 0.5) goal.set((s.vx / speed) * 1.1, 0.5, (s.vz / speed) * 1.1);
        else if (has(FLAG.pull) && s.hook && !air) goal.set((s.x - s.hook[0]) * 0.03, 1, (s.z - s.hook[2]) * 0.03);
        else if (air) goal.set(s.vx * 0.022, 1, s.vz * 0.022);
        else if (speed > 4) goal.set(s.vx * 0.012, 1, s.vz * 0.012);
        goal.normalize();
        m.up.lerp(goal, 1 - Math.exp(-dt * (has(FLAG.charge) ? 30 : 11))).normalize();
        up.copy(m.up);
        const yaw = m.turn.step(s.r, 0, dt, air ? 10 : 15).yaw;
        front.set(Math.sin(yaw), 0, Math.cos(yaw));
        if (Math.abs(up.dot(front)) > 0.96) front.y -= 0.5;
        side.crossVectors(up, front).normalize(); front.crossVectors(side, up).normalize();
        // thrown: over and over in the air
        m.roll = down && air ? m.roll + dt * 11 : m.roll * Math.exp(-dt * 9);
        if (m.roll > 0.02) { qa.setFromAxisAngle(side, -m.roll); up.applyQuaternion(qa); front.applyQuaternion(qa); }
        basis.makeBasis(side, up, front);
        pos.set(s.x, s.y + MID, s.z).addScaledVector(up, -MID);
        const root: THREE.Object3D = rig ? rig.root : m.doll;
        root.quaternion.setFromRotationMatrix(basis);
        root.position.copy(pos);
        m.far = camera.position.distanceTo(root.position);

        if (rig) {
          m.thin?.show(!near || (i !== mine && (quality.detail < 0.7 || (quality.detail < 1 && i > 3))));
          const clip = s.clip ?? (air || down || has(FLAG.pull) ? 'Idle' : speed > 2 ? 'Run' : speed > 0.3 ? 'Walk' : 'Idle'); // i18n-ignore: clip names
          if (clip !== m.clip) { rig.play(clip); m.clip = clip; }
          rig.pace(s.clip ? 1 : clipPace(clip, rig.sex, speed, rig.height()));
          m.rest = Math.min(0.2, m.rest + dt);
          if (i !== mine && !near && !s.clip && (!seen(s) || (m.far > (quality.detail < 0.7 ? 11 : 40) && (picture + i) % 2 === 0))) { /* its bones wait */ } else {
          const dt = m.rest;
          m.rest = 0;
          rig.update(dt, time);
          if (!s.clip && m.far < 90) {
            const wave = Math.sin(time * 5 + i * 2);
            const pose = has(FLAG.charge) ? 'charge' : has(FLAG.swing) && s.hook ? 'swing' : has(FLAG.pull) && s.hook ? (air ? 'tug' : 'pull') : down ? 'down' : has(FLAG.glide) ? 'glide' : air ? 'air' : 'feet'; // i18n-ignore: states, never shown
            if (pose !== m.pose) { m.ease?.change(pose === 'charge' ? 0.14 : 0.28); m.pose = pose; }
            if (has(FLAG.charge)) {
              point(m, 'RightArm', 'RightForeArm', local(-0.15, 1, 0.1), 1); point(m, 'RightForeArm', 'RightHand', local(0, 1, 0), 1); // i18n-ignore: names in the model
              point(m, 'LeftArm', 'LeftForeArm', local(0.5, -0.9, -0.2), 1); point(m, 'LeftUpLeg', 'LeftLeg', local(0.08, -1, 0.55), 1); point(m, 'LeftLeg', 'LeftFoot', local(0, -0.7, -0.7), 1); point(m, 'RightUpLeg', 'RightLeg', local(-0.06, -1, -0.08), 1); // i18n-ignore: names in the model
            } else if (has(FLAG.swing) && s.hook) {
              chest.set(s.hook[0] - s.x, s.hook[1] - s.y - 1.4, s.hook[2] - s.z).normalize();
              point(m, 'RightArm', 'RightForeArm', chest, 1); point(m, 'RightForeArm', 'RightHand', chest, 1); // i18n-ignore: names in the model
              point(m, 'LeftArm', 'LeftForeArm', local(0.9, -0.1 + wave * 0.12, -0.5), 1); point(m, 'LeftForeArm', 'LeftHand', local(0.8, 0.4, -0.3), 1); // i18n-ignore: names in the model
              point(m, 'LeftUpLeg', 'LeftLeg', local(0.12, -0.75, 0.75), 1); point(m, 'LeftLeg', 'LeftFoot', local(0, -0.8, -0.65), 1); point(m, 'RightUpLeg', 'RightLeg', local(-0.1, -1, -0.3), 1); point(m, 'RightLeg', 'RightFoot', local(0, -0.75, -0.75), 1); // i18n-ignore: names in the model
            } else if (has(FLAG.pull) && s.hook) {
              chest.set(s.hook[0] - s.x, s.hook[1] - s.y - 1.4, s.hook[2] - s.z).normalize();
              for (const [a, b, c] of [['RightArm', 'RightForeArm', 'RightHand'], ['LeftArm', 'LeftForeArm', 'LeftHand']] as const) { point(m, a, b, chest, 0.95); point(m, b, c, chest, 1); } // i18n-ignore: names in the model
              if (air) { point(m, 'LeftUpLeg', 'LeftLeg', local(0.12, -0.9, 0.35 + wave * 0.2), 1); point(m, 'RightUpLeg', 'RightLeg', local(-0.1, -1, -0.2 - wave * 0.2), 1); } // i18n-ignore: names in the model
              else { point(m, 'LeftUpLeg', 'LeftLeg', local(0.2, -1, 0.42), 0.9); point(m, 'RightUpLeg', 'RightLeg', local(-0.2, -1, -0.25), 0.9); } // i18n-ignore: names in the model
            } else if (down) {
              point(m, 'RightArm', 'RightForeArm', local(-0.9, 0.5 + wave * 0.3, 0.3), 1); point(m, 'LeftArm', 'LeftForeArm', local(0.9, 0.5 - wave * 0.3, 0.3), 1); point(m, 'LeftUpLeg', 'LeftLeg', local(0.35, -0.8, 0.5), 1); point(m, 'RightUpLeg', 'RightLeg', local(-0.35, -0.9, 0.1), 1); // i18n-ignore: names in the model
            } else if (has(FLAG.glide)) {
              point(m, 'RightArm', 'RightForeArm', local(-1, 0.35, 0.05), 1); point(m, 'RightForeArm', 'RightHand', local(-1, 0.3, 0.1), 1); point(m, 'LeftArm', 'LeftForeArm', local(1, 0.35, 0.05), 1); point(m, 'LeftForeArm', 'LeftHand', local(1, 0.3, 0.1), 1); // i18n-ignore: names in the model
              point(m, 'LeftUpLeg', 'LeftLeg', local(0.14, -1, -0.12 + wave * 0.05), 1); point(m, 'RightUpLeg', 'RightLeg', local(-0.14, -1, -0.12 - wave * 0.05), 1); // i18n-ignore: names in the model
            } else if (air) {
              const rise = Math.max(-1, Math.min(1, s.vy / 10));
              point(m, 'RightArm', 'RightForeArm', local(-0.9, 0.25 - rise * 0.6 + wave * 0.1, 0.25), 0.9); point(m, 'LeftArm', 'LeftForeArm', local(0.9, 0.25 - rise * 0.6 - wave * 0.1, 0.25), 0.9); // i18n-ignore: names in the model
              point(m, 'LeftUpLeg', 'LeftLeg', local(0.12, -0.8, 0.7 + rise * 0.2), 0.9); point(m, 'LeftLeg', 'LeftFoot', local(0, -1, -0.45), 0.9); point(m, 'RightUpLeg', 'RightLeg', local(-0.12, -1, -0.15), 0.9); point(m, 'RightLeg', 'RightFoot', local(0, -0.8, -0.6), 0.9); // i18n-ignore: names in the model
            }
            m.ease?.settle(dt);
          }
          }
          m.tone.copy(s.light);
          if (has(FLAG.power)) m.tone.lerp(burning, 0.55);
          // up again: nothing can happen to them for a moment, and they shine
          if (has(FLAG.safe)) m.tone.addScalar(0.45 + 0.4 * Math.sin(time * 14));
          if (i !== mine && m.thin) edgeOf(m.thin.edge, team[s.team === 1 ? 1 : 0]!, m.far, 34);
          for (const [mat, own] of m.paint) mat.color.copy(own).multiply(m.tone);
        }

        /* sign over the head */
        if (!s.clip) {
          if (i !== mine) { m.mark.visible = true; m.mark.position.set(s.x, s.y + 2.75 + Math.sin(time * 3 + i) * 0.08, s.z); m.mark.rotation.y = time * 2; m.mark.scale.setScalar(1 + Math.min(2.4, m.far * 0.022)); }
        }
        /* wings */
        if (has(FLAG.glide)) { m.wing.visible = true; m.wing.position.copy(pos).addScaledVector(up, 1.5).addScaledVector(front, -0.42); basis.makeBasis(side, vc.copy(front).negate(), up); m.wing.quaternion.setFromRotationMatrix(basis); m.wing.scale.setScalar(1.25 + Math.sin(time * 9 + i) * 0.03); }
        /* rope */
        const hooked = s.hook && has(FLAG.swing | FLAG.pull);
        m.shoot = hooked ? Math.min(1, m.shoot + dt * 7) : 0;
        if (hooked && s.hook) {
          const hand = m.bones.RightHand;
          if (rig && hand && m.far < 90) { hand.updateWorldMatrix(true, false); chest.setFromMatrixPosition(hand.matrixWorld); } else chest.copy(pos).addScaledVector(up, 1.7);
          goal.set(s.hook[0], s.hook[1], s.hook[2]);
          const len = chest.distanceTo(goal) * Math.min(1, m.shoot * 1.6);
          m.rope.visible = m.claw.visible = true;
          m.rope.position.copy(chest); m.rope.lookAt(goal); // the fast hook has a thin rope, the double one a thick rope and a big head
          const thick = has(FLAG.double) ? 0.12 : has(FLAG.fast) ? 0.05 : 0.075;
          m.rope.scale.set(thick, thick, Math.max(0.1, len));
          m.rope.material.uniforms.len!.value = len; m.rope.material.uniforms.k!.value = m.shoot; m.rope.material.uniforms.time!.value = time % 100;
          m.claw.position.copy(chest).add(vc.copy(goal).sub(chest).normalize().multiplyScalar(len)); m.claw.lookAt(vc.copy(m.claw.position).multiplyScalar(2).sub(chest)); // on the way it flies, also when it has arrived
           m.claw.scale.setScalar(has(FLAG.double) ? 1.45 : has(FLAG.fast) ? 0.8 : 1);
        }
        /* what they leave behind */
        if (fx && style.trails && !s.clip) {
          const tone = i === mine && style.rope ? style.rope : TEAMS[s.team]!;
          if (has(FLAG.charge)) for (let n = 0; n < 2; n += 1) fx.bit(s.x + (Math.random() - 0.5) * 0.6, s.y + MID + (Math.random() - 0.5) * 0.6, s.z + (Math.random() - 0.5) * 0.6, 0, 0, 0, has(FLAG.power) ? '#FF8A2B' : tone, 1.5, 0.42, { grow: -2, bright: 1.2 });
          else if (flight > 15 && air && Math.random() < dt * 34) fx.bit(s.x, s.y + MID, s.z, 0, 0, 0, tone, 0.55, 0.5, { grow: -0.7, bright: 0.9 });
          if (has(FLAG.power) && Math.random() < dt * 26) fx.bit(s.x + (Math.random() - 0.5) * 0.7, s.y + Math.random() * 1.6, s.z + (Math.random() - 0.5) * 0.7, 0, 2.2, 0, Math.random() < 0.5 ? '#FF6A1E' : '#FFC23F', 0.55, 0.5, { bright: 1.2 });
        }
      });
    },
    dispose() { closed = true; for (const m of men) { m.thin?.dispose(); m.rig?.dispose(); } },
  };
}
export type Players = ReturnType<typeof createPlayers>;
