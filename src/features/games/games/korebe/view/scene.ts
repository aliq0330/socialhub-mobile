import * as THREE from 'three';

import { zoom } from '../../../kit/arena/zoom';
import { isGone } from '../../../kit/arena/party';
import type { PartyScene } from '../../../kit/arena/useParty';
import type { Input } from '../../../kit/arena/types';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { FLAG, REACH, TIME, WHO, noise, type Happened, type Kind, type View } from '../engine/sim';

import { loadHall, type Hour } from './hall';
import { BANDS, LANTERNS, RINGS } from '../skins';
import { SEAT_COLORS, loadPeople, type Figure, type Loop } from './people';

export interface KorebeStyle { hour: Hour; rings: boolean; blindfold: string; shake: boolean; motion: boolean; band: string; ring: string; lantern: string }
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[]; heard: View['heard'] }
export interface KorebeScene extends StageScene {
  /** The end: the three best on the fountain's steps, the rest around them. */
  finale(order: readonly number[]): void;
}

const HEARD: Readonly<Record<Kind, string>> = { step: '#FFE3A8', clap: '#FFB43C', touch: '#FF5A7A', giggle: '#FF9BD8', gong: '#B8A2FF', sweet: '#FFC0D8', dash: '#8FE3FF' };
const DANCES: readonly Loop[] = ['Dance1', 'Dance2', 'Dance3']; // i18n-ignore: clip names

