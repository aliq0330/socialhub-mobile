import * as THREE from 'three';

import { isOn, PIECES } from '../engine/catalog.ts';
import { elevation, type HomeDoc, type Id } from '../engine/types.ts';
import { outsideFloor } from '../engine/ground.ts';
import { roomAt, type Plan } from '../engine/plan.ts';
import { daylight, type Daylight } from '../engine/sun.ts';
import { wallNear } from '../engine/snap.ts';
import { buildHome, type Building, type ChunkKind } from '../geometry/building.ts';

import type { HomeAssets } from './assets.ts';
import { FinishTable, surfaceOf } from './finishTable.ts';
import { ItemField, type Placed } from './items.ts';
import { createLightField, type LightField } from './light/gi.ts';
import { lampsOf, layProbes, ROOM_TEXELS, roomTable, type Probes } from './light/probes.ts';
import { PANE, SHELL, voxelAt, voxelize, type Voxels } from './light/voxels.ts';
import { createMaterials, homeUniforms, type HomeMaterials, type HomeQuality, type HomeUniforms } from './materials.ts';
import { createPost, type Post } from './post.ts';
import { createSurroundings } from './sky.ts';
import { createSurfaceBook, type SurfaceBook } from './surfaces.ts';

/** How much of the house is seen. */
export interface HomeView {
  /** Levels above this one are lifted off; null = the whole house. */
  level: number | null;
  /** Walls: up, cut down where they hide the room, all cut down. */
  walls: 'up' | 'auto' | 'down';
}

export interface FrameInfo {
  now: number;
  dt: number;
  width: number;
  height: number;
  /** People or anything else outside the house moved: no adding up of still pictures. */
  moving: boolean;
  to?: THREE.WebGLRenderTarget | null;
}

const LOW_WALL = 0.28;
const PLAIN: HomeView = { level: null, walls: 'up' };
const TUNE = {
  low: { shadow: 1024, color: 512, detail: 256, rays: 4, steps: 64, rounds: 70, fine: 0.9, reach: 5, still: 6 },
  medium: { shadow: 2048, color: 512, detail: 512, rays: 5, steps: 80, rounds: 110, fine: 0.65, reach: 9, still: 12 },
  high: { shadow: 3072, color: 1024, detail: 512, rays: 8, steps: 96, rounds: 150, fine: 0.55, reach: 14, still: 16 },
} as const;

