import * as THREE from 'three';

import { createRigFor, type CreatorAvatarRig } from '@/features/avatar';
import type { AvatarClipId, AvatarCreatorConfig } from '@/features/avatar/public';
import { EMOTE_CLIP, getEmote } from '@/shared/venue/emotes';

import { ease } from '../kit/stage/soft';
import type { StageScene } from '../kit/stage/Stage3D';
import { createShadows, disposeScene } from '../kit/stage/studio';

import { PLACES, PODIUM, placeX, podiumView } from './podium';

export interface StageGuest {
  id: string;
  /** null = not known yet. */
  avatar: AvatarCreatorConfig | null;
  tone: 'leader' | 'ready' | 'waiting';
  /** Not in the app now: drawn darker. */
  away: boolean;
  talking: boolean;
  /** The dance or movement they do; null = they stand. */
  dance: string | null;
}
export interface CrewScene extends StageScene {
  guests(list: readonly StageGuest[]): void;
  /** Done when everybody who is here now wears their avatar. */
  dressed(): Promise<void>;
  /** Draws once more, for a photograph. */
  shoot(): void;
}

const RING = { leader: '#D7FF3E', ready: '#6EE7A0', waiting: '#B79BFF', empty: '#5A3BB8' };
const IDLE: AvatarClipId = 'Idle'; // i18n-ignore: clip name
const clipOf = (e: string | null): AvatarClipId => { const d = e ? getEmote(e) : undefined; return (d && EMOTE_CLIP[d.animation]) ?? IDLE; };

const lamp = (color: string, power: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); return l; };
/** A colour of the theme as the numbers of the screen: the backdrop is painted without tone mapping. */
const plainRgb = (css: string) => { const c = new THREE.Color(css); const out = { r: 0, g: 0, b: 0 }; c.getRGB(out, THREE.SRGBColorSpace); return new THREE.Vector3(out.r, out.g, out.b); };

/**
 * The violet stage of a group: up to four people on podiums as their own avatars. `still`: a picture for the card on the Games page, which costs nothing
 * once it is drawn. `pad`: points at the top, at the right and at the bottom that belong to other things.
 */
