import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import { clipPace, type AvatarCreatorConfig } from '@/features/avatar/public';

import { thinFigure } from '../../../kit/stage/thin';
import { SEAT_COLORS } from '../skins';

export interface Shown {
  /** Stands close to the camera: every triangle is drawn. */
  full: boolean;
  x: number; y: number; z: number; r: number;
  /** Metres a second, for the feet. */
  speed: number;
  /** In the air, falling off the bridge, thrown back, pushing (0..1), black from the fire (0..1). */
  air: boolean; lost: boolean; hurt: boolean; push: number; burnt: number;
  /** Nothing can happen to it: it flickers. */
  safe: boolean;
  clip?: string;
}
type Limb = 'LeftArm' | 'RightArm' | 'LeftForeArm' | 'RightForeArm' | 'LeftUpLeg' | 'RightUpLeg' | 'LeftLeg' | 'RightLeg' | 'Spine1';
const LIMBS: readonly Limb[] = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'Spine1']; // i18n-ignore: bone names
interface Man {
  rig: CreatorAvatarRig | null; thin: ReturnType<typeof thinFigure> | null; config: AvatarCreatorConfig;
  bones: Partial<Record<Limb, THREE.Object3D>>;
  /** Materials of the figure with their own colours: the light of the place is laid over them. */ paint: Map<THREE.MeshStandardMaterial, THREE.Color>;
  stand: THREE.Mesh; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; clip: string; air: number; push: number; fall: number; rest: number; tone: THREE.Color;
}

const from = new THREE.Vector3();
const goal = new THREE.Vector3();
const [qa, qb, qc] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

/**
 * Everybody on the bridge: the players' own avatars. Jumping, pushing and falling have no clip of their own: arms and legs are turned towards a direction
 * after the clip has moved them (`aim`), so every movement stays soft.
 */
