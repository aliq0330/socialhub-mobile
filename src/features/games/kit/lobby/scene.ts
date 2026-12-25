import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import { clipPace, type AvatarCreatorConfig } from '@/features/avatar/public';

import { ease, Turner } from '../stage/soft';
import type { StageScene } from '../stage/Stage3D';
import { createShadows, disposeScene } from '../stage/studio';

import type { LobbyRoom } from './types';
import { EMOTES, MOST, type LobbyPlan, type Pose } from './walk';

export interface LobbyGuest {
  id: string;
  color: string;
  ready: boolean;
  /** Their connection is lost: drawn pale. */
  away: boolean;
  /** null = not known yet. */
  avatar: AvatarCreatorConfig | null;
}
export interface LobbyMoment {
  /** Places of the names: x, y (0..1 of the picture) and 1 = shown, for every guest. */
  tags: number[];
  dt: number;
}
export interface LobbyScene extends StageScene {
  /** Who is here, in the order of the list. */
  guests(list: readonly LobbyGuest[], ready: boolean): void;
  /** Done when everybody who is here now wears their avatar. */
  dressed(): Promise<void>;
  /** How far the camera is turned: the stick is turned with it. */
  turned(): number;
}

interface Figure {
  guest: LobbyGuest;
  rig: CreatorAvatarRig | null;
  asked: AvatarCreatorConfig | null;
  clip: string;
  turn: Turner;
  paint: Map<THREE.MeshStandardMaterial, THREE.Color>;
  ghost: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  shine: number;
  pale: number;
  gone: boolean;
}

const READY = '#58F09A';
const MOST_TURN = 0.75;

