import * as THREE from 'three';

import { FOV, type MapCamera } from '../engine/camera.ts';
import { goldAt, nightAt, skyOver, type Sky } from '../engine/daylight.ts';
import { groundOf, heightAt, makeGround, type Ground } from '../engine/ground.ts';
import { islandSpot, sizeOf, type Area } from '../engine/layout.ts';
import { clamp, dice, lerp, SEA, smooth, themeOf } from '../engine/terrain.ts';
import { applyEye } from './eye.ts';
import { Fall } from './fall.ts';
import { FLORA, plantShape, plantsOf, type Flora } from './flora.ts';
import type { PlotState } from './homeModels.ts';
import { balloonSolid, birdSolid, carSolid, cloudSolid, decorSolid, islandSolid, lampsOf, LIGHTHOUSE, MILLS, peopleSolid, personSolid, rotorSolid, sailSolid } from './islandModel.ts';
import type { Solid } from './kit.ts';
import { landMesh } from './landMesh.ts';
import { cloudMaterial, haloMaterial, paint, weather } from './paint.ts';
import { createPost, type Post } from './post.ts';
import { Quarters } from './quarters.ts';
import { along, roadsOf, type Road } from './roads.ts';
import { shoreWater, waterMaterial } from './water.ts';

export type MapQuality = 'low' | 'medium' | 'high';
export interface Ring {
  x: number;
  y?: number;
  z: number;
  size: number;
}
/** What each quality can afford: trees, how far fine things are seen, pixels of the shadow. */
const PLENTY: Readonly<Record<MapQuality, { trees: number; near: number; shadow: number; post: boolean; detail: number }>> = {
  low: { trees: 0.4, near: 0.6, shadow: 0, post: false, detail: 0 },
  medium: { trees: 0.75, near: 0.85, shadow: 2048, post: true, detail: 1 },
  high: { trees: 1, near: 1.15, shadow: 2048, post: true, detail: 1 },
};
const DAY = { deep: '#127CB4', shallow: '#4ED6D6', haze: '#9CCBE6', sky: '#CFE6FF', ground: '#9C8B6A', sun: '#FFE9CB' };
const NIGHT = { deep: '#0A2A60', shallow: '#1F6A94', haze: '#1D3468', sky: '#8AA6F0', ground: '#2E3A66', sun: '#BFD0FF' };
const GOLD = new THREE.Color('#FFA45C');

export function meshGeometry(s: Solid): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  look(g, s.normal);
  g.setAttribute('color', new THREE.BufferAttribute(s.color, 4, true));
  g.computeBoundingSphere();
  return g;
}
/** Direction and stuff share four bytes. */
function look(g: THREE.BufferGeometry, normal: Int8Array): void {
  const four = new THREE.InterleavedBuffer(normal, 4);
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(four, 3, 0, true));
  g.setAttribute('stuff', new THREE.InterleavedBufferAttribute(four, 1, 3, true));
}

interface IslandPart {
  n: number;
  x: number;
  z: number;
  r: number;
  root: THREE.Group;
  ground: Ground;
  land: THREE.Mesh;
  fine: THREE.BufferGeometry;
  coarse: THREE.BufferGeometry;
  decor: THREE.Mesh | null;
  woods: { mesh: THREE.InstancedMesh; kind: Flora; x: number; y: number; z: number; r: number; level: number }[];
  lights: THREE.Object3D[];
}
/** Something that moves along a street. */
interface Walker {
  m: THREE.Mesh;
  road: Road;
  /** The island's own place. */
  x: number;
  z: number;
  o: number;
  speed: number;
  side: number;
  far: number;
}

