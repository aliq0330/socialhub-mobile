import * as THREE from 'three';

import { FOV, type MapCamera } from '../engine/camera.ts';
import { goldAt, nightAt } from '../engine/daylight.ts';
import { islandSpot } from '../engine/layout.ts';
import { clamp, dice, lerp, smooth } from '../engine/terrain.ts';
import { applyEye } from './eye.ts';
import { boatSolid, carSolid, cloudSolid, islandSolid, peopleSolid } from './islandModel.ts';
import type { Solid } from './kit.ts';
import { paint } from './paint.ts';

export type MapQuality = 'low' | 'medium' | 'high';
export interface Ring {
  x: number;
  z: number;
  size: number;
}

const DAY = { sea: '#4A35C8', water: '#4F3BD4', foam: '#A79BFF', sky: '#FFFFFF', ground: '#8C78E0', sun: '#FFF1D6' };
const NIGHT = { sea: '#170E4E', water: '#1E1470', foam: '#6E62D8', sky: '#8E9BFF', ground: '#2A1D78', sun: '#9DA8FF' };
const GOLD = new THREE.Color('#FFB56B');

export function meshGeometry(s: Solid): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(s.color, 4, true));
  g.computeBoundingSphere();
  return g;
}

/** Draws the world map. Knows nothing of React or of the server: it is told what stands where. */
export class MapRenderer {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(FOV, 1, 7, 3000);
  private readonly glow = { value: 0 };
  private readonly mat = paint(this.glow);
  private readonly hemi = new THREE.HemisphereLight('#FFFFFF', '#8C78E0', 1.75);
  private readonly sun = new THREE.DirectionalLight('#FFF1D6', 2.5);
  private readonly sea: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly foam: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly foamAt: [number, number, number][] = [];
  private readonly cloudMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#8D7BE8', emissiveIntensity: 0.35, transparent: true, opacity: 0.95 });
  private readonly clouds: { m: THREE.Mesh; x: number; z: number; s: number; a: number }[] = [];
  private readonly veil: { m: THREE.Mesh; x: number; z: number; s: number }[] = [];
  private readonly boat: THREE.Mesh;
  private readonly cars: { m: THREE.Mesh; o: number; d: number; z: number; w: number }[] = [];
  private readonly ring: THREE.Mesh;
  private readonly parts = new Map<string, THREE.Mesh>();
  private people: THREE.Mesh | null = null;
  private peopleKey = '';
  private readonly jobs: Generator<void>[] = [];
  private wantedJobs = 0;
  private doneJobs = 0;
  /** Island -> only seen in the distance (true) or open (false). */
  private readonly raised = new Map<number, boolean>();
  private shadow = { x: 1e9, z: 0, half: 0, dirty: true };
  private readonly shadows: boolean;
  private t = 0;
  private opened = 0;
  private hour = -1;
  /** 0..1 how lively the ambience runs; it falls asleep when nobody touches the map. */
  private alive = 1;
  still = false;
  mark: Ring | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    quality: MapQuality,
  ) {
    this.shadows = quality !== 'low';
    renderer.shadowMap.enabled = this.shadows;
    renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(DAY.sea);
    this.scene.fog = new THREE.Fog(DAY.sea, 900, 1450);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    if (this.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.bias = -0.0008;
      this.sun.shadow.normalBias = 0.14;
    }
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ color: DAY.water, transparent: true, opacity: 0.62 }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -1.25;
    this.scene.add(this.sea);

    const r = dice(77);
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283;
      const q = 1.12 + r() * 0.75;
      this.foamAt.push([Math.cos(a) * 104 * q, Math.sin(a) * 88 * q, r() * 6]);
    }
    this.foam = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.02, 0.28), new THREE.MeshBasicMaterial({ color: DAY.foam }), this.foamAt.length);
    this.foam.frustumCulled = false;
    this.scene.add(this.foam);

    const cloud = meshGeometry(cloudSolid());
    const hang = (y: number) => {
      const m = new THREE.Mesh(cloud, this.cloudMat);
      m.position.y = y;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      this.clouds.push({ m: hang(38 + r() * 14), x: Math.cos(a) * (85 + r() * 45), z: Math.sin(a) * (70 + r() * 30), s: 1 + r() * 0.9, a });
    }
    for (let i = 0; i < 26; i++) this.veil.push({ m: hang(66), x: ((i % 5) - 2) * 30 + r() * 10, z: (Math.floor(i / 5) - 2.5) * 27 + 14, s: 2.3 + r() });

    this.boat = this.mesh(boatSolid(), false);
    for (let i = 0; i < 5; i++) this.cars.push({ m: this.mesh(carSolid(i), false), o: i * 31, d: i % 2 ? 1 : -1, z: i < 3 ? 0 : 43, w: i < 3 ? 76 : 56 });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 56), new THREE.MeshBasicMaterial({ color: '#D7FF3E' }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.setIslands(1);
    this.setHour(12);
  }

  private mesh(s: Solid, cast = true): THREE.Mesh {
    const m = new THREE.Mesh(meshGeometry(s), this.mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }
  /** Replaces a named part of the world (null takes it away). */
  setPart(name: string, s: Solid | null, x = 0, z = 0, cast = true): void {
    const old = this.parts.get(name);
    if (old) {
      this.scene.remove(old);
      old.geometry.dispose();
      this.parts.delete(name);
    }
    if (s && s.count > 0) {
      const m = this.mesh(s, cast);
      m.position.set(x, 0, z);
      this.parts.set(name, m);
    }
    this.shadow.dirty = true;
  }
  part(name: string): THREE.Mesh | undefined {
    return this.parts.get(name);
  }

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
    const s = yield* islandSolid(n, soon);
    const p = islandSpot(n);
    this.setPart(`island${n}`, s, p.x, p.z);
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
    while (this.jobs.length && performance.now() < until) {
      if (this.jobs[0]!.next().done) {
        this.jobs.shift();
        this.doneJobs++;
      }
    }
    return this.jobs.length > 0;
  }
  /** The main island is there: the map can be shown. */
  get ready(): boolean {
    return this.parts.has('island1');
  }
  progress(): number {
    return this.wantedJobs ? this.doneJobs / this.wantedJobs : 1;
  }

  setHour(hour: number): void {
    if (Math.abs(hour - this.hour) < 0.05) return;
    this.hour = hour;
    const n = nightAt(hour);
    const gold = goldAt(hour);
    const mix = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), n);
    const sea = mix(DAY.sea, NIGHT.sea);
    (this.scene.background as THREE.Color).copy(sea);
    (this.scene.fog as THREE.Fog).color.copy(sea);
    this.sea.material.color.copy(mix(DAY.water, NIGHT.water));
    this.foam.material.color.copy(mix(DAY.foam, NIGHT.foam));
    this.hemi.color.copy(mix(DAY.sky, NIGHT.sky));
    this.hemi.groundColor.copy(mix(DAY.ground, NIGHT.ground));
    this.hemi.intensity = lerp(1.75, 1.15, n);
    this.sun.color.copy(mix(DAY.sun, NIGHT.sun)).lerp(GOLD, gold * 0.55);
    this.sun.intensity = lerp(2.5, 0.95, n);
    this.glow.value = lerp(0.12, 1.05, n);
    this.cloudMat.color.copy(mix('#FFFFFF', '#8C86D8'));
  }
  wake(): void {
    this.alive = 1;
    this.awake = 0;
  }
  private awake = 0;

  /** The sun's shadow follows what is looked at, so it is fine from near and whole from far. Drawn anew only when the view has moved on. */
  private castShadow(cam: MapCamera): void {
    const half = clamp(cam.d * 0.85, 42, 150);
    const s = this.shadow;
    const moved = Math.max(Math.abs(cam.x - s.x), Math.abs(cam.z - s.z));
    if (!s.dirty && moved < s.half * 0.22 && half < s.half * 1.02 && half > s.half * 0.55) return;
    const wide = half * 1.25;
    this.shadow = { x: cam.x, z: cam.z, half: wide, dirty: false };
    this.sun.target.position.set(cam.x, 0, cam.z);
    this.sun.position.set(cam.x - 90, 130, cam.z + 60);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -wide;
    c.right = c.top = wide;
    c.near = 1;
    c.far = 420;
    c.updateProjectionMatrix();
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
    const opening = this.opened < 1;
    if (opening && this.ready) this.opened = Math.min(1, this.opened + dt / 1.7);
    return opening || this.alive > 0;
  }

  render(cam: MapCamera, w: number, h: number): void {
    const t = this.t;
    const show = smooth(230, 440, cam.d) * (1 - smooth(760, 1000, cam.d) * 0.4);
    this.cloudMat.opacity = this.opened < 1 ? 0.95 : 0.9 * show;
    for (const c of this.clouds) {
      c.m.visible = this.opened >= 1 && show > 0.02;
      c.m.position.x = c.x + Math.sin(t * 0.05 + c.a) * 12;
      c.m.position.z = c.z;
      c.m.scale.set(c.s, c.s * 0.6, c.s);
    }
    const e = this.opened * this.opened;
    for (const c of this.veil) {
      const a = Math.atan2(c.z, c.x) || 0.4;
      c.m.visible = this.opened < 1;
      c.m.position.x = c.x + Math.cos(a) * e * 210;
      c.m.position.z = c.z + Math.sin(a) * e * 190;
      c.m.scale.set(c.s, c.s * 0.6, c.s);
    }
    const M = new THREE.Matrix4();
    this.foamAt.forEach(([x, z, o], i) => this.foam.setMatrixAt(i, M.makeScale(0.6 + 0.4 * Math.sin(t * 0.9 + o), 1, 1).setPosition(x + Math.sin(t * 0.4 + o) * 1.5, -1.2, z)));
    this.foam.instanceMatrix.needsUpdate = true;
    const b = t * 0.045 + 0.9;
    this.boat.position.set(Math.cos(b) * 122, -1.3 + Math.sin(t * 1.6) * 0.15, Math.sin(b) * 98);
    this.boat.rotation.y = -b - Math.PI / 2;
    for (const c of this.cars) c.m.position.set((((t * 5 + c.o) % (c.w * 2)) - c.w) * c.d - (c.z ? 0 : 3), 0.1, c.z + c.d * 0.9);
    this.ring.visible = this.mark !== null;
    if (this.mark) {
      const s = this.mark.size + Math.sin(t * 3) * 0.2;
      this.ring.position.set(this.mark.x, 0.3, this.mark.z);
      this.ring.scale.set(s, s, 3);
    }

    const fog = this.scene.fog as THREE.Fog;
    fog.near = cam.d * 1.35 + 60;
    fog.far = cam.d * 2.6 + 260;
    applyEye(this.cam, cam, w, h);
    if (this.shadows) this.castShadow(cam);
    this.renderer.render(this.scene, this.cam);
  }

  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
    });
    this.sun.shadow.map?.dispose();
    for (const m of [this.mat, this.cloudMat, this.sea.material, this.foam.material, this.ring.material as THREE.Material]) m.dispose();
    this.jobs.length = 0;
  }
}
