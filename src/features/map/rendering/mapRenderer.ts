import * as THREE from 'three';

import { showingAll } from '../../../core/gl/warm.ts';
import { FOV, type MapCamera } from '../engine/camera.ts';
import { goldAt, nightAt, skyOver, type Sky } from '../engine/daylight.ts';
import { groundOf, heightAt, makeGround, type Ground } from '../engine/ground.ts';
import { islandSpot, sizeOf, type Area } from '../engine/layout.ts';
import { MAP_LEVELS, type MapLevel, type MapQuality } from '../engine/levels.ts';
import { clamp, dice, lerp, SEA, smooth, themeOf } from '../engine/terrain.ts';
import { applyEye } from './eye.ts';
import { Fall } from './fall.ts';
import { FLORA, plantShape, plantsOf, type Flora } from './flora.ts';
import type { PlotState } from './homeModels.ts';
import { balloonSolid, birdSolid, cloudSolid, decorSolid, islandSolid, lampsOf, LIGHTHOUSE, MILLS, peopleSolid, rotorSolid, sailSolid, venuesSolid } from './islandModel.ts';
import { worth, type Solid } from './kit.ts';
import { landMesh } from './landMesh.ts';
import { cloudMaterial, haloMaterial, packed, paint, weather, type Defines } from './paint.ts';
import { createPost, type Post } from './post.ts';
import { Quarters } from './quarters.ts';
import { Walkers } from './walkers.ts';
import { shoreWater, waterMaterial } from './water.ts';
import { Woods } from './woods.ts';

export type { MapQuality };
export interface Ring {
  x: number;
  y?: number;
  z: number;
  size: number;
}
const DAY = { deep: '#127CB4', shallow: '#4ED6D6', haze: '#9CCBE6', sky: '#CFE6FF', ground: '#9C8B6A', sun: '#FFE9CB' };
const NIGHT = { deep: '#0A2A60', shallow: '#1F6A94', haze: '#1D3468', sky: '#8AA6F0', ground: '#2E3A66', sun: '#BFD0FF' };
const GOLD = new THREE.Color('#FFA45C');
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