/** Draws the world map. Knows nothing of React or of the server: it is told what stands where. */
export class MapRenderer {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(FOV, 1, 7, 3000);
  private readonly w = weather();
  private readonly solid = paint(this.w);
  private readonly solidSnow = paint(this.w, 'solid', true);
  private readonly leavesSnow = paint(this.w, 'leaves', true);
  private readonly groundMat = paint(this.w, 'ground');
  private readonly leaves = paint(this.w, 'leaves');
  private readonly openSea = waterMaterial(this.w, true);
  private readonly shoreSea = waterMaterial(this.w, false);
  private readonly cloudMat = cloudMaterial();
  private readonly halo = haloMaterial(this.w, false);
  private readonly pool = haloMaterial(this.w, true);
  private readonly hemi = new THREE.HemisphereLight('#FFFFFF', '#8C78E0', 1.6);
  private readonly sun = new THREE.DirectionalLight('#FFF1D6', 3);
  private readonly sea: THREE.Mesh;
  private readonly clouds: { m: THREE.Mesh; x: number; y: number; z: number; s: number; v: number }[] = [];
  private readonly veil: { m: THREE.Mesh; x: number; z: number; s: number }[] = [];
  private readonly sails: { m: THREE.Mesh; r: number; q: number; o: number; v: number }[] = [];
  private readonly balloons: { m: THREE.Mesh; x: number; z: number; o: number }[] = [];
  private readonly rotors: THREE.Mesh[] = [];
  private readonly birds: THREE.InstancedMesh;
  private readonly beam: THREE.Mesh;
  private readonly walkers: Walker[] = [];
  private readonly ring: THREE.Mesh;
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private readonly islands = new Map<number, IslandPart>();
  private people: THREE.Mesh | null = null;
  private peopleKey = '';
  /** Houses: after the ground of the main island, before everything else. */
  private readonly housing: Generator<void>[] = [];
  private readonly quarters = new Quarters(
    (q, n) => this.mesh(q, true, this.scene, n),
    (m) => {
      this.scene.remove(m);
      m.geometry.dispose();
    },
    (job, soon) => void (soon ? this.housing.unshift(job) : this.housing.push(job)),
    () => void (this.shadow.dirty = true),
  );
  private readonly jobs: Generator<void>[] = [];
  private wantedJobs = 0;
  private doneJobs = 0;
  /** Island -> only seen in the distance (true) or open (false). */
  private readonly raised = new Map<number, boolean>();
  private shadow = { x: 1e9, z: 0, half: 0, dirty: true };
  private readonly can: (typeof PLENTY)[MapQuality];
  private post: Post | null = null;
  private pictures = 0;
  private t = 0;
  private opened = 0;
  private hour = -1;
  private night = 0;
  private gold = 0;
  /** 0..1 how lively the ambience runs; it falls asleep when nobody touches the map. */
  private alive = 1;
  private readonly fall: Fall;
  private dulled = -1;
  /** For pictures and tests: this weather, whatever the clock says. */
  sky: Sky | null = null;
  /** The island that is looked at. */
  private over = 1;
  still = false;
  mark: Ring | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    quality: MapQuality,
  ) {
    this.can = PLENTY[quality];
    this.w.uDetail.value = this.can.detail;
    renderer.shadowMap.enabled = this.can.shadow > 0;
    renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    if (!this.can.post) this.plain();
    this.scene.background = new THREE.Color(DAY.haze);
    this.scene.fog = new THREE.Fog(DAY.haze, 900, 1450);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    if (this.can.shadow) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(this.can.shadow, this.can.shadow);
      this.sun.shadow.bias = -0.0006;
    }
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.openSea);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = SEA;
    this.sea.renderOrder = -10;
    this.sea.frustumCulled = false;
    this.scene.add(this.sea);

    const r = dice(77);
    const wool = [0, 1, 2].map((i) => meshGeometry(cloudSolid(i)));
    const hang = (i: number) => {
      const m = new THREE.Mesh(wool[i % 3], this.cloudMat);
      m.visible = false;
      m.renderOrder = 5;
      m.rotation.y = r() * 6;
      this.scene.add(m);
      return m;
    };
    for (let i = 0; i < 15; i++) this.clouds.push({ m: hang(i), x: (r() - 0.5) * 760, y: 62 + r() * 26, z: (r() - 0.5) * 700, s: 1.1 + r() * 1.3, v: 1.6 + r() });
    for (let i = 0; i < 26; i++) this.veil.push({ m: hang(i), x: -20 + ((i % 5) - 2) * 74 + r() * 20, z: (Math.floor(i / 5) - 2.5) * 84 + 30, s: 4.2 + r() * 1.6 });
    for (const [i, q] of [[0, 214], [1, 236], [2, 262], [3, 225]] as const) this.sails.push({ m: this.mesh(sailSolid(), false), r: q, q: q * 1.12, o: i * 1.7, v: 0.012 + i * 0.002 });
    for (const [i, x, z] of [[0, 92, -92], [1, -92, 92], [2, -10, -146]] as const) this.balloons.push({ m: this.mesh(balloonSolid(i)), x, z, o: i * 2 });
    for (let i = 0; i < MILLS.length; i++) this.rotors.push(this.mesh(rotorSolid()));
    this.birds = new THREE.InstancedMesh(meshGeometry(birdSolid()), this.solid, 22);
    this.birds.frustumCulled = false;
    this.scene.add(this.birds);
    const cone = new THREE.ConeGeometry(7, 70, 20, 1, true);
    cone.translate(0, -35, 0);
    cone.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: '#FFE9B0', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    this.scene.add(this.beam);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 6, 64), new THREE.MeshBasicMaterial({ color: '#D7FF3E' }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.fall = new Fall(this.w.uTime, this.can.detail ? 1500 : 600);
    this.scene.add(this.fall.rain, this.fall.snow);
    this.setIslands(1);
    this.setHour(12);
  }
  /** Straight to the screen: the film curve comes from three.js. */
  private plain(): void {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
  }

  private mesh(s: Solid, cast = true, to: THREE.Object3D = this.scene, island = 1): THREE.Mesh {
    const m = new THREE.Mesh(meshGeometry(s), themeOf(island) === 'snow' ? this.solidSnow : this.solid);
    m.castShadow = cast;
    m.receiveShadow = true;
    to.add(m);
    return m;
  }
  /** What stands on the plots of a neighbourhood now. */
  setArea(area: Area, looks: ReadonlyMap<number, PlotState>): void {
    this.quarters.set(area, looks);
  }
  /** Height of the ground anywhere, as far as it has been worked out. */
  readonly floor = (x: number, z: number): number => {
    for (const p of this.islands.values()) {
      const s = sizeOf(p.n);
      if (Math.abs(x - p.x - s.x) < s.w / 2 && Math.abs(z - p.z - s.z) < s.d / 2) return Math.max(0, heightAt(p.ground, x - p.x, z - p.z));
    }
    return 0;
  };

  /** How many islands are open; the next one is already seen in the distance. */
  setIslands(open: number): void {
    for (let n = 1; n <= open + 1; n++) {
      const soon = n > open;
      if (this.raised.get(n) === soon) continue;
      this.raised.set(n, soon);
      this.wantedJobs++;
      this.jobs.push(this.raiseIsland(n, soon));
    }
  }
  private *raiseIsland(n: number, soon: boolean): Generator<void> {
    if (this.raised.get(n) !== soon) return;
    const had = this.islands.get(n);
    let part = had;
    const { x, z } = islandSpot(n);
    if (!part) {
      const g = yield* makeGround(n);
      const m = yield* landMesh(g);
      const fine = new THREE.BufferGeometry();
      fine.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
      look(fine, m.normal);
      fine.setAttribute('color', new THREE.BufferAttribute(m.color, 4, true));
      fine.setAttribute('mix4', new THREE.BufferAttribute(m.mix, 4, true));
      fine.setIndex(new THREE.BufferAttribute(m.index, 1));
      fine.computeBoundingSphere();
      const coarse = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(fine.attributes)) coarse.setAttribute(k, a);
      coarse.setIndex(new THREE.BufferAttribute(m.coarse, 1));
      coarse.boundingSphere = fine.boundingSphere;
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      const land = new THREE.Mesh(fine, this.groundMat);
      land.receiveShadow = true;
      land.castShadow = n <= 1;
      const water = new THREE.Mesh(shoreWater(g), this.shoreSea);
      water.renderOrder = 2;
      root.add(land, water);
      part = { n, x, z, r: Math.hypot(sizeOf(n).w, sizeOf(n).d) / 2 - 60, root, ground: g, land, fine, coarse, decor: null, woods: [], lights: [] };
      yield;
    }
    if (!soon) {
      // streets and houses come with the opening of the island
      const s = yield* islandSolid(part.ground);
      this.mesh(s, true, part.root, n);
      this.light(part);
      yield;
    }
    if (!had) yield* this.plant(part);
    if (!had) {
      this.islands.set(n, part);
      this.scene.add(part.root);
      this.shadow.dirty = true;
    }
    if (!soon) this.jobs.push(this.adorn(part));
  }
  private *plant(part: IslandPart): Generator<void> {
    const all = yield* plantsOf(part.ground);
    const cell = 78;
    const cells = new Map<string, typeof all>();
    for (const p of all.slice(0, Math.round(all.length * this.can.trees))) {
      const key = `${p.kind}:${Math.floor(p.x / cell)}:${Math.floor(p.z / cell)}`;
      const l = cells.get(key);
      if (l) l.push(p);
      else cells.set(key, [p]);
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    const r = dice(9);
    for (const l of cells.values()) {
      const kind = l[0]!.kind;
      const mesh = new THREE.InstancedMesh(this.shape(kind, 2), themeOf(part.n) === 'snow' ? this.leavesSnow : this.leaves, l.length);
      l.forEach((p, i) => {
        mesh.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.turn), S.set(p.s, p.s * (0.88 + r() * 0.3), p.s)));
        mesh.setColorAt(i, C.set(p.tint).multiplyScalar(0.86 + r() * 0.3));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      const b = mesh.boundingSphere!;
      part.root.add(mesh);
      part.woods.push({ mesh, kind, x: part.x + b.center.x, y: b.center.y, z: part.z + b.center.z, r: b.radius, level: 2 });
      yield;
    }
  }
  private shape(kind: Flora, level: 0 | 1 | 2): THREE.BufferGeometry {
    const key = kind + level;
    let g = this.shapes.get(key);
    if (!g) this.shapes.set(key, (g = meshGeometry(plantShape(kind, level))));
    return g;
  }
  private light(part: IslandPart): void {
    const at = lampsOf(part.ground);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(at), 3));
    const pos: number[] = [], corner: number[] = [];
    for (let i = 0; i < at.length; i += 3) for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      const [x, z] = [at[i]! + a * 3.4, at[i + 2]! + b * 3.4];
      pos.push(x, Math.max(at[i + 1]! - 2.1, heightAt(part.ground, x, z)) + 0.24, z);
      corner.push(a, b);
    }
    const f = new THREE.BufferGeometry();
    f.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3));
    f.setAttribute('corner', new THREE.BufferAttribute(Float32Array.from(corner), 2));
    const [balls, pools] = [new THREE.Points(g, this.halo), new THREE.Mesh(f, this.pool)];
    balls.renderOrder = pools.renderOrder = 4;
    part.root.add(balls, pools);
    part.lights = [balls, pools];
  }
  /** What is only seen from near comes last: lamps and parked cars, traffic and people. */
  private *adorn(part: IslandPart): Generator<void> {
    this.wantedJobs++;
    const s = yield* decorSolid(part.ground);
    part.decor = this.mesh(s, true, part.root, part.n);
    part.decor.visible = false;
    yield;
    const r = dice(part.n * 5 + 3);
    let i = 0;
    for (const road of roadsOf(part.ground)) {
      const { long, street: s } = road;
      const at = { road, x: part.x, z: part.z };
      if (long > 40) for (let q = 0; q < (s.busy ? 3 : 1); q++) this.walkers.push({ m: this.mesh(carSolid(i++)), ...at, o: r() * long, speed: (q % 2 ? -1 : 1) * (4.2 + r() * 1.6), side: s.wide * 0.22, far: 330 });
      if (long > 30) for (let q = 0; q < (part.n <= 1 ? 2 : 3); q++) this.walkers.push({ m: this.mesh(personSolid(i++), false), ...at, o: r() * long, speed: (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.25), side: s.wide / 2 + 0.5, far: 105 });
      yield;
    }
    this.shadow.dirty = true;
  }
  setPeople(people: Readonly<Record<string, number>>): void {
    const key = JSON.stringify(people);
    if (key === this.peopleKey) return;
    this.peopleKey = key;
    this.people?.geometry.dispose();
    if (this.people) this.scene.remove(this.people);
    const s = peopleSolid(people);
    this.people = s.count ? this.mesh(s) : null;
    this.shadow.dirty = true;
  }

  /** Builds what is still missing, for at most `ms`; true while something is left. */
  work(ms: number): boolean {
    const until = performance.now() + ms;
    while (this.jobs.length + this.housing.length && performance.now() < until) {
      if (this.housing.length && this.ready) {
        const job = this.housing[0]!;
        // a job may put another one before itself
        if (job.next().done) this.housing.splice(this.housing.indexOf(job), 1);
      } else if (this.jobs[0]!.next().done) {
        this.jobs.shift();
        this.doneJobs++;
      }
    }
    return this.jobs.length + (this.ready ? this.housing.length : 0) > 0;
  }
  /** The main island is there: the map can be shown. */
  get ready(): boolean {
    return this.islands.has(1);
  }
  progress(): number {
    return this.wantedJobs ? this.doneJobs / this.wantedJobs : 1;
  }

  setHour(hour: number): void {
    // clouds take the warmth and some of the light
    const dull = Math.round(this.fall.dull * 12) / 12;
    if (Math.abs(hour - this.hour) < 0.05 && dull === this.dulled) return;
    const cast = Math.abs(hour - this.hour) >= 0.05;
    this.hour = hour;
    this.dulled = dull;
    const n = (this.night = nightAt(hour));
    const gold = (this.gold = goldAt(hour) * (1 - n) * (1 - dull * 0.8));
    const mix = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), n);
    const haze = mix(DAY.haze, NIGHT.haze).lerp(new THREE.Color('#E8B48C'), gold * 0.4);
    const grey = mix('#93A4B4', '#1A2742');
    haze.lerp(grey, dull * 0.6);
    (this.scene.background as THREE.Color).copy(haze);
    (this.scene.fog as THREE.Fog).color.copy(haze);
    this.w.uDeep.value.copy(mix(DAY.deep, NIGHT.deep));
    this.w.uShallow.value.copy(mix(DAY.shallow, NIGHT.shallow));
    this.w.uSky.value.copy(mix('#BFE3FF', '#22356E')).lerp(new THREE.Color('#FFC79A'), gold * 0.45).lerp(grey, dull * 0.7);
    this.hemi.color.copy(mix(DAY.sky, NIGHT.sky));
    this.hemi.groundColor.copy(mix(DAY.ground, NIGHT.ground));
    this.hemi.intensity = lerp(1.35, 1.15, n);
    this.sun.color.copy(mix(DAY.sun, NIGHT.sun)).lerp(GOLD, gold * 0.6);
    this.sun.intensity = lerp(3.6, 1.5, n) * (1 - dull * 0.5);
    this.w.uSunColor.value.copy(this.sun.color);
    // low and long in the morning and in the evening
    this.w.uSun.value.set(-0.62, lerp(0.95, 0.42, gold), 0.42).normalize();
    this.w.uGlow.value = Math.max(lerp(0.06, 3.2, n), dull * 0.9);
    this.w.uDay.value = 1 - n;
    this.cloudMat.color.copy(mix('#FFFFFF', '#8C97B8')).lerp(new THREE.Color('#FFD2B0'), gold * 0.5).lerp(grey, dull * 0.55);
    this.cloudMat.emissive.copy(mix('#8FA6C8', '#262D44'));
    if (cast) this.shadow.dirty = true;
  }
  wake(): void {
    this.alive = 1;
    this.awake = 0;
  }
  private awake = 0;

  /** The sun's shadow follows what is looked at, so it is fine from near and whole from far. Drawn anew only when the view has moved on. */
  private castShadow(cam: MapCamera): void {
    const half = clamp(cam.d * 0.8, 40, 260);
    const s = this.shadow;
    const moved = Math.max(Math.abs(cam.x - s.x), Math.abs(cam.z - s.z));
    if (!s.dirty && moved < s.half * 0.2 && half < s.half * 1.02 && half > s.half * 0.55) return;
    const wide = half * 1.25;
    this.shadow = { x: cam.x, z: cam.z, half: wide, dirty: false };
    const d = this.w.uSun.value;
    this.sun.target.position.set(cam.x, cam.y, cam.z);
    this.sun.position.set(cam.x + d.x * 320, cam.y + d.y * 320, cam.z + d.z * 320);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -wide;
    c.right = c.top = wide;
    c.near = 1;
    c.far = 760;
    c.updateProjectionMatrix();
    this.sun.shadow.normalBias = (wide * 2 * 1.1) / this.can.shadow;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Moves the sea, the clouds and the cars. True = there is a new picture to draw even when the camera stands still. */
  animate(dt: number): boolean {
    if (this.still) {
      this.opened = 1;
      this.alive = 0;
    }
    this.awake += dt;
    if (this.awake > 24) this.alive = Math.max(0, this.alive - dt / 3);
    this.t += dt * this.alive;
    this.fall.step(this.sky ?? skyOver(this.over, Date.now()), dt, this.still || this.pictures < 2);
    const opening = this.opened < 1;
    if (opening && this.ready) this.opened = Math.min(1, this.opened + dt / 2.1);
    return opening || this.alive > 0;
  }

  /** Picks for every part how finely it is drawn from here. */
  private choose(cam: MapCamera): void {
    const [ex, ey, ez] = cam.eye;
    const k = this.can.near;
    this.quarters.choose(cam.eye, k);
    for (const p of this.islands.values()) {
      const far = Math.hypot(ex - p.x, ey, ez - p.z) - p.r;
      const geo = far > 420 * k ? p.coarse : p.fine;
      if (p.land.geometry !== geo) p.land.geometry = geo;
      if (p.decor) p.decor.visible = cam.d < 170 * k && far < 200;
      for (const l of p.lights) l.visible = this.w.uGlow.value > 0.3 && far < 700;
      for (const c of p.woods) {
        const d = Math.hypot(ex - c.x, ey - c.y, ez - c.z) - c.r * 0.6;
        const level = d < 62 * k ? 0 : d < 250 * k ? 1 : 2;
        if (level !== c.level) {
          c.level = level;
          c.mesh.geometry = this.shape(c.kind, level);
        }
      }
    }
  }
  private move(cam: MapCamera, t: number): void {
    for (const w of this.walkers) {
      let way = (w.o + t * w.speed) % w.road.long;
      if (way < 0) way += w.road.long;
      const s = Math.sign(w.speed);
      // everybody keeps to the right
      const q = along(w.road, way, w.side * s);
      const x = q.x + w.x, z = q.z + w.z;
      w.m.visible = cam.d < w.far * this.can.near && Math.hypot(x - cam.x, z - cam.z) < cam.d * 1.6 + 30;
      if (!w.m.visible) continue;
      w.m.position.set(x, q.y + (w.far < 200 ? 0.03 + Math.abs(Math.sin(t * 7 + w.o)) * 0.05 : 0.06), z);
      w.m.rotation.y = Math.atan2(-q.dz * s, q.dx * s);
    }
  }

  render(cam: MapCamera, w: number, h: number): void {
    const t = this.t;
    this.w.uTime.value = t;
    cam.floor = this.floor;
    this.choose(cam);
    this.move(cam, t);
    // clouds are for the far view; whoever comes near flies through them
    const show = smooth(210, 460, cam.d);
    this.cloudMat.opacity = this.opened < 1 ? 1 : 0.92 * show;
    for (const c of this.clouds) {
      c.m.visible = this.opened >= 1 && show > 0.02;
      const x = ((((c.x + t * c.v + 420) % 840) + 840) % 840) - 420;
      c.m.position.set(x - 20, c.y, c.z);
      c.m.scale.set(c.s, c.s * 0.62, c.s);
    }
    const e = this.opened * this.opened;
    for (const c of this.veil) {
      const a = Math.atan2(c.z, c.x) || 0.4;
      c.m.visible = this.opened < 1;
      c.m.position.set(c.x + Math.cos(a) * e * 460, 130, c.z + Math.sin(a) * e * 420);
      c.m.scale.set(c.s, c.s * 0.6, c.s);
    }
    this.sea.position.set(cam.x, SEA, cam.z);
    this.sea.scale.set(cam.d * 14 + 2400, cam.d * 14 + 2400, 1);
    for (const s of this.sails) {
      const b = t * s.v + s.o;
      s.m.position.set(-24 + Math.cos(b) * s.r, SEA + Math.sin(t * 1.3 + s.o) * 0.12, Math.sin(b) * s.q);
      s.m.rotation.set(Math.sin(t * 0.9 + s.o) * 0.05, -Math.atan2(Math.cos(b) * s.q, -Math.sin(b) * s.r), 0);
    }
    for (const b of this.balloons) b.m.position.set(b.x + Math.sin(t * 0.045 + b.o) * 22, 34 + Math.sin(t * 0.2 + b.o) * 2, b.z + Math.cos(t * 0.036 + b.o) * 18);
    this.rotors.forEach((m, i) => {
      const [x, z] = MILLS[i]!;
      m.position.set(x, this.floor(x, z) + 12.7, z + 0.75);
      m.rotation.z = -t * 0.9 - i;
    });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
    for (let i = 0; i < this.birds.count; i++) {
      const flock = i % 2, a = t * 0.13 + flock * 2.6 + (i >> 1) * 0.045, q = 46 + (i % 5) * 2.2;
      P.set((flock ? 40 : -70) + Math.cos(a) * q, 26 + (i % 4) * 1.1 + Math.sin(t * 0.7 + i), (flock ? 70 : 20) + Math.sin(a) * q);
      this.birds.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, -a, 0.25)), S.set(1.2, 1, 1.2 + Math.sin(t * 8 + i) * 0.35)));
    }
    this.birds.visible = this.night < 0.6 && cam.d > 150 && cam.d < 460;
    this.birds.instanceMatrix.needsUpdate = true;
    const lit = smooth(0.35, 0.9, this.night);
    this.beam.visible = lit > 0.01;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.13 * lit;
    this.beam.position.set(LIGHTHOUSE[0], this.floor(...LIGHTHOUSE) + 11.4, LIGHTHOUSE[1]);
    this.beam.rotation.y = t * 0.6;
    this.ring.visible = this.mark !== null;
    if (this.mark) {
      const s = this.mark.size + Math.sin(t * 3) * 0.2;
      this.ring.position.set(this.mark.x, (this.mark.y ?? this.floor(this.mark.x, this.mark.z)) + 0.5, this.mark.z);
      this.ring.scale.set(s, s, 3);
    }

    const fog = this.scene.fog as THREE.Fog;
    fog.near = cam.d * 1.3 + 70;
    fog.far = cam.d * 3.4 + 420;
    applyEye(this.cam, cam, w, h);
    const scale = h / (2 * Math.tan((FOV / 2) * (Math.PI / 180)));
    this.halo.uniforms.uScale!.value = scale * 1.3;
    let best = 1e9;
    for (const p of this.islands.values()) {
      const far = Math.hypot(cam.x - p.x, cam.z - p.z);
      if (far < best) [best, this.over] = [far, p.n];
    }
    this.fall.place(cam, this.night, scale);
    if (this.can.shadow) this.castShadow(cam);
    this.renderer.info.reset();
    if (this.can.post && this.pictures === 0) {
      this.post = createPost(this.renderer, w, h);
      if (!this.post) this.plain();
    }
    this.pictures++;
    if (!this.post) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.cam);
      return;
    }
    if (this.post.target.width !== w || this.post.target.height !== h) this.post.resize(w, h);
    this.renderer.setRenderTarget(this.post.target);
    this.renderer.render(this.scene, this.cam);
    this.post.render({ tilt: 0.3 + 0.42 * smooth(700, 150, cam.d), focus: 0.5 + cam.lift, night: this.night, gold: this.gold, time: t });
    if (this.pictures === 3 && !this.post.check()) {
      this.post.dispose();
      this.post = null;
      this.plain();
    }
  }
  /** What the last picture took (for tests and the notes on performance). */
  get cost(): { calls: number; triangles: number } {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  }

  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) (o.geometry as THREE.BufferGeometry).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    for (const p of this.islands.values()) for (const g of [p.fine, p.coarse]) g.dispose();
    for (const g of this.shapes.values()) g.dispose();
    this.fall.dispose();
    this.sun.shadow.map?.dispose();
    this.post?.dispose();
    for (const m of [this.solid, this.solidSnow, this.leavesSnow, this.groundMat, this.leaves, this.openSea, this.shoreSea, this.cloudMat, this.halo, this.pool, this.ring.material as THREE.Material, this.beam.material as THREE.Material]) m.dispose();
    this.jobs.length = this.housing.length = 0;
  }
}
