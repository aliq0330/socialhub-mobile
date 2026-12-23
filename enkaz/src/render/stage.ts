/** Puts the picture together: renderer, the mirrored street, glow, the bent air of a blow, colour. */
import { bloom as rawBloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import type { World } from '../sim/world.ts';
import { type CityLook, CityView, type Models, loadCity } from './city.ts';
import { Choppers } from './choppers.ts';
import { Landmarks } from './landmarks.ts';
import { type MonsterFile, type PeopleFile, loadMonster, loadPeople } from './models.ts';
import { MonsterView, halo } from './monster.ts';
import { Particles } from './particles.ts';
import { PeopleView } from './people.ts';
import { RubbleView, bones } from './rubble.ts';
import { type Quality, Sight, THREE, TIERS, type Tier, U, nz, picture, ofMatch, giveBack } from './shared.ts';
import { Sky } from './sky.ts';
import { type Arg, type Sh, abs, atan, clamp, dot, float, fract, length, max, mix, pass, reflector, screenUV, sin, smoothstep, uniform, uniformArray, vec2, vec3, vec4 } from './tsl.ts';

const bloom = rawBloom as unknown as (n: Sh, strength: number, radius: number, threshold: number) => Sh & { strength: { value: number } };
export type Files = { monster: MonsterFile; people: PeopleFile[]; maps: THREE.Texture[]; rock: THREE.Texture; look: CityLook; models: Models };
export async function loadFiles(base: string, step: (done: number, all: number) => void): Promise<Files> {
  let done = 0; const all = 7; const t = <T>(p: Promise<T>): Promise<T> => p.then((x) => { step(++done, all); return x; });
  const [monster, male, female, m1, m2, rock, city] = await Promise.all([t(loadMonster(`${base}monster.bin`)), t(loadPeople(`${base}people_male.bin`)), t(loadPeople(`${base}people_female.bin`)), t(picture(`${base}tex/ninja_male.jpg`)), t(picture(`${base}tex/ninja_female.jpg`)), t(picture(`${base}tex/rock.jpg`)), t(loadCity(base))]); m1.flipY = m2.flipY = false; return { monster, people: [male, female], maps: [m1, m2], rock, look: city.look, models: city.models };
}

export class Stage {
  readonly renderer: THREE.WebGPURenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(66, 1, 0.12, 1500); readonly tier: Tier; readonly quality: Quality; private pipeline: THREE.RenderPipeline | null = null;
  city!: CityView; sky!: Sky; monster!: MonsterView; rubble!: RubbleView; dust!: Particles; people!: PeopleView; marks!: Landmarks; choppers!: Choppers; meteor: { x: number; y: number; z: number } | null = null; private star!: THREE.Sprite; private readonly uStar = uniform(0); private scale = 1; private readonly waves = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0)); private readonly waveAt: { p: THREE.Vector3; t: number; k: number }[] = []; readonly sight = new Sight(); private readonly uAspect = uniform(1); readonly uSpeed = uniform(0); readonly uHurt = uniform(0); readonly uFade = uniform(1); readonly uCold = uniform(0); readonly uShake = uniform(0); private readonly mirrors: { reflector: { getVirtualCamera(c: THREE.Camera): THREE.Camera } }[] = [];
  constructor(canvas: HTMLCanvasElement, quality: Quality, forceWebGL: boolean) { this.quality = quality; this.tier = TIERS[quality]; this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, powerPreference: 'high-performance' }); this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12; this.scene.background = null; this.camera.layers.enable(1); }
  /** Without the coloured edges and the blur of speed: they look at the picture many times. */
  private get plain(): boolean { return this.quality === 'low' || this.quality === 'verylow'; }
  get gpu(): boolean { return (this.renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend === true; }

  /** Asks for the graphics chip; `lost` is called if it is taken away later. */
  async start(lost: () => void): Promise<void> { await this.renderer.init(); this.renderer.onDeviceLost = (i: { reason?: string | null }) => { if (i.reason !== 'destroyed') lost(); }; }

  async build(w: World, f: Files): Promise<void> {
    const t = this.tier, b = bones(24); this.city = new CityView(w, f.look, f.models); this.sky = new Sky(t.rain); this.rubble = new RubbleView(w.rubble, b, f.look, f.models); this.monster = new MonsterView(f.monster, b, f.rock); this.dust = new Particles(t); this.people = new PeopleView(f.people, f.maps, w.people.length, t.people); this.marks = new Landmarks(w, f.look); this.choppers = new Choppers(); this.star = halo(new THREE.Color(1, 0.5, 0.2), this.uStar, 6);
    this.scene.add(this.sky.root, this.city.root, this.marks.root, this.rubble.root, this.monster.root, this.people.root, this.dust.root, this.choppers.root, this.star);
    if (t.mirror) { const r = reflector({ resolutionScale: t.mirror, generateMipmaps: true, bounces: false }) as unknown as Sh & { target: THREE.Object3D; uvNode: Sh; reflector: { getVirtualCamera(c: THREE.Camera): THREE.Camera } }; r.target.rotateX(-Math.PI / 2); this.scene.add(r.target); this.mirrors.push(r); ofMatch(r as unknown as { dispose(): void }); r.reflector.getVirtualCamera(this.camera).layers.set(0);
      this.city.paintGround((o: Sh, blur: Sh) => { r.uvNode = r.uvNode.add(vec2(o.x.mul(0.42), o.y.mul(0.9))); return r.level(blur).rgb; }); }
    // what is too small or too soft to be seen in a puddle is left out of the mirror
    for (const g of [this.city.small, this.dust.root, this.sky.rain, this.sky.splash]) g.traverse((x) => x.layers.set(1));
    if (!this.pipeline) this.compose(); this.resize();
  }

  /** Takes the old city away before a new match is built. */
  clear(): void { this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); if (m.material) (m.material as THREE.Material).dispose(); }); giveBack(); this.scene.clear(); this.mirrors.length = 0; this.waveAt.length = 0; }

  private compose(): void {
    const p = pass(this.scene, this.camera, { samples: this.tier.msaa }) as unknown as { getTextureNode(): Sh }; const tex = p.getTextureNode(); const W = uniformArray(this.waves, 'vec4'); let at: Sh = screenUV; const asp = vec2(this.uAspect, 1);
    for (let i = 0; i < 3; i++) { const w = W.element(i), d = screenUV.sub(w.xy).mul(asp), l = max(length(d), 1e-4), k = smoothstep(0.16, 0, abs(l.sub(w.z))).mul(w.w); at = at.sub(d.div(l).div(asp).mul(k).mul(0.055)); }
    const c = at.sub(0.5), r2 = dot(c, c); const ca = r2.mul(this.uShake.mul(0.007).add(0.004)).add(this.uSpeed.mul(r2).mul(0.012)); const S = (u: Arg): Sh => tex.sample(u); let col: Sh; if (this.plain) col = S(at).rgb; else { const a = S(at.add(c.mul(ca))), m = S(at), z = S(at.sub(c.mul(ca))); col = vec3(a.r, m.g, z.b); }
    if (!this.plain) { const jit = fract(sin(dot(screenUV, vec2(12.9898, 78.233))).mul(43758.5)); let sum: Sh = col; for (let i = 0; i < 5; i++) sum = sum.add(S(at.sub(c.mul(this.uSpeed.mul(r2).mul(0.032).mul(jit.add(i))))).rgb); col = mix(col, sum.div(6), clamp(this.uSpeed.mul(3), 0, 1)); }
    if (this.tier.bloom) { const bl = bloom(tex, 0.62, 0.62, 0.92); col = col.add((bl as unknown as { getTextureNode(): Sh }).getTextureNode().sample(at).rgb); }
    // streaks at speed, red at the edge when hit, cold shadows and warm lights, grain
    const ang = atan(c.y, c.x), streak = smoothstep(0.62, 0.9, nz(vec2(ang.mul(2.4), U.time.mul(1.7))).x).mul(smoothstep(0.12, 0.42, r2)).mul(this.uSpeed); col = col.add(vec3(0.5, 0.62, 0.8).mul(streak).mul(0.4)); const edge = smoothstep(0.1, 0.62, r2.mul(1.5)); col = col.mul(float(1).sub(edge.mul(0.6))); col = mix(col, vec3(0.9, 0.05, 0.02).mul(0.55), edge.mul(this.uHurt)); const lum = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(col.mul(mix(vec3(0.86, 1.0, 1.16), vec3(1.07, 1.0, 0.93), smoothstep(0, 0.6, lum))), vec3(lum).mul(vec3(0.7, 0.85, 1.1)), this.uCold); col = col.mul(float(1).add(fract(sin(dot(screenUV.add(fract(U.time)), vec2(12.9898, 78.233))).mul(43758.5)).sub(0.5).mul(0.05))).mul(this.uFade);
    this.pipeline = new THREE.RenderPipeline(this.renderer, vec4(max(col, 0), 1) as unknown as THREE.Node);
  }
  /** Bends the air around a place in the city. */
  shock(p: { x: number; y: number; z: number }, k: number): void { this.waveAt.push({ p: new THREE.Vector3(p.x, p.y, p.z), t: 0, k }); if (this.waveAt.length > 3) this.waveAt.shift(); }
  /** The player's own sharpness, a share of the screen's; 0: what the quality allows. */
  sharp = 0;
  resize(): void { const w = window.innerWidth, h = window.innerHeight, own = window.devicePixelRatio || 1; this.renderer.setPixelRatio(this.sharp ? own * this.sharp : Math.min(own, this.tier.dpr) * this.scale); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.uAspect.value = w / h; }
  /** Fewer pixels before fewer pictures. */
  relief(k: number): void { const s = Math.min(1, Math.max(0.5, k)); if (Math.abs(s - this.scale) < 0.04) return; this.scale = s; this.resize(); }
  get detail(): number { return this.scale; }

  /** What moves by itself, apart from drawing. */
  tick(dt: number): void { this.sky.update(dt); for (const a of this.waveAt) a.t += dt; }

  draw(w: World, dt: number): void {
    const now = w.now; U.time.value = now; const m = w.monster, c = m.pose.s ? m.heartAt() : m.p, mo = m.mouth(), k = Math.min(1, m.jaw); U.glowAt.value.set(c.x + (mo.x - c.x) * k * 0.3, c.y + (mo.y - c.y) * k * 0.3, c.z + (mo.z - c.z) * k * 0.3); const here = w.phase !== 'title' && !(w.phase === 'intro' && w.clock < 2) ? 1 : 0, g = (3.6 + m.h * 0.045) * m.glow * here; U.glow.value.set(g, g * 0.33, g * 0.075); U.glowR.value = 9 + m.h * 0.3; if (this.dust.ash) this.dust.ash.visible = here === 1; this.star.visible = this.meteor !== null; if (this.meteor) { const p = this.meteor; U.glowAt.value.set(p.x, p.y, p.z); U.glow.value.set(9, 3.6, 1.1); U.glowR.value = 34; this.star.position.set(p.x, p.y, p.z); this.star.scale.setScalar(120); this.uStar.value = 7; } U.monster.value.set(m.p.x, here ? m.h * 0.5 : 0, m.p.z, here ? m.h : 1); U.storm.value += ((here ? 1 : 0.15) - U.storm.value) * Math.min(1, dt * 0.6); U.beamA.value.set(w.beam.a.x, w.beam.a.y, w.beam.a.z); U.beamB.value.set(w.beam.b.x, w.beam.b.y, w.beam.b.z); U.beam.value += ((w.beam.on ? 1 : 0) - U.beam.value) * Math.min(1, dt * 14); const fl = m.pose.headOf(11), fr = m.pose.headOf(18); if (here) U.feet.value.set(fl.x, fl.z, fr.x, fr.z); else U.feet.value.set(9999, 0, 9999, 0);
    for (let i = 0; i < 3; i++) { const a = this.waveAt[i], v = this.waves[i] as THREE.Vector4; if (!a || a.t > 1.1) { v.w = 0; continue; } const q = a.p.clone().project(this.camera), d = a.p.distanceTo(this.camera.position); v.set(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5, (a.t * 95) / Math.max(12, d), q.z < 1 ? a.k * Math.pow(1 - a.t / 1.1, 1.5) : 0); }
    this.camera.updateMatrixWorld(); const v = this.sight; v.set(this.camera); this.city.update(dt); this.city.pick(v); this.monster.update(w, this.camera, now); this.rubble.update(now, v, v.both(m.p.x, m.h * 0.5, m.p.z, m.h * 0.95), m.pose); this.marks.update(w, dt, now); this.choppers.update(w, dt, now); this.people.update(w, Math.min(dt, 0.05), now, v); this.pipeline?.render(); this.city.sent(); this.rubble.sent(); this.dust.sent(); this.people.sent();
  }
}