export function meshGeometry(s: Solid): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  look(g, s.normal);
  g.setAttribute('color', new THREE.BufferAttribute(s.color, 4, true));
  g.setIndex(new THREE.BufferAttribute(s.count < 65536 ? Uint16Array.from(s.index) : s.index, 1));
  g.userData.cuts = s.cuts;
  g.computeBoundingSphere();
  return g;
}
/** Leaves out the pieces of a mesh that are smaller than `least` metres. */
function trim(g: THREE.BufferGeometry, least: number): void {
  const cuts = g.userData.cuts as readonly number[] | undefined;
  if (cuts) g.drawRange.count = worth(cuts, least);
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
  /** Every point of the ground, every second, every third. */
  lands: readonly THREE.BufferGeometry[];
  /** Streets and venues, with their middle and reach. */
  built: { m: THREE.Mesh; x: number; y: number; z: number; r: number }[];
  decor: THREE.Mesh | null;
  lights: THREE.Object3D[];
}
/** Draws the world map. Knows nothing of React or of the server: it is told what stands where. */
export class MapRenderer {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(FOV, 1, 7, 3000);
  private readonly w = weather();
  private readonly defines: Defines;
  private readonly solid: THREE.Material;
  private readonly solidSnow: THREE.Material;
  private readonly leavesSnow: THREE.Material;
  private readonly groundMat: THREE.Material;
  private readonly leaves: THREE.Material;
  private readonly openSea: THREE.Material;
  private readonly shoreSea: THREE.Material;
  private readonly cloudMat: THREE.MeshLambertMaterial;
  private readonly halo: THREE.ShaderMaterial;
  private readonly pool: THREE.ShaderMaterial;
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
  private readonly walkers: Walkers;
  private readonly woods: Woods;
  private readonly ring: THREE.Mesh;
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private readonly islands = new Map<number, IslandPart>();
  private people: THREE.Mesh | null = null;
  private peopleSeen: object | null = null;
  private peopleKey = '';
  /** Houses: after the ground of the main island, before everything else. */
  private readonly housing: Generator<void>[] = [];
  private readonly quarters = new Quarters(
    (q, n) => this.fixed(q, this.scene, n),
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
  private readonly shadow = { x: 1e9, z: 0, half: 0, dirty: true, at: -1e9 };
  private readonly can: MapLevel;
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
  /** Part of the pixels (each side) that is drawn, and whether the phone needs to be spared some work (`core/gl/governor.ts`). */
  share = 1;
  spare = false;
  /** The smallest thing (m) one can see at a distance of 1 m. */
  private grain = 0.002;
  private readonly view = new THREE.Frustum();
  private readonly viewer = new THREE.Matrix4();
  /** Where the camera was in the last picture. */
  private readonly was = { x: 0, z: 0, d: 0, yaw: 0 };
  /** Heights that never change once the island is there. */
  private mills: readonly number[] = [];
  private lamp = 0;
  still = false;
  mark: Ring | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    quality: MapQuality,
  ) {
    this.can = MAP_LEVELS[quality];
    const [d, w] = [(this.defines = { ...(this.can.fine ? { FINE: '' } : {}), ...(this.can.bytes ? { BYTES: '' } : {}), ...(quality === 'high' ? { SOFT: '' } : {}) } as Defines), this.w];
    this.solid = paint(w, 'solid', false, d);
    this.solidSnow = paint(w, 'solid', true, d);
    this.leavesSnow = paint(w, 'leaves', true, d);
    this.groundMat = paint(w, 'ground', false, d);
    this.leaves = paint(w, 'leaves', false, d);
    this.openSea = waterMaterial(w, true, d);
    this.shoreSea = waterMaterial(w, false, d);
    this.cloudMat = cloudMaterial(d);
    this.halo = haloMaterial(w, false, d);
    this.pool = haloMaterial(w, true, d);
    this.walkers = new Walkers(
      (s, many) => {
        const m = new THREE.InstancedMesh(meshGeometry(s), this.solid, many);
        m.receiveShadow = true;
        m.frustumCulled = m.matrixAutoUpdate = false;
        this.scene.add(m);
        return m;
      },
      (m) => {
        this.scene.remove(m);
        m.geometry.dispose();
        m.dispose();
      },
    );
    this.woods = new Woods((kind, level) => this.shape(kind, level), (snow) => (snow ? this.leavesSnow : this.leaves), this.scene);
    renderer.shadowMap.enabled = true;
    // the materials look the shadow up themselves (paint.ts)
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    renderer.toneMapping = THREE.NoToneMapping;
    this.scene.background = new THREE.Color(DAY.haze);
    this.scene.fog = new THREE.Fog(DAY.haze, 900, 1450);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.can.shadow, this.can.shadow);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.autoUpdate = true;
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.openSea);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = SEA;
    // after the land: only what is seen of it is worked out
    this.sea.renderOrder = 9;
    this.sea.frustumCulled = false;
    this.scene.add(this.sea);

    const r = dice(77);
    const wool = [0, 1, 2].map((i) => meshGeometry(cloudSolid(i, this.can.round)));
    const hang = (i: number) => {
      const m = new THREE.Mesh(wool[i % 3], this.cloudMat);
      m.visible = false;
      m.renderOrder = 15;
      m.rotation.y = r() * 6;
      this.scene.add(m);
      return m;
    };
    for (let i = 0; i < this.can.clouds; i++) this.clouds.push({ m: hang(i), x: (r() - 0.5) * 760, y: 62 + r() * 26, z: (r() - 0.5) * 700, s: 1.1 + r() * 1.3, v: 1.6 + r() });
    // the clouds that open at the beginning lie over one another: many pixels, so a weak phone opens without them
    if (quality === 'low') this.opened = 1;
    else for (let i = 0; i < 15; i++) this.veil.push({ m: hang(i), x: -20 + ((i % 4) - 1.5) * 92 + r() * 20, z: (Math.floor(i / 4) - 1.5) * 118 + 30, s: 5.4 + r() * 1.6 });
    for (const [i, q] of [[0, 214], [1, 236], [2, 262], [3, 225]] as const) this.sails.push({ m: this.mesh(sailSolid(), false), r: q, q: q * 1.12, o: i * 1.7, v: 0.012 + i * 0.002 });
    for (const [i, x, z] of [[0, 92, -92], [1, -92, 92], [2, -10, -146]] as const) this.balloons.push({ m: this.mesh(balloonSolid(i)), x, z, o: i * 2 });
    for (let i = 0; i < MILLS.length; i++) this.rotors.push(this.mesh(rotorSolid()));
    this.birds = new THREE.InstancedMesh(meshGeometry(birdSolid()), this.solid, 22);
    this.birds.frustumCulled = false;
    this.scene.add(this.birds);
    const cone = new THREE.ConeGeometry(7, 70, 20, 1, true);
    cone.translate(0, -35, 0);
    cone.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(cone, packed(new THREE.MeshBasicMaterial({ color: '#FFE9B0', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), d));
    this.scene.add(this.beam);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 6, 64), packed(new THREE.MeshBasicMaterial({ color: '#D7FF3E' }), d));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.fall = new Fall(this.w.uTime, this.can.drops, d);
    this.scene.add(this.fall.rain, this.fall.snow);
    this.setIslands(1);
    this.setHour(12);
  }
  private mesh(s: Solid, cast = true, to: THREE.Object3D = this.scene, island = 1): THREE.Mesh {
    const m = new THREE.Mesh(meshGeometry(s), themeOf(island) === 'snow' ? this.solidSnow : this.solid);
    m.castShadow = cast;
    m.receiveShadow = true;
    if (cast) {
      // in the shadow small things are left out sooner: they would be less than a point of it
      let seen = 0;
      m.onBeforeShadow = () => {
        seen = m.geometry.drawRange.count;
        trim(m.geometry, Math.max(0.3, (this.shadow.half * 2.4) / this.can.shadow));
      };
      m.onAfterShadow = () => void (m.geometry.drawRange.count = seen);
    }
    to.add(m);
    return m;
  }
  /** The same for what never moves: its place is worked out once. */
  private fixed(s: Solid, to: THREE.Object3D, island: number): THREE.Mesh {
    const m = this.mesh(s, true, to, island);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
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
      const thin = [m.middle, m.coarse].map((index) => {
        const o = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(fine.attributes)) o.setAttribute(k, a);
        o.setIndex(new THREE.BufferAttribute(index, 1));
        o.boundingSphere = fine.boundingSphere;
        return o;
      });
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      const land = new THREE.Mesh(fine, this.groundMat);
      land.receiveShadow = true;
      land.castShadow = n <= 1;
      // after what stands on it: the ground under a house need not be worked out
      land.renderOrder = 3;
      const water = new THREE.Mesh(shoreWater(g), this.shoreSea);
      root.add(land, water);
      water.renderOrder = 10;
      part = { n, x, z, r: Math.hypot(sizeOf(n).w, sizeOf(n).d) / 2 - 60, root, ground: g, land, lands: [fine, ...thin], built: [], decor: null, lights: [] };
      yield;
    }
    if (!soon) {
      // streets and houses come with the opening of the island
      const s = yield* islandSolid(part.ground);
      const at = { x, z };
      const stand = (q: Solid) => {
        const m = this.fixed(q, part!.root, n);
        const b = m.geometry.boundingSphere!;
        part!.built.push({ m, x: at.x + b.center.x, y: b.center.y, z: at.z + b.center.z, r: b.radius });
      };
      stand(s);
      for (const q of yield* venuesSolid(part.ground)) stand(q);
      this.light(part);
      yield;
    }
    if (!had) yield* this.plant(part);
    if (!had) {
      this.islands.set(n, part);
      if (n === 1) {
        this.mills = MILLS.map(([mx, mz]) => this.floor(mx, mz) + 12.7);
        this.lamp = this.floor(...LIGHTHOUSE) + 11.4;
      }
      this.scene.add(part.root);
      this.shadow.dirty = true;
    }
    if (!soon) this.jobs.push(this.adorn(part));
  }
  private *plant(part: IslandPart): Generator<void> {
    const all = yield* plantsOf(part.ground);
    yield* this.woods.plant(all.slice(0, Math.round(all.length * this.can.trees)), part.x, part.z, themeOf(part.n) === 'snow');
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
    balls.renderOrder = pools.renderOrder = 14;
    part.root.add(balls, pools);
    part.lights = [balls, pools];
  }
  /** What is only seen from near comes last: lamps and parked cars, traffic and people. */
  private *adorn(part: IslandPart): Generator<void> {
    this.wantedJobs++;
    const s = yield* decorSolid(part.ground);
    part.decor = this.fixed(s, part.root, part.n);
    part.decor.visible = false;
    yield;
    this.walkers.add(part.ground, part.x, part.z, this.can.crowd);
    this.shadow.dirty = true;
  }
  setPeople(people: Readonly<Record<string, number>>): void {
    if (people === this.peopleSeen) return;
    this.peopleSeen = people;
    const key = JSON.stringify(people);
    if (key === this.peopleKey) return;
    this.peopleKey = key;
    this.people?.geometry.dispose();
    if (this.people) this.scene.remove(this.people);
    const s = peopleSolid(people);
    this.people = s.count ? this.fixed(s, this.scene, 1) : null;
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
    return this.busy;
  }
  get busy(): boolean {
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

  /**
   * The sun's shadow follows what is looked at, so it is fine from near and whole from far. Drawing it costs as much as the picture itself, so it is drawn anew only when the
   * view has come to rest, or when it has moved so far that the edge of the shadow (which fades out, paint.ts) would come into the middle of the picture.
   */
  private castShadow(cam: MapCamera, resting: boolean): void {
    this.w.uCast.value = this.spare && this.can.bytes ? 0 : 1;
    if (!this.w.uCast.value) return;
    const half = clamp(cam.d * 0.8, 40, 260);
    const s = this.shadow;
    const moved = Math.max(Math.abs(cam.x - s.x), Math.abs(cam.z - s.z));
    const now = performance.now();
    const far = moved > s.half * 0.42 || half > s.half * 1.25 || half < s.half * 0.38;
    if (!(far ? now - s.at > 380 : resting && now - s.at > 160 && (s.dirty || moved > s.half * 0.12 || half > s.half * 1.02 || half < s.half * 0.6))) return;
    const wide = half * 1.3;
    Object.assign(s, { x: cam.x, z: cam.z, half: wide, dirty: false, at: now });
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
    if (this.awake > this.can.life) this.alive = Math.max(0, this.alive - dt / 3);
    this.t += dt * this.alive;
    this.fall.step(this.sky ?? skyOver(this.over, Date.now()), dt, this.still || this.pictures < 2);
    const opening = this.opened < 1;
    if (opening && this.ready) this.opened = Math.min(1, this.opened + dt / 2.1);
    return opening || this.alive > 0;
  }
  /** The shadow still waits for the view to rest. */
  get unsettled(): boolean {
    return this.shadow.dirty && this.w.uCast.value > 0;
  }
  /** Time (ms) between two pictures of the sea and the cars alone; the opening is as smooth as can be. */
  get beat(): number {
    return this.opened < 1 ? 0 : this.can.beat * (this.spare ? 1.5 : 1);
  }

  /** Picks for every part how finely it is drawn from here. */
  private choose(cam: MapCamera): void {
    const [ex, ey, ez] = cam.eye;
    const k = this.can.near * (this.spare ? 0.7 : 1);
    const g = this.grain;
    this.quarters.choose(cam.eye, (k * this.can.houses) / this.can.near, (m, far) => trim(m.geometry, Math.max(far, cam.d * 0.5) * g));
    for (const p of this.islands.values()) {
      const far = Math.hypot(ex - p.x, ey, ez - p.z) - p.r;
      const geo = p.lands[far > 420 * k ? 2 : cam.d > 230 * k ? 1 : 0]!;
      if (p.land.geometry !== geo) p.land.geometry = geo;
      if (p.decor) {
        p.decor.visible = cam.d < 170 * k && far < 200;
        trim(p.decor.geometry, cam.d * 0.6 * g);
      }
      for (const b of p.built) trim(b.m.geometry, Math.max(cam.d * 0.5, Math.hypot(ex - b.x, ey - b.y, ez - b.z) - b.r) * g);
      for (const l of p.lights) l.visible = this.w.uGlow.value > 0.3 && far < 700;
    }
    this.view.setFromProjectionMatrix(this.viewer.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
    // trees that have come into the picture need their shadow too, once the view rests
    if (this.woods.choose(cam.eye, this.view, k)) this.shadow.dirty = true;
  }

  render(cam: MapCamera, w: number, h: number): void {
    const t = this.t;
    this.w.uTime.value = t;
    cam.floor = this.floor;
    if (!this.post) this.post = this.film(w, h);
    if (this.post.target.width !== w || this.post.target.height !== h) this.post.resize(w, h);
    const { h: ph } = this.post.use(this.share);
    applyEye(this.cam, cam, w, h);
    const size = 2 * Math.tan((FOV / 2) * (Math.PI / 180));
    // less than about a point and a half is nothing one would miss
    this.grain = (size / ph) * (this.can.fine ? 1.5 : 2);
    this.choose(cam);
    this.walkers.move(cam, t, this.can.near);
    const { was } = this;
    const resting = was.x === cam.x && was.z === cam.z && was.d === cam.d && was.yaw === cam.yaw;
    was.x = cam.x;
    was.z = cam.z;
    was.d = cam.d;
    was.yaw = cam.yaw;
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
      m.position.set(x, this.mills[i] ?? 12.7, z + 0.75);
      m.rotation.z = -t * 0.9 - i;
    });
    this.birds.visible = this.night < 0.6 && cam.d > 150 && cam.d < 460;
    if (this.birds.visible) {
      for (let i = 0; i < this.birds.count; i++) {
        const flock = i % 2, a = t * 0.13 + flock * 2.6 + (i >> 1) * 0.045, q = 46 + (i % 5) * 2.2;
        P.set((flock ? 40 : -70) + Math.cos(a) * q, 26 + (i % 4) * 1.1 + Math.sin(t * 0.7 + i), (flock ? 70 : 20) + Math.sin(a) * q);
        this.birds.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, -a, 0.25)), S.set(1.2, 1, 1.2 + Math.sin(t * 8 + i) * 0.35)));
      }
      this.birds.instanceMatrix.needsUpdate = true;
    }
    const lit = smooth(0.35, 0.9, this.night);
    this.beam.visible = lit > 0.01;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.13 * lit;
    this.beam.position.set(LIGHTHOUSE[0], this.lamp, LIGHTHOUSE[1]);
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
    const scale = ph / size;
    this.halo.uniforms.uScale!.value = scale * 1.3;
    let best = 1e9;
    for (const p of this.islands.values()) {
      const far = Math.hypot(cam.x - p.x, cam.z - p.z);
      if (far < best) {
        best = far;
        this.over = p.n;
      }
    }
    this.fall.place(cam, this.night, scale);
    this.castShadow(cam, resting);
    this.renderer.info.reset();
    this.pictures++;
    // the first picture compiles everything there is, so that nothing stops later when it comes into sight
    if (this.pictures === 1) {
      showingAll(this.scene, () => this.draw(cam, t));
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.draw(cam, t);
    if (this.pictures === 3 && !this.post.bytes && !this.post.check()) {
      this.post.dispose();
      this.post = this.film(w, h, true);
    }
  }
  private draw(cam: MapCamera, t: number): void {
    const post = this.post!;
    this.renderer.setRenderTarget(post.target);
    this.renderer.render(this.scene, this.cam);
    post.render({ tilt: this.can.tilt && !this.spare ? 0.3 + 0.42 * smooth(700, 150, cam.d) : 0, focus: 0.5 + cam.lift, night: this.night, gold: this.gold, time: t });
  }
  /** The picture the map is drawn into. A phone that cannot draw into half floats gets one of bytes, and all the materials pack their light accordingly. */
  private film(w: number, h: number, bytes = this.can.bytes): Post {
    const post = createPost(this.renderer, w, h, bytes, this.can.tilt && !bytes);
    if (post.bytes && !('BYTES' in this.defines)) {
      this.defines.BYTES = '';
      for (const m of this.materials()) {
        m.defines = { ...m.defines, BYTES: '' };
        m.needsUpdate = true;
      }
    }
    return post;
  }
  /** What the last picture took (for tests and the notes on performance). */
  get cost(): { calls: number; triangles: number } {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  }

  private materials(): THREE.Material[] {
    return [this.solid, this.solidSnow, this.leavesSnow, this.groundMat, this.leaves, this.openSea, this.shoreSea, this.cloudMat, this.halo, this.pool, ...[this.ring, this.beam, this.fall.rain, this.fall.snow].map((o) => o.material as THREE.Material)];
  }
  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) (o.geometry as THREE.BufferGeometry).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.woods.dispose();
    for (const p of this.islands.values()) for (const g of p.lands) g.dispose();
    this.w.tNoise.value.dispose();
    for (const g of this.shapes.values()) g.dispose();
    this.fall.dispose();
    this.sun.shadow.map?.dispose();
    this.post?.dispose();
    for (const m of this.materials()) m.dispose();
    this.jobs.length = this.housing.length = 0;
  }
}