/** The room, the people in it as their own avatars, and the camera behind the viewer's own figure. The numbers of everybody come from `poses`. */
export async function buildLobby(
  renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, plan: LobbyPlan, room: LobbyRoom,
  style: { mine: string | null; motion: boolean }, on: { poses(dt: number): ReadonlyMap<string, Pose>; moment(m: LobbyMoment): void; tap(id: string): void },
): Promise<LobbyScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#02040A');
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 160);
  scene.add(room.group);
  scene.add(new THREE.HemisphereLight('#F2F6FF', '#6A7488', 1.75));
  const key = new THREE.DirectionalLight('#FFFFFF', 1.7);
  key.position.set(-3, 7, 6);
  scene.add(key);
  const shadows = createShadows(MOST, 0.6);
  scene.add(shadows.mesh);

  const ringGeo = new THREE.RingGeometry(0.36, 0.45, 44).rotateX(-Math.PI / 2);
  const haloGeo = new THREE.RingGeometry(0.52, 0.6, 52).rotateX(-Math.PI / 2);
  // somebody whose avatar is not loaded yet: a figure of light
  const body = new THREE.LatheGeometry([[0.02, 0.12], [0.16, 0.3], [0.25, 0.62], [0.3, 1.0], [0.27, 1.24], [0.12, 1.36], [0.1, 1.46], [0.17, 1.56], [0.17, 1.66], [0.1, 1.76], [0, 1.78]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const light = (tone: string) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, tone: { value: new THREE.Color(tone) } },
    vertexShader: 'varying float rim; varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = position.y; rim = 1.0 - abs(dot(normalize(cameraPosition - p.xyz), normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform float t; uniform vec3 tone; varying float rim; varying float y; void main() { float k = (pow(rim, 1.6) * 1.1 + 0.14) * (0.8 + 0.2 * sin(y * 70.0 - t * 8.0)) * smoothstep(0.0, 0.5, y); gl_FragColor = vec4(tone * k, 1.0); }',
  });
  const plain = (tone: string) => new THREE.MeshBasicMaterial({ color: tone, transparent: true, depthWrite: false, toneMapped: false });

  const people = new Map<string, Figure>();
  let list: readonly LobbyGuest[] = [];
  let allReady = false;
  let closed = false;
  let busy = false;
  /** Dressing whoever is in the room now. */
  let dressing: Promise<void> = Promise.resolve();
  const whole = quality.detail < 1 ? 5 : MOST;

  const undress = (f: Figure) => { if (!f.rig) return; scene.remove(f.rig.root); f.rig.dispose(); f.rig = null; f.paint.clear(); f.clip = ''; };
  /** One avatar after the other, one's own first. */
  const dress = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      for (;;) {
        const wearing = [...people.values()].filter((f) => f.rig).length;
        const next = [...list].sort((a, b) => Number(b.id === style.mine) - Number(a.id === style.mine)).map((g) => people.get(g.id)!)
          .find((f) => f.guest.avatar && f.asked !== f.guest.avatar && (f.rig || wearing < whole));
        if (!next || closed) return;
        const config = next.guest.avatar!;
        next.asked = config;
        const rig = await createRigFor(config).catch(() => null);
        if (!rig) continue;
        if (closed || next.gone) { rig.dispose(); continue; }
        undress(next);
        rig.root.traverse((o) => { const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const mat = mesh.material as THREE.MeshStandardMaterial; if (mat.color && !next.paint.has(mat)) next.paint.set(mat, mat.color.clone()); });
        rig.root.visible = false;
        scene.add(rig.root);
        rig.play('Idle'); // i18n-ignore: clip name
        rig.update(0.01 + Math.random() * 2, 0);
        next.rig = rig;
        await new Promise((r) => setTimeout(r, 60));
      }
    } finally { busy = false; }
  };

  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const [wantEye, wantAim, shot] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tone = new THREE.Color();
  let [time, aspect, cut, yaw, yawFrom, yawTo] = [0, 1, true, 0, 0, 0];
  let [dragging, dragAt] = [false, 0];
  let places: { id: string; x: number; y: number }[] = [];

  const api: LobbyScene = {
    scene, camera,
    guests(next, ready) {
      list = next.slice(0, MOST);
      allReady = ready;
      const here = new Set(list.map((g) => g.id));
      for (const [id, f] of people) if (!here.has(id)) { f.gone = true; undress(f); scene.remove(f.ghost, f.ring, f.halo); f.ghost.material.dispose(); f.ring.material.dispose(); f.halo.material.dispose(); people.delete(id); }
      for (const g of list) {
        const f = people.get(g.id);
        if (f) { f.guest = g; f.ring.material.color.set(g.color); f.ghost.material.uniforms.tone!.value.set(g.color); continue; }
        const made: Figure = { guest: g, rig: null, asked: null, clip: '', turn: new Turner(), paint: new Map(), ghost: new THREE.Mesh(body, light(g.color)), ring: new THREE.Mesh(ringGeo, plain(g.color)), halo: new THREE.Mesh(haloGeo, plain(READY)), shine: g.ready ? 1 : 0, pale: 0, gone: false };
        made.ghost.renderOrder = 7; made.ring.renderOrder = made.halo.renderOrder = 2;
        scene.add(made.ghost, made.ring, made.halo);
        people.set(g.id, made);
      }
      if (!busy) dressing = dress();
    },
    dressed: () => dressing,
    turned: () => yaw,
    grab: {
      start: () => { yawFrom = yawTo; return true; },
      move: (at) => { if (!dragging) { dragging = true; dragAt = at.x; } yawTo = Math.max(-MOST_TURN, Math.min(MOST_TURN, yawFrom - (at.x - dragAt) * 0.7)); },
      end: () => { dragging = false; },
    },
    tap(at) {
      let best = 0.2;
      let id = '';
      for (const p of places) { const d = Math.hypot((p.x - at.x) * aspect, (p.y - at.y) * 0.6); if (d < best) { best = d; id = p.id; } }
      if (id) on.tap(id);
    },
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    update(dt) {
      time += dt;
      const still = style.motion ? time : 0;
      const poses = on.poses(dt);
      list.forEach((g, i) => {
        const f = people.get(g.id)!;
        const p = poses.get(g.id);
        f.ghost.visible = !!p && !f.rig;
        f.ring.visible = f.halo.visible = !!p;
        if (f.rig) f.rig.root.visible = !!p;
        if (!p) { shadows.hide(i); return; }
        f.shine = ease(f.shine, g.ready ? 1 : 0, 6, dt);
        f.pale = ease(f.pale, g.away ? 1 : 0, 4, dt);
        f.ring.position.set(p.x, 0.022, p.z);
        f.ring.scale.setScalar(g.id === style.mine ? 1.15 : 1);
        f.ring.material.opacity = (g.id === style.mine ? 1 : 0.7) * (1 - f.pale * 0.6);
        f.halo.position.set(p.x, 0.02, p.z);
        f.halo.scale.setScalar(0.7 + f.shine * 0.45 + Math.sin(still * 3 + i) * 0.03);
        f.halo.material.opacity = f.shine * 0.9;
        shadows.set(i, p.x, 0.018, p.z, 0.46);
        f.turn.step(p.r, p.v, dt, 11);
        f.ghost.position.set(p.x, 0, p.z); f.ghost.rotation.y = f.turn.yaw; f.ghost.material.uniforms.t!.value = still;
        const rig = f.rig;
        if (!rig) return;
        rig.root.position.set(p.x, 0, p.z);
        rig.root.rotation.set(f.turn.pitch, f.turn.yaw, f.turn.lean, 'YXZ'); // i18n-ignore: order of the axes
        const clip = p.v > 2.1 ? 'Run' : p.v > 0.2 ? 'Walk' : p.e >= 0 ? EMOTES[p.e]! : 'Idle'; // i18n-ignore: clip names
        if (clip !== f.clip) { rig.play(clip); f.clip = clip; }
        rig.pace(p.v > 0.2 ? clipPace(clip, rig.sex, p.v, rig.height()) : 1);
        rig.update(dt, time);
        room.lightAt(p.x, p.z, tone).multiplyScalar(1 - f.pale * 0.55);
        for (const [mat, own] of f.paint) mat.color.copy(own).multiply(tone);
      });
      for (let i = list.length; i < MOST; i += 1) shadows.hide(i);

      /* ---- camera: in front of the open side, after one's own figure; a finger turns it a little */
      yaw = style.motion ? ease(yaw, yawTo, 12, dt) : yawTo;
      const me = style.mine ? poses.get(style.mine) : undefined;
      const tall = Math.max(0, Math.min(1, (1.35 - aspect) / 0.85));
      // upright the width decides: six and a half metres of the room
      const d = Math.max(8.2, 6.5 / (2 * Math.tan((42 * Math.PI) / 360) * aspect));
      const down = 0.36 + tall * 0.16;
      const edge = Math.min(plan.w / 2, 2.6 + (1 - tall) * 1.6);
      const x = Math.max(edge, Math.min(plan.w - edge, me?.x ?? plan.w / 2));
      const z = Math.max(plan.h * 0.36, Math.min(plan.h * 0.74, me?.z ?? plan.h / 2));
      wantAim.set(x, 1.05, z + tall * 0.35);
      wantEye.set(x + Math.sin(yaw) * Math.cos(down) * d, 1.05 + Math.sin(down) * d, z + tall * 0.35 + Math.cos(yaw) * Math.cos(down) * d);
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * 7);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      cut = false;
      camera.position.copy(eye); camera.lookAt(aim);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      room.update(dt, { time: still, ready: allReady, camera, aspect, motion: style.motion });

      const tags: number[] = [];
      places = [];
      for (const g of list) {
        const p = poses.get(g.id);
        if (!p) { tags.push(0, 0, 0); continue; }
        shot.set(p.x, 1.0, p.z).project(camera);
        places.push({ id: g.id, x: shot.x, y: shot.y });
        shot.set(p.x, 2.08, p.z).project(camera);
        tags.push((shot.x + 1) / 2, (1 - shot.y) / 2, Math.abs(shot.x) < 1.15 && Math.abs(shot.y) < 1.1 ? 1 : 0);
      }
      on.moment({ tags, dt });
      return true;
    },
    lighten() { room.lighten(); },
    dispose() {
      closed = true;
      for (const f of people.values()) { f.gone = true; undress(f); }
      room.dispose(); shadows.dispose(); disposeScene(scene);
    },
  };
  return api;
}
