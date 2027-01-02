import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import { clipPace, type AvatarCreatorConfig } from '@/features/avatar/public';

import { Turner } from '../../../kit/stage/soft';
import { createFigure, figureOf, type Figure } from '../../../kit/stage/figure';
import { spotTexture } from '../../../kit/stage/studio';
import { SEAT_COLORS } from '../skins';

export interface Shown {
  x: number; y?: number; z: number; r: number;
  /** Metres a second, for the feet. */
  speed: number;
  as: 'man' | 'ice';
  clip?: string;
  light: THREE.Color;
  /** 0..1: how much of the light of the place reaches the figure (at the edge of the sight). */
  seen: number;
  /** A ring under the feet; brighter for one's own. */
  ring?: 'mine' | 'other';
}
interface Man {
  rig: CreatorAvatarRig | null; thin: Figure | null; config: AvatarCreatorConfig;
  /** Materials of the figure with their own colours (skin, lips): the light of the place is laid over them. */ paint: Map<THREE.MeshStandardMaterial, THREE.Color>; ghost: THREE.Group; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; ice: THREE.Mesh; clip: string; still: boolean; tone: THREE.Color; age: number; turn: Turner;
}

export interface CrewStyle { ice: string; ring: string | null }

/** Everybody on board: the players' own avatars; who has left is a hologram, who was caught stands in ice. */
export function createCrew(scene: THREE.Scene, configs: readonly AvatarCreatorConfig[], mine: number, quality: { detail: number }, style: CrewStyle) {
  let closed = false;
  const spot = spotTexture(64, 1.5);
  const ringGeo = new THREE.RingGeometry(0.36, 0.45, 44).rotateX(-Math.PI / 2);
  // a hologram: a head over a body that ends in light
  const body = new THREE.LatheGeometry([[0.02, 0.12], [0.16, 0.3], [0.25, 0.62], [0.3, 1.0], [0.27, 1.24], [0.12, 1.36], [0.09, 1.42]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const head = new THREE.SphereGeometry(0.17, 18, 14).translate(0, 1.6, 0);
  const holo = (tone: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, tone: { value: new THREE.Color(tone) }, on: { value: 1 } },
    vertexShader: 'varying float rim; varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = position.y; rim = 1.0 - abs(dot(normalize(cameraPosition - p.xyz), normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform float t; uniform vec3 tone; uniform float on; varying float rim; varying float y; void main() { float k = (pow(rim, 1.6) * 1.1 + 0.14) * (0.8 + 0.2 * sin(y * 70.0 - t * 8.0)) * smoothstep(0.0, 0.5, y); gl_FragColor = vec4(tone * k * on, 1.0); }',
  });
  // ice: a rough crystal around the figure
  const crystal = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
  { const p = crystal.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3(); const seed = (x: number, y: number, z: number) => { const s = Math.sin(Math.round(x * 50) * 12.98 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7) * 43758.5; return s - Math.floor(s); };
    for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i); const k = 0.84 + seed(v.x, v.y, v.z) * 0.34; p.setXYZ(i, v.x * 0.52 * k, 0.86 + v.y * 1.06 * (0.9 + (k - 1) * 0.5), v.z * 0.46 * k); }
    crystal.computeVertexNormals(); }
  const iceMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tone: { value: new THREE.Color(style.ice) }, light: { value: 1 } },
    vertexShader: 'varying vec3 n; varying vec3 e; varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = position.y; n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 tone; uniform float light; varying vec3 n; varying vec3 e; varying float y;
      void main() { vec3 m = normalize(n); float rim = pow(1.0 - abs(dot(e, m)), 2.0); float glint = pow(max(0.0, dot(reflect(-e, m), normalize(vec3(-0.4, 0.8, 0.5)))), 22.0);
        gl_FragColor = vec4((tone * (0.5 + rim * 1.1) + vec3(1.0) * glint * 1.4) * light, clamp(0.3 + rim * 0.55 + glint, 0.0, 0.95));
        #include <colorspace_fragment>
      }`,
  });
  const frost = Array.from({ length: configs.length }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, color: style.ice, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.y = 0.02; m.visible = false; m.renderOrder = 2; scene.add(m); return m; });

  const men: Man[] = configs.map((config, i) => {
    const color = SEAT_COLORS[i % 8]!;
    const mat = holo(color);
    const ghost = new THREE.Group();
    for (const g of [body, head]) { const m = new THREE.Mesh(g, mat); m.renderOrder = 7; ghost.add(m); }
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: (i === mine ? style.ring : null) ?? color, transparent: true, depthWrite: false, toneMapped: false }));
    ring.renderOrder = 2; ring.position.y = 0.025;
    const ice = new THREE.Mesh(crystal, iceMat);
    ice.renderOrder = 6;
    ring.name = `ring${i}`; ice.name = `ice${i}`; // i18n-ignore: names for the store's photographs
    for (const o of [ghost, ring, ice]) { o.visible = false; scene.add(o); }
    return { rig: null, thin: null, config, paint: new Map(), ghost, ring, ice, clip: '', still: false, tone: new THREE.Color(1, 1, 1), age: 0, turn: new Turner() };
  });

  /** One avatar after the other, one's own first; on a weak phone only some, the others stay holograms. */
  const build = async (i: number): Promise<void> => {
    const m = men[i]!;
    const rig = await createRigFor(m.config).catch(() => null);
    if (!rig) return;
    if (closed) { rig.dispose(); return; }
    rig.root.visible = false;
    rig.root.name = `crew${i}`; // i18n-ignore: name for the store's photographs
    rig.root.traverse((o) => { const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const mat = mesh.material as THREE.MeshStandardMaterial; if (mat.color && !m.paint.has(mat)) m.paint.set(mat, mat.color.clone()); });
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    m.thin = createFigure(rig, figureOf(quality.detail, i === mine));
    if (m.thin.material) m.paint.set(m.thin.material, new THREE.Color(1, 1, 1));
    rig.play('Idle'); // i18n-ignore: clip name
    rig.update(0.01 + i * 0.37, 0);
    m.rig = rig;
    m.clip = '';
  };
  const first = build(mine >= 0 ? mine : 0);
  const all = (async () => {
    await first;
    for (let i = 0; i < configs.length && !closed; i += 1) if (i !== (mine >= 0 ? mine : 0)) { await build(i); await new Promise((r) => setTimeout(r, 16)); }
  })();

  const cold = new THREE.Color(0.55, 1.0, 1.55);
  let near = false;
  return {
    /** The player's own avatar can be drawn. */
    first,
    /** Everybody this phone draws as a person is there (or could not be loaded). */
    all,
    /** Close to the camera (the meeting): the whole figures. */
    close(on: boolean) { near = on; },
    ready: () => men.filter((m) => m.rig).length,
    /** `ghosts`: who flies as a hologram, also while the own body still stands in ice. */
    update(dt: number, time: number, list: readonly (Shown | null)[], ghosts: readonly (Shown | null)[]) {
      men.forEach((m, i) => {
        const s = list[i] ?? null;
        const rig = m.rig;
        (m.ghost.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.t!.value = time;
        const g = ghosts[i] ?? (rig ? null : s);
        m.ghost.visible = !!g;
        const ring = g?.ring ? g : s?.ring ? s : null;
        m.ring.visible = !!ring;
        m.ice.visible = frost[i]!.visible = s?.as === 'ice';
        if (rig) rig.root.visible = !!s;
        if (!s && !g) { m.age = 0; m.turn.reset(); return; }
        m.age += dt;
        // somebody who steps out of the dark does not jump into the picture
        const k = Math.min(1, m.age * 5) * (s ?? g)!.seen;
        if (ring) { m.ring.position.set(ring.x, (ring.y ?? 0) + 0.025, ring.z); m.ring.scale.setScalar(ring.ring === 'mine' ? 1.18 : 1); m.ring.material.opacity = (ring.ring === 'mine' ? 1 : 0.75) * k; }
        if (g) {
          m.ghost.position.set(g.x, (g.y ?? 0) + 0.12 + Math.sin(time * 2.2 + i) * 0.05, g.z);
          m.ghost.rotation.set(Math.min(0.3, g.speed * 0.06), g.r, 0, 'YXZ');
          (m.ghost.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.on!.value = k;
        }
        if (!rig || !s) return;
        rig.root.position.set(s.x, s.y ?? 0, s.z);
        m.turn.step(s.r, s.speed, dt);
        if (s.as === 'ice') rig.root.rotation.set(0, s.r, 0); else rig.root.rotation.set(m.turn.pitch, m.turn.yaw, m.turn.lean, 'YXZ'); // i18n-ignore: order of the axes
        // when the camera comes close: whole figures; on an old phone only one's own, else four or five
        m.thin?.show(!near || (i !== mine && (quality.detail < 0.7 || i > (quality.detail < 1 ? 3 : 4))));
        const frozen = s.as === 'ice';
        if (frozen) {
          m.ice.position.set(s.x, 0, s.z); m.ice.rotation.y = s.r;
          frost[i]!.position.set(s.x, 0.02, s.z);
          // caught in the middle of a movement
          if (!m.still) { m.still = true; rig.play('Excited'); rig.update(0.4, time); rig.update(0.5, time); m.clip = ''; } // i18n-ignore: clip name
        } else {
          m.still = false;
          const clip = s.clip ?? (s.speed > 2 ? 'Run' : s.speed > 0.25 ? 'Walk' : 'Idle'); // i18n-ignore: clip names
          if (clip !== m.clip) { rig.play(clip); m.clip = clip; }
          rig.pace(s.clip ? 1 : clipPace(clip, rig.sex, s.speed, rig.height()));
          rig.update(dt, time);
        }
        // the lamps of the scene are white; the light of the place colours the figure itself
        m.tone.copy(s.light).multiplyScalar(0.22 + 0.78 * k);
        if (frozen) m.tone.multiply(cold);
        for (const [mat, own] of m.paint) mat.color.copy(own).multiply(m.tone);
      });
    },
    dispose() { closed = true; for (const m of men) { m.thin?.dispose(); m.rig?.dispose(); } spot.dispose(); },
  };
}
export type Crew = ReturnType<typeof createCrew>;