export async function buildKorebe(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: KorebeStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<KorebeScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = style.hour === 'night' ? 1.25 : 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const night = style.hour === 'night';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(night ? '#0B0814' : '#1C100A');
  const camera = new THREE.PerspectiveCamera(44, 1, 0.3, 40);
  const [hall, people] = await Promise.all([loadHall(style.hour, quality, LANTERNS[style.lantern] ?? null), loadPeople(quality.detail < 1, BANDS[style.band])]);
  scene.add(hall.group);
  // Only the people are lit by lamps; the hall brings its own light.
  scene.add(new THREE.HemisphereLight(night ? '#FFD9B0' : '#FFF3E0', night ? '#5A2F22' : '#8A5638', 1.7));
  const key = new THREE.DirectionalLight(night ? '#FFC07A' : '#FFE9C8', 1.9);
  key.position.set(-3, 6, 4);
  scene.add(key);

  const figures: Figure[] = [];
  const look: number[] = [];
  let weak = quality.detail < 1;
  let picture = 0;
  const rest: number[] = [];
  const shadows = createShadows(8, 0.62);
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.4);
  const c = new THREE.Color();
  const light = new THREE.Color();
  const o = new THREE.Object3D();

  /* ------------------------------------------------ rings on the floor */
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const ringGeo = flat(new THREE.RingGeometry(0.34, 0.41, 40));
  const seatRings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const noiseRing = new THREE.Mesh(flat(new THREE.RingGeometry(0.972, 1, 72)), new THREE.MeshBasicMaterial({ color: '#FFE3A8', transparent: true, opacity: 0, depthWrite: false }));
  const danger = new THREE.Mesh(flat(new THREE.RingGeometry(0.93, 1, 56)), new THREE.MeshBasicMaterial({ color: '#FF4D4D', transparent: true, opacity: 0, depthWrite: false }));
  // Where the hands of the blindfolded reach when they lunge.
  const cone = new THREE.Mesh(flat(new THREE.CircleGeometry(REACH.catch + 0.35, 24, -Math.PI / 2 - 0.95, 1.9)), new THREE.MeshBasicMaterial({ color: '#FF6A5A', transparent: true, opacity: 0, depthWrite: false }));
  for (const m of [noiseRing, danger, cone]) { m.renderOrder = 2; m.position.y = 0.03; scene.add(m); }

  /* ------------------------------------------------ what the blindfolded hears: rings where it seems to be, a mark around the own feet towards it */
  interface Wave { ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; dot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; mark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; age: number; span: number; x: number; z: number; err: number; power: number }
  const waveGeo = flat(new THREE.RingGeometry(0.84, 1, 48));
  const dotGeo = flat(new THREE.PlaneGeometry(1, 1));
  const markGeo = flat(new THREE.RingGeometry(1.02, 1.16, 20, 1, -Math.PI / 2 - 0.3, 0.6));
  const above = (map?: THREE.Texture) => new THREE.MeshBasicMaterial({ map: map ?? null, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const waves: Wave[] = Array.from({ length: 12 }, () => {
    const w: Wave = { ring: new THREE.Mesh(waveGeo, above()), dot: new THREE.Mesh(dotGeo, above(spot)), mark: new THREE.Mesh(markGeo, above()), age: 9, span: 1, x: 0, z: 0, err: 0, power: 1 };
    for (const m of [w.ring, w.dot, w.mark]) { m.renderOrder = 60; m.visible = false; m.position.y = 0.05; scene.add(m); }
    return w;
  });
  const touchDots = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(dotGeo, above(spot)); m.material.color.set('#FF7A5A'); m.scale.setScalar(1.5); m.position.y = 0.9; m.renderOrder = 61; m.visible = false; scene.add(m); return m; });
  let nextWave = 0;
  const hear = (kind: Kind, x: number, z: number, err: number) => {
    const w = waves[nextWave % waves.length]!;
    nextWave += 1;
    Object.assign(w, { age: 0, span: kind === 'step' ? 1.1 : kind === 'gong' ? 2.6 : 1.9, x, z, err, power: kind === 'step' ? 0.75 : 1.2 });
    for (const m of [w.ring, w.dot, w.mark]) m.material.color.set(HEARD[kind]);
  };

  /* ------------------------------------------------ the blindfold in front of the eyes: a cloth that lets a little of the near floor through */
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { on: { value: 0 }, at: { value: new THREE.Vector2() }, size: { value: 0.4 }, aspect: { value: 1 }, dark: { value: style.blindfold === 'dark' ? 0.985 : style.blindfold === 'light' ? 0.86 : 0.95 }, t: { value: 0 }, near: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform float on; uniform vec2 at; uniform float size; uniform float aspect; uniform float dark; uniform float t; uniform float near; varying vec2 p;
      void main() {
        vec2 q = vec2((p.x - at.x) * aspect, p.y - at.y);
        float d = length(q);
        float weave = sin(p.x * aspect * 210.0) * sin(p.y * 210.0);
        float fold = sin(p.y * 7.0 + sin(p.x * 2.4) * 1.2) * 0.5 + 0.5;
        vec3 cloth = mix(vec3(0.011, 0.0012, 0.0024), vec3(0.03, 0.0026, 0.005), fold) * (1.0 + weave * 0.3);
        cloth += vec3(0.3, 0.03, 0.015) * near * smoothstep(size * 2.6, size * 0.6, d);
        float a = mix(0.18, dark, smoothstep(size * 0.55, size * 1.25, d));
        gl_FragColor = vec4(cloth, a * on);
        #include <colorspace_fragment>
      }`,
  }));
  veil.frustumCulled = false;
  veil.renderOrder = 50;
  scene.add(veil);

  /* ------------------------------------------------ lokum, sparks, paper */
  const cube = new THREE.BoxGeometry(0.17, 0.17, 0.17);
  const lokum = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#7A2A4A', emissiveIntensity: 0.6 }), 9);
  for (let i = 0; i < 9; i += 1) lokum.setColorAt(i, c.set(['#FF8FB8', '#FFD0E0', '#B8E68A'][i % 3]!));
  lokum.frustumCulled = false;
  scene.add(lokum);
  const halo = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ map: spot, color: '#FF9AC0', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.y = 0.035; m.renderOrder = 2; m.visible = false; scene.add(m); return m; });
  const MANY = quality.detail < 1 ? 40 : 90;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  sparks.renderOrder = 5;
  scene.add(sparks);
  const spark = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.1, tone: '#FFFFFF' }));
  let next = 0;
  const burst = (n: number, x: number, y: number, z: number, power: number, size: number, tone: string) => {
    if (!style.motion) return;
    for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.283; const h = Math.random(); Object.assign(spark[next]!, { x, y, z, vx: Math.cos(a) * h * power, vz: Math.sin(a) * h * power, vy: power * (0.35 + Math.random() * 0.8), life: 0.7, span: 0.7, size, tone }); next = (next + 1) % MANY; }
  };
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const paper = createConfetti(['#D8344A', '#F2C14E', '#12B5A6', '#FFF1D6', '#3F7BFF']);
  scene.add(paper.mesh);

  /* ------------------------------------------------ play */
  const before: { x: number; z: number; v: number }[] = [];
  const mode: { loop?: Loop; until: number }[] = [];
  let told = -1;
  let toldHeard = -1;
  let time = 0;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let order: readonly number[] | null = null;
  let since = 0;
  const eye = new THREE.Vector3(0, 7, 9);
  const aim = new THREE.Vector3(0, 0.9, 0);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  let blindOn = 0;
  let heart = 0;

  const ensure = (v: Pick<View, 'who'>) => {
    v.who.forEach((bits, i) => {
      if (figures[i] && look[i] === bits) return;
      if (figures[i]) scene.remove(figures[i]!.root);
      const f = people.make(bits & WHO.girl ? 'girl' : 'boy', i);
      f.root.scale.setScalar(bits & WHO.tall ? 0.97 : 0.86);
      scene.add(f.root);
      figures[i] = f;
      look[i] = bits;
      if (!seatRings[i]) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: SEAT_COLORS[i % 7]!, transparent: true, opacity: 0.85, depthWrite: false })); m.position.y = 0.028; m.renderOrder = 2; m.name = `seat${i}`; scene.add(m); seatRings[i] = m; }
      before[i] = { x: 0, z: 0, v: 0 };
      mode[i] = { until: 0 };
    });
  };

  // One of each before the first picture, so that their shaders are ready (`Stage3D` draws everything once behind the loading screen).
  ensure({ who: [WHO.girl, 0] });

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z] = e;
    const f = figures[seat];
    if (kind === 'clap') { f?.shot('Clap'); burst(5, x, 1.15, z, 1.4, 0.12, '#FFD27A'); } // i18n-ignore: clip names
    else if (kind === 'touch') { f?.shot('Reach'); burst(12, x, 1.0, z, 2, 0.16, '#FF6F8F'); } // i18n-ignore: clip names
    else if (kind === 'sweet') burst(14, x, 0.3, z, 1.8, 0.14, '#FFB0D0');
    else if (kind === 'dash') burst(8, x, 0.1, z, 1.2, 0.2, '#CDEBFF');
    else if (kind === 'giggle') mode[seat] = { loop: 'Laugh', until: time + 1.4 }; // i18n-ignore: clip names
    else if (kind === 'lunge') { f?.shot('Lunge'); } // i18n-ignore: clip names
    else if (kind === 'miss') { f?.shot('Stumble'); burst(8, x, 0.1, z, 1.2, 0.18, '#E8D2B0'); if (style.shake && seat === v.me) jolt = 0.5; } // i18n-ignore: clip names
    else if (kind === 'caught') { if (style.shake) jolt = 0.8; burst(18, x, 1.1, z, 2.4, 0.16, '#FFE08A'); }
    else if (kind === 'right') { mode[seat] = { loop: 'Cheer', until: time + 3 }; if (style.motion) paper.burst(x, 1.4, z, 0.05, 3.6); } // i18n-ignore: clip names
    else if (kind === 'wrong') { mode[seat] = { loop: 'Laugh', until: time + 2.6 }; mode[v.ebe] = { loop: 'Shame', until: time + 2.6 }; } // i18n-ignore: clip names
  };

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(list) { order = list; since = 0; if (style.motion) paper.burst(0, 2.2, 2.4, 0.06, 5); },
    update(dt) {
      time += dt;
      since += dt;
      picture += 1;
      const f = on.frame(dt, on.input());
      if (!f) { for (const p of figures) p.root.visible = false; camera.position.set(Math.sin(time * 0.12) * 3, 5.2, 8.4); camera.lookAt(0, 0.8, -0.6); eye.copy(camera.position); hall.update(dt, time, eye, { x: 0, z: 0 }, style.motion); veil.visible = false; return true; }
      const v = f.v;
      ensure(v);
      const fresh = v.ev.filter((e) => e[0] > told);
      const heard = v.heard.filter((e) => e[0] > toldHeard);
      if (told < 0) { fresh.length = 0; heard.length = 0; }
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      toldHeard = Math.max(toldHeard, v.heard.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);
      for (const h of heard) hear(h[1], h[2], h[3], h[4]);
      on.moment({ v, seat: f.seat, running: f.running, fresh, heard });

      const g = v.grab;
      const over = order !== null;
      const blind = v.me >= 0 && v.me === v.ebe && !over && v.ph !== 'reveal' && v.ph !== 'over';
      const held = v.ph === 'guess' || v.ph === 'reveal';
      const spin = v.ph === 'intro' ? Math.min(1, v.t / TIME.intro) : 0;

      /* ---- people */
      figures.forEach((p, i) => {
        let at = f.at[i] ?? null;
        let loop: Loop | undefined;
        const m = v.men[i] ?? null;
        if (over) {
          const rank = order!.indexOf(i);
          const n = order!.length;
          const a = rank < 3 ? null : ((rank - 3 - (n - 4) / 2) * 0.62);
          at = a === null ? [[0, 1.15, -1.15][rank]!, [2.75, 2.45, 2.45][rank]!, [0, -0.2, 0.2][rank]!] : [Math.sin(a) * 2.9, 2.2 - Math.cos(a) * 1.0 + 0.4, -a * 0.4];
          loop = rank === 0 ? DANCES[i % 3] : rank < 3 ? (rank === 1 ? 'Cheer' : DANCES[(i + 1) % 3]) : 'Idle'; // i18n-ignore: clip names
          if (rank >= 3 && Math.floor(time * 0.7 + i) % 3 === 0 && Math.random() < dt * 2) p.shot('Clap'); // i18n-ignore: clip names
        }
        const ring = seatRings[i]!;
        if (!at || isGone(v, i)) { p.root.visible = false; ring.visible = false; shadows.hide(i); before[i]!.v = 0; return; }
        const [x, z, r] = at;
        const q = before[i]!;
        const moved = Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3);
        const real = i === v.me && v.own && !over ? Math.hypot(v.own.vx, v.own.vz) : moved > 12 ? 0 : moved;
        q.v += (real - q.v) * Math.min(1, dt * 12);
        q.x = x; q.z = z;
        p.place(x, z, r, over ? 0 : q.v, dt);
        p.root.visible = true;
        const isEbe = i === v.ebe && !over;
        if (!over && g && g.seat === i && v.ph === 'guess') loop = 'Shock'; // i18n-ignore: clip names
        if (!loop && mode[i]!.until > time) loop = mode[i]!.loop;
        if (!loop && held && !isEbe && g?.seat !== i) loop = i % 2 ? 'Alert' : 'Idle'; // i18n-ignore: clip names
        const state = i === v.me && v.own ? { m: v.own.m, f: (v.own.dash > 0 ? FLAG.dash : 0) + (v.own.stun > 0 ? FLAG.stun : 0) + (v.own.lis > 0 ? FLAG.listen : 0) } : (m ?? { m: 0 as const, f: 0 });
        p.bind(isEbe ? 1 : 0);
        p.light(hall.lightAt(x, z, light));
        // who cannot be caught right now flickers a little
        const safe = !over && ((i === v.me ? (v.own?.safe ?? 0) > 0 : ((m?.f ?? 0) & FLAG.safe) !== 0));
        p.fade(safe && style.motion ? 0.66 + Math.sin(time * 14) * 0.2 : 1);
        p.root.visible = true;
        // on a weak phone the others' bones move with every second picture
        rest[i] = (rest[i] ?? 0) + dt;
        if (!weak || i === v.me || (picture + i) % 2 === 0) { p.update(state, spin > 0 && isEbe ? 0.9 : over ? 0 : q.v, isEbe, rest[i]!, loop); rest[i] = 0; }
        shadows.set(i, x, 0.02, z, 0.42 * p.root.scale.x);
        ring.visible = !over && !isEbe && !blind;
        ring.position.x = x; ring.position.z = z;
        ring.scale.setScalar(i === v.me ? 1.25 + (style.motion ? Math.sin(time * 4) * 0.05 : 0) : 1);
        ring.material.opacity = i === v.me ? 1 : 0.7;
        ring.material.color.set((i === v.me ? RINGS[style.ring] : null) ?? SEAT_COLORS[i % 7]!);
      });

      /* ---- help on the floor for who can see */
      const e = f.at[v.ebe];
      const me = v.me >= 0 ? f.at[v.me] : null;
      const play = v.ph === 'play' && !over;
      const soft = noiseRing.material;
      const loud = play && me && !blind && style.rings && v.own ? noise(v.own) : 0;
      soft.opacity += ((loud > 0 ? 0.5 : 0) - soft.opacity) * Math.min(1, dt * 8);
      noiseRing.visible = soft.opacity > 0.02;
      if (loud > 0 && me) { noiseRing.position.x = me[0]; noiseRing.position.z = me[1]; noiseRing.scale.setScalar(noiseRing.scale.x + (loud - noiseRing.scale.x) * Math.min(1, dt * 9)); const close = e ? Math.hypot(e[0] - me[0], e[1] - me[1]) < loud : false; soft.color.set(close ? '#FF6A4D' : '#FFE3A8'); }
      const far = e && me ? Math.hypot(e[0] - me[0], e[1] - me[1]) : 9;
      danger.visible = cone.visible = play && !!e && !blind;
      if (e && danger.visible) {
        danger.position.x = cone.position.x = e[0]; danger.position.z = cone.position.z = e[1];
        cone.rotation.y = e[2];
        danger.scale.setScalar(REACH.touch + (style.motion ? Math.sin(time * 5) * 0.03 : 0));
        danger.material.opacity = far < REACH.touch && (v.own?.ct ?? 1) === 0 ? 0.95 : 0.4;
        danger.material.color.set(far < REACH.touch && (v.own?.ct ?? 1) === 0 ? '#FFD45A' : '#FF4D4D');
        cone.material.opacity = 0.2;
      }

      /* ---- sounds as the blindfolded hears them */
      for (const w of waves) {
        w.age += dt;
        const k = w.age / w.span;
        const show = k < 1 && blind;
        w.ring.visible = w.dot.visible = show;
        w.mark.visible = show && !!me;
        if (!show) continue;
        const a = (1 - k) * (1 - k);
        w.ring.position.set(w.x, 0.05, w.z); w.ring.scale.setScalar(0.25 + w.err * 0.6 + k * (0.7 + w.err * 0.5) * w.power); w.ring.material.opacity = a * 0.9;
        w.dot.position.set(w.x, 0.05, w.z); w.dot.scale.setScalar((0.9 + w.err * 1.3) * w.power); w.dot.material.opacity = a * 0.85;
        if (me) { w.mark.position.set(me[0], 0.05, me[1]); w.mark.rotation.y = Math.atan2(w.x - me[0], w.z - me[1]); w.mark.scale.setScalar(0.8); w.mark.material.opacity = a; }
      }
      touchDots.forEach((m, i) => { const n = blind ? v.near[i] : undefined; m.visible = !!n; if (n) { m.position.x = n[0]; m.position.z = n[1]; m.quaternion.copy(camera.quaternion).multiply(TILT); m.material.opacity = 0.55 + Math.sin(time * 11) * 0.25; } });

      /* ---- lokum */
      for (let i = 0; i < 3; i += 1) {
        const w = v.sweets[i];
        halo[i]!.visible = !!w;
        if (w) { halo[i]!.position.x = w[0]; halo[i]!.position.z = w[1]; halo[i]!.scale.setScalar(1.05 + Math.sin(time * 3 + i) * 0.1); }
        for (let k = 0; k < 3; k += 1) {
          if (!w) { lokum.setMatrixAt(i * 3 + k, none); continue; }
          const y = 0.12 + (style.motion ? Math.sin(time * 2.4 + i) * 0.03 + 0.03 : 0);
          o.position.set(w[0] + [-0.1, 0.1, 0][k]!, y + (k === 2 ? 0.17 : 0), w[1] + [0.03, -0.03, 0][k]!); o.rotation.set(0, time * 0.8 + k, 0); o.scale.setScalar(1); o.updateMatrix(); lokum.setMatrixAt(i * 3 + k, o.matrix);
        }
      }
      lokum.instanceMatrix.needsUpdate = true;

      /* ---- sparks and paper */
      for (let i = 0; i < MANY; i += 1) {
        const q = spark[i]!;
        if (q.life <= 0) { sparks.setMatrixAt(i, none); continue; }
        q.life -= dt; q.vy -= 5 * dt; q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt;
        const k = Math.max(0, q.life / q.span);
        o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(Math.max(1e-4, q.size * k)); o.updateMatrix(); sparks.setMatrixAt(i, o.matrix); sparks.setColorAt(i, c.set(q.tone).multiplyScalar(k));
      }
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      paper.step(dt, 3.4);

      /* ---- camera: a steady look over the hall from its open side; closer under the blindfold, close when somebody is caught */
      const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.8));
      const who = me ?? (e ? [e[0] * 0.6, e[1] * 0.6, 0] as const : [0, 0, 0] as const);
      let speed = 5;
      if (over) { const a = Math.sin(since * 0.35) * 0.35; const d = 4.6 + tall * 3.2; wantAim.set(0, 0.95, 2.3); wantEye.set(Math.sin(a) * d, 1.7 + tall * 0.5, 2.3 + Math.cos(a) * d); speed = 2.4; }
      else if (held && g) {
        const [x, z] = e ? [(e[0] + g.x) / 2, (e[1] + g.z) / 2] : [g.x, g.z];
        // from the side, so that both faces are seen, and from the open half of the hall
        const [px, pz] = e ? [g.x - e[0], g.z - e[1]] : [1, 0];
        const l = Math.hypot(px, pz) || 1;
        const s = px >= 0 ? 1 : -1;
        const [nx, nz] = [(-pz / l) * s + 0.001, (px / l) * s + 0.35];
        const m = Math.hypot(nx, nz);
        const d = (blind ? 2.7 : 3.1) + tall * 1.3;
        wantAim.set(x, 0.95 - tall * 0.3, z);
        wantEye.set(Math.max(-5.6, Math.min(5.6, x + (nx / m) * d)), 1.75, Math.min(7.6, z + (nz / m) * d)); speed = 4.2;
        // on its side, the card with the names covers the left half: look past them, so that they stand on the right
        if (blind && tall === 0) { const [dx, dz] = [x - wantEye.x, z - wantEye.z]; const f = 1.15 / Math.max(0.5, Math.hypot(dx, dz)); wantAim.x += dz * f; wantAim.z -= dx * f; }
      } else if (v.ph === 'intro' && e && v.t > TIME.turn * 0.45) { const d = 3.6 + tall * 2; wantAim.set(e[0], 0.95 - tall * 0.25, e[1]); wantEye.set(e[0] + Math.sin(time * 0.5) * 1.2, 2.1, e[1] + d); speed = 3.4; }
      else {
        const near = (blind ? 0.8 : 0.93) * zoom();
        const lead = blind || !e || !me ? 0 : Math.min(0.3, 1.4 / Math.max(1, far));
        const x = who[0] + (e && lead ? (e[0] - who[0]) * lead : 0);
        const z = who[1] + (e && lead ? (e[1] - who[1]) * lead : 0);
        const cx = Math.max(-4.6 - tall * 1.7, Math.min(4.6 + tall * 1.7, x));
        const cz = Math.max(-3.2, Math.min(2.6 + tall * 0.9, z));
        // upright, the thumbs lie on the lower third: the player stands a little higher in the picture
        wantAim.set(cx, 0.5, cz - 0.35 + tall * 0.95); wantEye.set(cx, (5.3 + tall * 1.4) * near, cz + (5.9 + tall * 2.5) * near);
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.6);
      const j = jolt * jolt * 0.14;
      camera.position.copy(eye).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      hall.update(dt, time, camera.position, { x: who[0], z: who[1] }, style.motion);

      /* ---- the cloth */
      const closed = blind && v.ph !== 'intro' ? 1 : blind ? Math.max(0, 1 - v.t / 40) : 0;
      blindOn += (closed - blindOn) * Math.min(1, dt * 6);
      veil.visible = blindOn > 0.01;
      if (veil.visible) {
        const u = veil.material.uniforms;
        shot.set(who[0], 0.7, who[1]).project(camera);
        heart = Math.max(0, heart - dt * 2.2);
        if (v.near.length > 0 && heart === 0) heart = 1;
        u.on!.value = blindOn; (u.at!.value as THREE.Vector2).set(shot.x, shot.y); u.aspect!.value = aspect; u.t!.value = time; u.near!.value = heart * heart;
        const wide = held ? 0.95 : (v.own?.lis ?? 0) > 0 ? 0.62 : 0.4;
        u.size!.value += (wide * (aspect < 1 ? 0.92 : 1.15) - u.size!.value) * Math.min(1, dt * 4);
      }
      return true;
    },
    lighten() { weak = true; hall.lighten(); },
    dispose() { people.dispose(); hall.dispose(); shadows.dispose(); spot.dispose(); disposeScene(scene); },
  };
}
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