export function createPeople(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], mine: number, quality: { detail: number }, ringColor: string | null) {
  let closed = false;
  const ringGeo = new THREE.RingGeometry(0.37, 0.46, 44).rotateX(-Math.PI / 2);
  // stands in until the avatar is here: a spirit of glowing coal in the colour of the seat
  const body = new THREE.LatheGeometry([[0.02, 0.06], [0.2, 0.12], [0.28, 0.42], [0.31, 0.82], [0.25, 1.12], [0.12, 1.24], [0.2, 1.34], [0.24, 1.5], [0.19, 1.68], [0.02, 1.8]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const spirit = (tone: string) => new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, tone: { value: new THREE.Color(tone) } },
    vertexShader: 'varying float rim; varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = position.y; rim = 1.0 - abs(dot(normalize(cameraPosition - p.xyz), normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform float t; uniform vec3 tone; varying float rim; varying float y; void main() { float k = pow(rim, 1.5); gl_FragColor = vec4(tone * (0.16 + k * 1.2) + vec3(1.0, 0.4, 0.1) * smoothstep(0.7, 0.0, y) * 0.5, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const men: Man[] = configs.map((config, i) => {
    const color = SEAT_COLORS[i % 8]!;
    const stand = new THREE.Mesh(body, spirit(color));
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: (i === mine ? ringColor : null) ?? color, transparent: true, depthWrite: false, toneMapped: false }));
    ring.renderOrder = 3;
    ring.name = `ring${i}`; // i18n-ignore: name for the store's photographs
    for (const o of [stand, ring]) { o.visible = false; scene.add(o); }
    return { rig: null, thin: null, config, bones: {}, paint: new Map(), stand, ring, clip: '', air: 0, push: 0, fall: 0, rest: 0, tone: new THREE.Color() };
  });

  /** One avatar after the other, one's own first; on a weak phone only some, the others stay spirits. */
  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    const rig = await createRigFor(m.config).catch(() => null);
    if (!rig) return;
    if (closed) { rig.dispose(); return; }
    rig.root.visible = false;
    rig.root.name = `man${i}`; // i18n-ignore: name for the store's photographs
    rig.root.traverse((o) => {
      for (const l of LIMBS) if (!m.bones[l] && o.name.endsWith(l) && !(l.endsWith('Arm') && !l.includes('Fore') && o.name.includes('Fore'))) m.bones[l] = o;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone());
    });
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    // the player's own back is always the closest thing on the picture
    m.thin = i === mine ? thinFigure(rig.root, 0.018, 0.009) : thinFigure(rig.root, 0.03, 0.014);
    rig.play('Idle'); // i18n-ignore: clip name
    rig.update(0.01 + i * 0.37, 0);
    m.rig = rig;
    m.clip = '';
  };
  const first = build(mine >= 0 ? mine : 0);
  void (async () => {
    await first;
    const most = quality.detail < 1 ? 4 : configs.length;
    let n = 1;
    for (let i = 0; i < configs.length && n < most && !closed; i += 1) if (i !== (mine >= 0 ? mine : 0)) { await build(i); n += 1; await new Promise((r) => setTimeout(r, 60)); }
  })();

  /** Turns a limb so that it points towards (x, y, z) in the figure's own space, `k` of the way. Its child lies along its own +y. */
  const aim = (m: Man, limb: Limb, x: number, y: number, z: number, k: number) => {
    const b = m.bones[limb];
    const next = b?.children[0];
    if (!b || !next || k < 0.01) return;
    b.updateWorldMatrix(true, false);
    from.copy(next.position).applyQuaternion(b.getWorldQuaternion(qa)).normalize();
    goal.set(x, y, z).normalize().applyQuaternion(m.rig!.root.quaternion);
    qb.setFromUnitVectors(from, goal);
    qc.identity().slerp(qb, k);
    // world turn before the bone's own: into the space of its parent
    b.parent!.getWorldQuaternion(qb).invert();
    b.quaternion.premultiply(qa.copy(qb).multiply(qc).multiply(b.parent!.getWorldQuaternion(from4)));
  };
  const from4 = new THREE.Quaternion();
  let picture = 0;
  return {
    /** The player's own avatar can be drawn. */
    first,
    ready: () => men.filter((m) => m.rig).length,
    update(dt: number, time: number, list: readonly (Shown | null)[], light: THREE.Color) {
      picture += 1;
      men.forEach((m, i) => {
        const s = list[i] ?? null;
        const { rig } = m;
        m.ring.visible = !!s && !s.lost && !s.air && s.clip === undefined;
        m.stand.visible = !!s && !rig;
        if (rig) rig.root.visible = !!s;
        if (!s) return;
        if (m.ring.visible) { m.ring.position.set(s.x, 0.03, s.z); m.ring.scale.setScalar(i === mine ? 1.2 + Math.sin(time * 4) * 0.04 : 1); m.ring.material.opacity = i === mine ? 1 : 0.72; }
        if (!rig) {
          m.stand.position.set(s.x, s.y + (s.speed > 0.5 && !s.air ? Math.abs(Math.sin(time * 9 + i)) * 0.09 : 0), s.z);
          m.stand.rotation.set(Math.min(0.28, s.speed * 0.05) + (s.lost ? time * 5 : 0), s.r, 0, 'YXZ'); // i18n-ignore: order of the axes
          return;
        }
        const soft = (now: number, to: number, a: number) => now + (to - now) * Math.min(1, dt * a);
        m.air = soft(m.air, s.air && !s.lost ? 1 : 0, 16);
        m.fall = soft(m.fall, s.lost || s.hurt ? 1 : 0, 10);
        m.push = soft(m.push, s.push, 22);
        rig.root.position.set(s.x, s.y, s.z);
        rig.root.rotation.set(s.lost ? Math.min(1.2, m.fall * 0.5) : s.hurt ? -0.22 * m.fall : 0, s.r, 0, 'YXZ'); // i18n-ignore: order of the axes
        m.thin?.show(quality.detail < 1 ? !(s.full && i === mine) : !s.full && i !== mine);
        const clip = s.clip ?? (s.air || s.lost ? 'Idle' : s.speed > 2 ? 'Run' : s.speed > 0.25 ? 'Walk' : 'Idle'); // i18n-ignore: clip names
        if (clip !== m.clip) { rig.play(clip); m.clip = clip; }
        rig.pace(s.clip ? 1 : clipPace(clip, rig.sex, s.speed, rig.height()));
        // on a weak phone the others' bones move with every second picture
        m.rest += dt;
        if (quality.detail >= 1 || i === mine || (picture + i) % 2 === 0) {
          rig.update(m.rest, time);
          m.rest = 0;
          const flail = Math.sin(time * 17 + i);
          if (m.air > 0.02) {
            aim(m, 'LeftUpLeg', 0.12, -0.72, 0.68, m.air * 0.9); aim(m, 'LeftLeg', 0.05, -0.95, -0.35, m.air * 0.9); // i18n-ignore: bone names
            aim(m, 'RightUpLeg', -0.14, -0.97, -0.12, m.air * 0.8); aim(m, 'RightLeg', -0.08, -0.72, -0.7, m.air * 0.8); // i18n-ignore: bone names
            aim(m, 'LeftArm', 0.85, 0.35, 0.35, m.air * 0.85); aim(m, 'RightArm', -0.85, 0.35, 0.35, m.air * 0.85); // i18n-ignore: bone names
            aim(m, 'LeftForeArm', 0.45, 0.8, 0.4, m.air * 0.7); aim(m, 'RightForeArm', -0.45, 0.8, 0.4, m.air * 0.7); // i18n-ignore: bone names
          }
          if (m.fall > 0.02) {
            aim(m, 'LeftArm', 0.7, 0.75 + flail * 0.35, 0.25 * flail, m.fall); aim(m, 'RightArm', -0.7, 0.75 - flail * 0.35, -0.25 * flail, m.fall); // i18n-ignore: bone names
            aim(m, 'LeftForeArm', 0.35, 0.9, 0.2 + flail * 0.4, m.fall * 0.9); aim(m, 'RightForeArm', -0.35, 0.9, 0.2 - flail * 0.4, m.fall * 0.9); // i18n-ignore: bone names
            aim(m, 'LeftUpLeg', 0.2, -0.85, 0.45 * flail, m.fall * 0.8); aim(m, 'RightUpLeg', -0.2, -0.85, -0.45 * flail, m.fall * 0.8); // i18n-ignore: bone names
          }
          if (m.push > 0.02) for (const e of [1, -1]) { aim(m, e > 0 ? 'LeftArm' : 'RightArm', e * 0.16, 0.05, 1, m.push); aim(m, e > 0 ? 'LeftForeArm' : 'RightForeArm', e * 0.02, 0.1, 1, m.push); } // i18n-ignore: bone names
        }
        // the lamps of the scene are white; the light of the place colours the figure, and the fire blackens it
        m.tone.copy(light).multiplyScalar(1 - s.burnt * 0.86);
        if (s.safe) m.tone.multiplyScalar(1.15 + Math.sin(time * 13) * 0.35);
        for (const [mat, own] of m.paint) mat.color.copy(own).multiply(m.tone);
      });
    },
    dispose() { closed = true; for (const m of men) { m.thin?.dispose(); m.rig?.dispose(); } },
  };
}
export type People = ReturnType<typeof createPeople>;