/** Draws a home. One per graphics context; the document may change at any time, only what differs is built again. */
export class HomeRenderer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.08, 600);
  readonly uniforms: HomeUniforms = homeUniforms();
  /** Things drawn on top of the house by others: people, guides. They write light and distance like the house's own materials (see `people.ts`). */
  readonly guests = new THREE.Group();
  readonly field: ItemField;
  daylight: Daylight;
  building: Building | null = null;
  private readonly tune: (typeof TUNE)[HomeQuality];
  private readonly table = new FinishTable();
  private readonly book: SurfaceBook;
  private readonly materials: HomeMaterials;
  private readonly gi: LightField;
  private readonly post: Post | null;
  private readonly around: ReturnType<typeof createSurroundings>;
  private readonly house = new THREE.Group();
  private readonly shadowScene = new THREE.Scene();
  private readonly shadowCamera = new THREE.OrthographicCamera();
  private readonly shadowTarget: THREE.WebGLRenderTarget;
  private doc: HomeDoc | null = null;
  private view: HomeView = PLAIN;
  private chunks: { kind: ChunkKind; level: number; mesh: THREE.Mesh }[] = [];
  private rows: { at: number; n: number } | null = null;
  private cuts = new Float32Array(4);
  private cutTarget = new Float32Array(1);
  private cutTexture: THREE.DataTexture;
  private leafTexture: THREE.DataTexture;
  private leafOpen = new Map<Id, number>();
  private opened = new Set<Id>();
  private marks = new Map<Id, number>();
  private hiddenItems = new Set<Id>();
  private roomsTexture: THREE.DataTexture | null = null;
  private probes: Probes | null = null;
  private voxels: Voxels | null = null;
  private lightKey = '';
  private houseKey = '';
  private shadowOld = true;
  private still = 0;
  private w = 1;
  private h = 1;
  private readonly lastCamera = new THREE.Matrix4();
  private readonly lastView = new THREE.Matrix4();
  private dirty = true;
  private env = { hour: -2, sky: '', north: 0, minute: -1 };
  private readonly frustum = new THREE.Frustum();
  /** Exposure on top of the hour's own (photo mode, previews). */
  exposure = 1;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    readonly quality: HomeQuality,
    assets: HomeAssets,
    width: number,
    height: number,
  ) {
    this.tune = TUNE[quality];
    const u = this.uniforms;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the last pass does its own conversion
    this.w = width;
    this.h = height;
    this.post = createPost(renderer, width, height, quality);
    this.gi = createLightField(renderer, { uSunDir: u.uSunDir, uSunColor: u.uSunColor, uZenith: u.uZenith, uHorizon: u.uHorizon, uGround: u.uGround, uGlow: u.uGlow, tRooms: u.tRooms }, this.tune);
    u.uGiSize.value = this.gi.size;
    this.materials = createMaterials(u, quality, this.gi.eight);
    const wake = () => this.touch();
    this.book = createSurfaceBook(assets, this.tune.color, this.tune.detail, quality === 'low' ? 1 : quality === 'medium' ? 4 : 8, wake);
    u.tMat.value = this.table.texture;
    this.field = new ItemField(assets, this.materials, this.table, this.book, () => {
      this.shadowOld = true;
      this.touch();
    }, () => (u.tMat.value = this.table.texture));
    this.cutTexture = this.floats(this.cuts, 1, 1);
    this.leafTexture = this.floats(new Float32Array(8), 2, 1);
    u.tCuts.value = this.cutTexture;
    u.tLeaves.value = this.leafTexture;
    this.shadowTarget = new THREE.WebGLRenderTarget(this.tune.shadow, this.tune.shadow, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
    u.tShadow.value = this.shadowTarget.texture;
    this.around = createSurroundings(u);
    this.scene.add(this.around.group, this.house, this.field.group, this.guests);
    this.scene.matrixWorldAutoUpdate = true;
    this.daylight = daylight({ hour: 14, sky: 'clear', north: 0 });
  }

  private floats(data: Float32Array, w: number, h: number): THREE.DataTexture {
    const t = new THREE.DataTexture(data as Float32Array<ArrayBuffer>, w, h, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  }

  /** The next picture must be drawn. */
  touch(): void {
    this.dirty = true;
    this.still = 0;
  }

  // ---- what is shown --------------------------------------------------------------------------------------------------

  setDoc(doc: HomeDoc, plans?: Plan[]): void {
    const old = this.doc;
    if (doc === old) return;
    this.doc = doc;
    const shape = !old || old.walls !== doc.walls || old.openings !== doc.openings || old.rooms !== doc.rooms || old.areas !== doc.areas || old.stairs !== doc.stairs || old.roofs !== doc.roofs || old.levels !== doc.levels || old.shell !== doc.shell || old.plot !== doc.plot || old.base !== doc.base;
    if (shape || !this.building) this.build(doc, plans);
    if (shape || old?.items !== doc.items) this.place();
    this.relight();
    this.touch();
  }

  /** Does this phone keep light in 8 bits? Materials of others (people) must read it the same way. */
  get eightBit(): boolean {
    return this.gi.eight;
  }

  /** How far one can see from a point in a direction before a wall, floor or closed window is met (metres, at most `far`). */
  clear(from: THREE.Vector3, dir: THREE.Vector3, far: number): number {
    const v = this.voxels;
    if (!v) return far;
    for (let t = 0; t < far; t += 0.08) {
      const x = Math.floor((from.x + dir.x * t - v.x0) / v.cell);
      const y = Math.floor((from.y + dir.y * t - v.y0) / v.cell);
      const z = Math.floor((from.z + dir.z * t - v.z0) / v.cell);
      if (x < 0 || y < 0 || z < 0 || x >= v.nx || y >= v.ny || z >= v.nz) continue;
      const kind = v.data[voxelAt(v, x, y, z) + 3]!;
      if (kind === SHELL || kind === PANE) return Math.max(0, t - v.cell * 0.6);
    }
    return far;
  }

  /** Height of a wall as it is drawn now (it may be cut down), above its floor. */
  wallTop(id: Id, full: number): number {
    const i = this.building?.cuts.findIndex((c) => c.id === id) ?? -1;
    if (i < 0) return full;
    return Math.min(full, Math.max(0, this.cuts[(i + 1) * 4]! - this.building!.cuts[i]!.elev));
  }

  get plans(): readonly Plan[] {
    return this.building?.plans ?? [];
  }

  setView(v: HomeView): void {
    if (v.level === this.view.level && v.walls === this.view.walls) return;
    this.view = v;
    this.showChunks();
    this.place();
    this.touch();
  }

  /** Doors, windows and gates that stand open. */
  setOpen(ids: ReadonlySet<Id>): void {
    if (ids.size === this.opened.size && [...ids].every((i) => this.opened.has(i))) return;
    this.opened = new Set(ids);
    this.relight();
    this.touch();
  }

  /** Marks pieces: 1 = selected, 2 = just placed. */
  setMarks(m: ReadonlyMap<Id, number>): void {
    this.marks = new Map(m);
    this.place();
    this.touch();
  }

  /** Pieces that are not drawn (carried by the finger and drawn elsewhere). */
  setHidden(ids: ReadonlySet<Id>): void {
    this.hiddenItems = new Set(ids);
    this.place();
    this.touch();
  }

  private build(doc: HomeDoc, plans?: Plan[]): void {
    const b = plans ? buildHome(doc, plans) : buildHome(doc);
    this.building = b;
    for (const c of this.chunks) {
      this.house.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    // the finishes of the building get lines of their own in the table; the meshes count from zero
    const n = Math.max(16, Math.ceil(b.finishes.length / 16) * 16);
    if (!this.rows || this.rows.n < n) {
      if (this.rows) this.table.release(this.rows.at, this.rows.n);
      const got = this.table.take(n);
      this.rows = { at: got.at, n };
      if (got.grown) this.uniforms.tMat.value = this.table.texture;
    }
    this.book.want('building', b.finishes.map(surfaceOf).filter((s): s is string => !!s));
    this.writeBuilding();
    this.chunks = b.chunks.map((c) => {
      const g = new THREE.BufferGeometry();
      const m = c.mesh;
      if (this.rows!.at) for (let i = 0; i < m.part.length; i += 4) m.part[i] = m.part[i]! + this.rows!.at;
      g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
      g.setAttribute('aPart', new THREE.BufferAttribute(m.part, 4));
      g.setIndex(new THREE.BufferAttribute(m.position.length / 3 < 65536 ? Uint16Array.from(m.index) : m.index, 1));
      g.computeBoundingSphere();
      if (g.boundingSphere) g.boundingSphere.radius += 1.5; // open doors
      const veil = c.kind === 'glass' || c.kind === 'water';
      const mesh = new THREE.Mesh(g, veil ? this.materials.buildingVeil : this.materials.building);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = c.kind === 'water' ? 4 : veil ? 5 : 0;
      this.house.add(mesh);
      return { kind: c.kind, level: c.level, mesh };
    });
    const cuts = b.cuts.length + 1;
    const lines = Math.ceil(cuts / 256);
    const before = this.cuts;
    this.cuts = new Float32Array(256 * lines * 4).fill(1e4);
    this.cuts.set(before.subarray(0, Math.min(before.length, this.cuts.length)));
    this.cutTarget = new Float32Array(cuts).fill(1e4);
    this.cutTexture.dispose();
    this.cutTexture = this.floats(this.cuts, 256, lines);
    this.uniforms.tCuts.value = this.cutTexture;
    this.leafTexture.dispose();
    this.leafTexture = this.floats(new Float32Array(Math.max(1, b.leaves.length) * 8), 2, Math.max(1, b.leaves.length));
    this.uniforms.tLeaves.value = this.leafTexture;
    this.writeLeaves();
    this.around.plot(doc.plot.w, doc.plot.d);
    this.showChunks();
    this.aim();
    this.houseKey = '';
  }

  private writeBuilding(): void {
    this.building?.finishes.forEach((f, i) => {
      const s = surfaceOf(f);
      this.table.set(this.rows!.at + i, f, s ? this.book.page(s) : -1);
    });
  }

  private writeLeaves(): void {
    const d = this.leafTexture.image.data as unknown as Float32Array;
    this.building!.leaves.forEach((l, i) => {
      const k = this.leafOpen.get(l.opening) ?? 0;
      const e = k * k * (3 - 2 * k);
      d.set([l.x, l.z, l.turn * e, 0, l.dx * e, l.dy * e, l.dz * e, 0], i * 8);
    });
    this.leafTexture.needsUpdate = true;
  }

  private showChunks(): void {
    const top = this.view.level;
    for (const c of this.chunks) {
      const lifted = top !== null && (c.level > top || (c.level === top && (c.kind === 'cover' || c.kind === 'roof')));
      c.mesh.visible = c.kind === 'ground' || c.kind === 'water' || !lifted;
    }
  }

  private place(): void {
    const doc = this.doc!;
    const b = this.building!;
    const cutOf = new Map(b.cuts.map((c, i) => [c.id, i + 1]));
    const top = this.view.level;
    this.field.set(doc.items.map((item): Placed => {
      const plan = b.plans[item.l]!;
      const piece = PIECES[item.k]!;
      const r = roomAt(plan, item.x, item.z);
      let cut = 0;
      if (piece.place === 'wall') {
        const w = wallNear(plan, item.x, item.z, 0.6);
        if (w) cut = cutOf.get(w.side.wall.id) ?? 0;
      }
      let no = r?.no ?? 0;
      if (!no && piece.place === 'wall') no = plan.rooms[wallNear(plan, item.x, item.z, 0.6)?.side.room ?? -1]?.no ?? 0;
      return { item, floor: item.l === 0 && !r ? outsideFloor(doc, item.x, item.z) : elevation(doc, item.l), room: no, cut, hidden: this.hiddenItems.has(item.id) || (top !== null && (item.l > top || (piece.place === 'ceiling' && item.l === top && this.view.walls !== 'up'))), mark: this.marks.get(item.id) ?? 0 };
    }));
    this.shadowOld = true;
  }

  // ---- light ------------------------------------------------------------------------------------------------------------

  /** Compares what the light depends on and wakes only what is needed. */
  private relight(): void {
    const doc = this.doc!;
    const plans = this.building!.plans;
    const solid = doc.items.filter((i) => PIECES[i.k]!.place === 'floor' || PIECES[i.k]!.place === 'any').map((i) => [i.k, i.l, i.x, i.y, i.z, i.r, i.s, i.m]);
    const house = JSON.stringify([doc.walls, doc.openings, doc.rooms, doc.areas, doc.stairs, doc.roofs, doc.levels, doc.shell, doc.base, doc.plot.f, [...this.opened].sort(), solid]);
    const lamps = lampsOf(doc, plans, isOn);
    const light = JSON.stringify(lamps);
    if (house === this.houseKey && light === this.lightKey) return;
    if (house !== this.houseKey) {
      const v = voxelize(doc, plans, (id) => this.opened.has(id));
      this.voxels = v;
      const p = layProbes(doc, plans, v, this.tune.fine);
      const same = !!this.probes && this.probes.height === p.height && this.probes.grids.length === p.grids.length && this.probes.grids.every((g, i) => g.x === p.grids[i]!.x && g.y === p.grids[i]!.y && g.origin.every((o, k) => Math.abs(o - p.grids[i]!.origin[k]!) < 0.4));
      this.probes = p;
      this.gi.setHouse(v, p);
      this.gi.wake(!same);
      this.shadowOld = true;
    } else this.gi.wake(false);
    this.houseKey = house;
    this.lightKey = light;
    const t = roomTable(doc, plans, this.probes!, lamps);
    this.roomsTexture?.dispose();
    this.roomsTexture = this.floats(t.data, ROOM_TEXELS, t.rows);
    this.uniforms.tRooms.value = this.roomsTexture;
  }

  private setSun(now: Date): void {
    const e = this.doc!.env;
    const minute = e.hour < 0 ? now.getHours() * 60 + now.getMinutes() : 0;
    if (e.hour === this.env.hour && e.sky === this.env.sky && e.north === this.env.north && minute === this.env.minute) return;
    this.env = { hour: e.hour, sky: e.sky, north: e.north, minute };
    const d = daylight(e, now);
    this.daylight = d;
    const u = this.uniforms;
    u.uSunDir.value.set(...d.dir);
    u.uSunColor.value.set(...d.sun);
    u.uZenith.value.set(...d.zenith);
    u.uHorizon.value.set(...d.horizon);
    u.uGround.value.set(...d.ground);
    u.uGlow.value.set(...d.glow);
    u.uNight.value = d.night;
    this.aim();
    this.gi.wake(false);
    this.touch();
  }

  /** Points the sun's camera at the plot. */
  private aim(): void {
    const doc = this.doc;
    if (!doc) return;
    const cam = this.shadowCamera;
    const dir = this.uniforms.uSunDir.value;
    cam.position.copy(dir).multiplyScalar(80);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const view = new THREE.Matrix4().copy(cam.matrixWorld).invert();
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    const top = elevation(doc, doc.levels.length - 1) + doc.levels[doc.levels.length - 1]! + 3.5;
    const w = Math.min(doc.plot.w / 2, 26);
    const d = Math.min(doc.plot.d / 2, 26);
    for (const x of [-w, w]) for (const z of [-d, d]) for (const y of [-1.4, top]) box.expandByPoint(v.set(x, y, z).applyMatrix4(view));
    const side = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
    const cx = (box.min.x + box.max.x) / 2;
    const cy = (box.min.y + box.max.y) / 2;
    cam.left = cx - side / 2;
    cam.right = cx + side / 2;
    cam.bottom = cy - side / 2;
    cam.top = cy + side / 2;
    cam.near = -box.max.z - 2;
    cam.far = -box.min.z + 2;
    cam.updateProjectionMatrix();
    this.uniforms.uShadow.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(view);
    this.uniforms.uShadowInfo.value.set(this.tune.shadow, side / this.tune.shadow, cam.far - cam.near, 1);
    this.shadowOld = true;
  }

  private drawShadow(): void {
    const r = this.renderer;
    const seen = this.chunks.map((c) => c.mesh.visible);
    for (const c of this.chunks) {
      const veil = c.kind === 'glass' || c.kind === 'water';
      c.mesh.visible = !veil;
      if (!veil) c.mesh.material = this.materials.buildingDepth;
    }
    this.field.sort(null, this.camera.position, 1, 1);
    this.field.depthMode(true);
    this.shadowScene.add(this.house, this.field.group);
    const clear = r.getClearColor(new THREE.Color());
    const alpha = r.getClearAlpha();
    const auto = r.autoClear;
    r.autoClear = true;
    r.setClearColor(0xffffff, 1);
    r.setRenderTarget(this.shadowTarget);
    r.render(this.shadowScene, this.shadowCamera);
    r.setRenderTarget(null);
    r.setClearColor(clear, alpha);
    r.autoClear = auto;
    this.field.depthMode(false);
    this.scene.add(this.house, this.field.group);
    this.chunks.forEach((c, i) => {
      if (c.kind !== 'glass' && c.kind !== 'water') c.mesh.material = this.materials.building;
      c.mesh.visible = seen[i]!;
    });
    this.shadowOld = false;
  }

  // ---- moving parts -------------------------------------------------------------------------------------------------------

  private animate(dt: number): boolean {
    let moves = false;
    const b = this.building!;
    // doors
    const ids = new Set(b.leaves.map((l) => l.opening));
    let leaves = false;
    for (const id of ids) {
      const now = this.leafOpen.get(id) ?? 0;
      const want = this.opened.has(id) ? 1 : 0;
      if (now === want) continue;
      this.leafOpen.set(id, want > now ? Math.min(want, now + dt * 1.7) : Math.max(want, now - dt * 1.7));
      leaves = true;
    }
    if (leaves) {
      this.writeLeaves();
      this.shadowOld = true;
      moves = true;
    }
    // walls that stand in the way sink down
    const v = this.view;
    const eye = this.camera.position;
    const look = new THREE.Vector3();
    this.camera.getWorldDirection(look);
    let cuts = false;
    b.cuts.forEach((c, i) => {
      let low = false;
      if (v.level !== null && c.level === v.level && v.walls !== 'up') {
        if (v.walls === 'down') low = true;
        else {
          // walls whose inner side looks away from the eye
          const n = c.out;
          const facing = n ? n[0] * (eye.x - c.mid[0]) + n[1] * (eye.z - c.mid[1]) > 0.5 : false;
          const across = Math.abs(-c.dir[1] * look.x + c.dir[0] * look.z);
          low = n ? facing && (n[0] * -look.x + n[1] * -look.z > 0.08 || look.y < -0.93) : across > 0.35 && look.y > -0.93;
        }
      }
      const want = low ? c.elev + LOW_WALL : c.elev + c.height + 0.3;
      const o = (i + 1) * 4;
      let now = this.cuts[o]!;
      if (now > c.elev + c.height + 0.3 || now < c.elev) now = low ? c.elev + c.height : want;
      if (Math.abs(now - want) > 1e-3) {
        const s = dt * 7;
        now = Math.abs(want - now) < 0.02 ? want : now + (want - now) * Math.min(1, s);
        moves = true;
      }
      if (this.cuts[o] !== now) {
        this.cuts[o] = now;
        cuts = true;
      }
    });
    if (cuts) this.cutTexture.needsUpdate = true;
    return moves;
  }

  /** Skips the opening animations (previews, first picture). */
  finishMoves(): void {
    if (!this.building) return;
    for (const l of this.building.leaves) this.leafOpen.set(l.opening, this.opened.has(l.opening) ? 1 : 0);
    this.writeLeaves();
    for (let i = 0; i < 40; i++) this.animate(0.1);
    this.shadowOld = true;
  }

  /** True while files are still on their way or the light has not settled. */
  busy(): boolean {
    return this.field.loading > 0 || !this.book.idle() || !this.gi.settled();
  }
  progress(): number {
    const files = this.field.loading ? 0.3 : this.book.idle() ? 1 : 0.7;
    return Math.min(files, 0.4 + 0.6 * this.gi.done());
  }

  /** Draws one picture when there is something new to see; false = the last one is still right. */
  render(f: FrameInfo): boolean {
    if (!this.doc || !this.building) return false;
    const r = this.renderer;
    const u = this.uniforms;
    if (f.width !== this.w || f.height !== this.h) {
      this.w = f.width;
      this.h = f.height;
      this.post?.resize(f.width, f.height);
      this.touch();
    }
    this.setSun(new Date());
    const moves = this.animate(f.dt);
    const cam = this.camera;
    cam.aspect = f.width / f.height;
    cam.clearViewOffset();
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.book.step(r)) {
      u.tColor.value = this.book.color();
      u.tDetail.value = this.book.detail();
      this.writeBuilding();
      this.field.rewrite();
      this.touch();
    } else if (u.tColor.value !== this.book.color()) {
      u.tColor.value = this.book.color();
      u.tDetail.value = this.book.detail();
      this.writeBuilding();
      this.field.rewrite();
    }
    const lively = this.field.lively() || this.chunks.some((c) => c.kind === 'water');
    if (moves || f.moving || !vp.equals(this.lastCamera)) this.touch();
    if (this.shadowOld) {
      this.drawShadow();
      this.touch();
    }
    const settling = !this.gi.settled();
    if (settling) this.gi.step(r);
    const most = this.post ? this.tune.still : 0;
    if (!this.dirty && !settling && this.still >= most) {
      if (!lively) return false;
      // only water, a fire or leaves move: half the pictures are enough, each mixed into the ones before
      this.rest = !this.rest;
      if (this.rest) return false;
    }

    u.uClock.value = (f.now / 1000) % 3600;
    u.uTime2.value = (this.turn * 0.618034) % 1;
    u.uEye.value.copy(cam.position);
    u.tGi.value = this.gi.texture();
    u.uLastOn.value = this.post && this.lastDrawn ? 1 : 0;
    if (this.post) u.tLast.value = this.post.last();
    u.uLastView.value.copy(this.lastView);
    this.frustum.setFromProjectionMatrix(vp);
    this.field.sort(this.frustum.planes, cam.position, this.tune.reach, Math.max(0.6, 50 / cam.fov));
    // a still picture is drawn again and again, each time moved by a part of a pixel
    this.turn = this.still === 0 ? 0 : (this.turn + 1) % 1024;
    if (this.still > 0) {
      const jx = ((0.5 + this.turn * 0.7548776662466927) % 1) - 0.5;
      const jy = ((0.5 + this.turn * 0.5698402909980532) % 1) - 0.5;
      cam.setViewOffset(f.width, f.height, jx, jy, f.width, f.height);
      cam.updateProjectionMatrix();
    }
    const exposure = this.daylight.exposure * this.exposure;
    u.uDirect.value = this.post ? 0 : exposure;
    r.setRenderTarget(this.post ? this.post.scene : (f.to ?? null));
    r.autoClear = true;
    r.setClearColor(0x000000, 0);
    r.render(this.scene, cam);
    if (this.post) {
      this.post.finish({ camera: cam, exposure, still: Math.min(this.still, settling || lively ? 6 : 64), glow: 0.05 + 0.08 * this.daylight.night, warm: 1, dt: f.dt, to: f.to ?? null });
      this.lastDrawn = true;
    }
    cam.clearViewOffset();
    this.lastView.copy(vp);
    this.lastCamera.copy(vp);
    this.dirty = false;
    this.still = Math.min(this.still + 1, most + 1);
    return true;
  }
  private lastDrawn = false;
  private rest = false;
  private turn = 0;

  dispose(): void {
    for (const c of this.chunks) c.mesh.geometry.dispose();
    this.field.dispose();
    this.materials.dispose();
    this.book.dispose();
    this.table.dispose();
    this.gi.dispose();
    this.post?.dispose();
    this.around.dispose();
    this.shadowTarget.dispose();
    this.roomsTexture?.dispose();
    this.cutTexture.dispose();
    this.leafTexture.dispose();
  }
}