export async function buildCrewStage(renderer: THREE.WebGLRenderer, style: { base: string; motion: boolean; still: boolean; /** The still picture is finished. */ done?: () => void }, pad: () => { top: number; right: number; bottom: number }): Promise<CrewScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.5, 80);
  scene.add(new THREE.HemisphereLight('#FFF3FF', '#6A45D8', 1.15), lamp('#FFF1E2', 2.6, 2.2, 4.5, 4.5), lamp('#B79BFF', 2.4, -3, 2.5, -2.5), lamp('#8A5CFF', 1.8, 3, 2, -2.5), lamp('#FFFFFF', 0.6, -2, 1, 3));

  const uniforms = { time: { value: 0 }, heart: { value: new THREE.Vector2(0.5, 0.5) }, shape: { value: 1 }, base: { value: plainRgb(style.base) } };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform vec2 heart; uniform float shape; uniform vec3 base; varying vec2 u;
      void main() {
        vec3 c = mix(vec3(0.180, 0.086, 0.439), vec3(0.310, 0.153, 0.745), smoothstep(0.35, 1.0, u.y));
        vec2 d = (u - heart) * vec2(shape, 1.0); float r = length(d);
        float a = atan(d.y, d.x) / 6.2831853 * 20.0 + time * 0.035; float w = fwidth(a) * 0.75; float s = abs(fract(a) - 0.5);
        c += vec3(0.060, 0.050, 0.075) * smoothstep(0.25 - w, 0.25 + w, s) * smoothstep(0.02, 0.18, r) * step(w, 0.5);
        c += vec3(0.30, 0.22, 0.42) * pow(max(0.0, 1.0 - r / 0.62), 1.7);
        c = mix(base, c, smoothstep(0.0, 0.30, u.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);

  const baseGeo = new THREE.CylinderGeometry(PODIUM.radius, PODIUM.radius + 0.03, PODIUM.height, 56);
  const ringGeo = new THREE.TorusGeometry(PODIUM.radius, 0.018, 12, 80).rotateX(Math.PI / 2);
  const waveGeo = new THREE.RingGeometry(PODIUM.radius * 0.9, PODIUM.radius, 56).rotateX(-Math.PI / 2);
  const shadows = createShadows(PLACES * 2, 0.6);
  scene.add(shadows.mesh);
  const spots = Array.from({ length: PLACES }, (_, i) => {
    const base = new THREE.Mesh(baseGeo, new THREE.MeshStandardMaterial({ color: '#7A4DFF', roughness: 0.45 }));
    base.position.set(placeX(i), PODIUM.height / 2, 0);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RING.empty, toneMapped: false }));
    ring.position.set(placeX(i), PODIUM.height, 0);
    const wave = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ color: RING.ready, toneMapped: false, transparent: true, depthWrite: false, opacity: 0 }));
    wave.position.set(placeX(i), PODIUM.height + 0.006, 0);
    scene.add(base, ring, wave);
    shadows.set(i, placeX(i), 0.002, 0.03, 0.66);
    return { base, ring, wave, talk: 0, rise: 0 };
  });

  interface Figure { guest: StageGuest; rig: CreatorAvatarRig | null; asked: AvatarCreatorConfig | null; clip: string; paint: Map<THREE.MeshStandardMaterial, THREE.Color>; dark: number; gone: boolean }
  const people = new Map<string, Figure>();
  let list: readonly StageGuest[] = [];
  let [closed, busy, fresh, time] = [false, false, 3, 0];
  let dressing: Promise<void> = Promise.resolve();
  const undress = (f: Figure) => { if (!f.rig) return; scene.remove(f.rig.root); f.rig.dispose(); f.rig = null; f.paint.clear(); f.clip = ''; };
  const dress = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      for (;;) {
        const next = list.map((g) => people.get(g.id)!).find((f) => f.guest.avatar && f.asked !== f.guest.avatar);
        if (!next || closed) return;
        const config = next.guest.avatar!;
        next.asked = config;
        const rig = await createRigFor(config).catch(() => null);
        if (!rig) continue;
        if (closed || next.gone) { rig.dispose(); continue; }
        undress(next);
        rig.root.traverse((o) => { const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; mesh.frustumCulled = false; const mat = mesh.material as THREE.MeshStandardMaterial; if (mat.color && !next.paint.has(mat)) next.paint.set(mat, mat.color.clone()); });
        scene.add(rig.root);
        rig.play(IDLE);
        rig.update(style.still ? 0.4 + list.findIndex((g) => g.id === next.guest.id) * 1.1 : Math.random() * 2, 0);
        next.rig = rig;
        fresh = 3;
        await new Promise((r) => setTimeout(r, 40));
      }
    } finally { busy = false; }
  };

  return {
    scene, camera,
    guests(next) {
      list = next.slice(0, PLACES);
      const here = new Set(list.map((g) => g.id));
      for (const [id, f] of people) if (!here.has(id)) { f.gone = true; undress(f); people.delete(id); }
      for (const g of list) {
        const f = people.get(g.id);
        if (f) f.guest = g; else people.set(g.id, { guest: g, rig: null, asked: null, clip: '', paint: new Map(), dark: g.away ? 1 : 0, gone: false });
      }
      fresh = 3;
      if (!busy) dressing = dress();
    },
    dressed: () => dressing,
    shoot: () => renderer.render(scene, camera),
    resize(w, h) {
      const { top, right, bottom } = pad();
      const v = podiumView(w - right, h, top, bottom);
      camera.fov = v.fov;
      camera.aspect = Math.max(1, w) / Math.max(1, h);
      camera.position.set(...v.eye);
      camera.lookAt(...v.look);
      camera.setViewOffset(w, h, right / 2, (-v.shift * h) / 2, w, h);
      const chest = v.places[0]!.chest;
      uniforms.heart.value.set((w - right) / 2 / w, 1 - chest / Math.max(1, h));
      uniforms.shape.value = camera.aspect;
      fresh = 3;
    },
    update(dt) {
      time += dt;
      uniforms.time.value = style.motion && !style.still ? time : 0;
      spots.forEach((s, i) => {
        const g = list[i];
        const f = g ? people.get(g.id)! : null;
        s.base.material.color.set(g ? '#7A4DFF' : '#43249C');
        s.ring.material.color.set(g ? RING[g.tone] : RING.empty);
        s.talk = ease(s.talk, g?.talking ? 1 : 0, 9, dt);
        s.wave.visible = s.talk > 0.02;
        s.wave.material.color.set(g ? RING[g.tone] : RING.ready);
        s.wave.scale.setScalar(1 + s.talk * (0.14 + (style.motion ? 0.07 * Math.sin(time * 9) : 0)));
        s.wave.material.opacity = s.talk * 0.85;
        if (!f?.rig) { shadows.hide(PLACES + i); s.rise = 0; return; }
        s.rise = style.motion && !style.still ? ease(s.rise, 1, 7, dt) : 1;
        f.dark = ease(f.dark, g!.away ? 1 : 0, 4, style.still ? 9 : dt);
        const rig = f.rig;
        const clip = style.still ? IDLE : clipOf(g!.dance);
        if (clip !== f.clip) { rig.play(clip); f.clip = clip; }
        rig.root.position.set(placeX(i), PODIUM.height, 0);
        rig.root.rotation.y = -placeX(i) * 0.06;
        rig.root.scale.setScalar(0.86 + 0.14 * s.rise);
        rig.update(style.still ? 0.0001 : dt, style.still ? 0 : time);
        shadows.set(PLACES + i, placeX(i), PODIUM.height + 0.004, 0.01, 0.34);
        for (const [mat, own] of f.paint) mat.color.copy(own).multiplyScalar(1 - f.dark * 0.62);
      });
      // a still picture is drawn a few times after a change, and then never again
      if (!style.still) return true;
      fresh -= 1;
      if (fresh === 0 && !busy) style.done?.();
      return fresh > 0 || busy;
    },
    dispose() {
      closed = true;
      for (const f of people.values()) { f.gone = true; undress(f); }
      shadows.dispose();
      disposeScene(scene);
    },
  };
}
