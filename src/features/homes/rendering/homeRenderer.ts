import * as THREE from 'three';

import { isOn, PIECES } from '../engine/catalog.ts';
import { elevation, type HomeDoc, type Id } from '../engine/types.ts';
import { outsideFloor } from '../engine/ground.ts';
import { plansOf, roomAt, type Plan } from '../engine/plan.ts';
import { daylight, type Daylight } from '../engine/sun.ts';
import { wallNear } from '../engine/snap.ts';
import { showingAll } from '../../../core/gl/warm.ts';
import { BuildMemory, buildSteps, type Building, type Chunk, type ChunkKind } from '../geometry/building.ts';
import { Job, type Steps } from '../geometry/steps.ts';

import type { HomeAssets } from './assets.ts';
import { FinishTable, surfaceOf } from './finishTable.ts';
import { ItemField, type Placed } from './items.ts';
import { HOME_LEVELS, type HomeLevel } from './levels.ts';
import { createLightField, type LightField } from './light/gi.ts';
import { lampsOf, probeSteps, ROOM_TEXELS, roomTable, type Probes } from './light/probes.ts';
import { PANE, SHELL, voxelAt, voxelSteps, type Voxels } from './light/voxels.ts';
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
  /** Share (0..1) of each side of the picture that is really drawn, stretched to the whole: how a slow phone keeps up while something moves. */
  share?: number;
  /** The phone is out of breath: leave out what is missed least. */
  spare?: boolean;
  /** ms for long work (walls built anew, light laid out) in this picture; more behind a loading screen. */
  work?: number;
  /** Nothing is seen yet: no picture is drawn, everything goes into getting ready. */
  hidden?: boolean;
  to?: THREE.WebGLRenderTarget | null;
}
/** Long work in one picture, ms. */
const WORK_MS = 5;
/** Rounds of light and pages of surfaces per call while nothing is seen. */
const HIDDEN_ROUNDS = 3;

const LOW_WALL = 0.28;
const PLAIN: HomeView = { level: null, walls: 'up' };
/** One mesh of the building on the graphics chip. */
interface Shown {
  chunk: Chunk;
  kind: ChunkKind;
  level: number;
  mesh: THREE.Mesh;
  /** The lines of the finishes it uses. */
  rows: number[];
  /** Whole, or in two parts: what stands, and the walls that may be cut down. */
  solid: THREE.Material;
  cut: THREE.Material[] | null;
}
const veiled = (k: ChunkKind) => k === 'glass' || k === 'water';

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
  readonly level: HomeLevel;
  private readonly table = new FinishTable();
  private readonly book: SurfaceBook;
  private readonly materials: HomeMaterials;
  private readonly gi: LightField;
  private readonly post: Post;
  private readonly around: ReturnType<typeof createSurroundings>;
  private readonly house = new THREE.Group();
  private readonly shadowScene = new THREE.Scene();
  private readonly shadowCamera = new THREE.OrthographicCamera();
  private readonly shadowTarget: THREE.WebGLRenderTarget;
  private doc: HomeDoc | null = null;
  private planList: Plan[] = [];
  /** The document is being changed by a finger right now: only what the eye follows is brought up to date. */
  private live = false;
  private readonly memory = new BuildMemory();
  private readonly making = new Job();
  private readonly lighting = new Job();
  private spots = new Map<Id, { plan: Plan; at: Placed }>();
  /** What of the furniture stands in the way of light, as it is laid out now. */
  private lightOld = false;
  private lampKey = '';
  private tableRows = 1;
  private view: HomeView = PLAIN;
  private chunks: Shown[] = [];
  private leafIds: Id[] = [];
  private rows: { at: number; n: number } | null = null;
  private cuts = new Float32Array(4);
  private cutTexture: THREE.DataTexture;
  private leafTexture: THREE.DataTexture;
  private leafOpen = new Map<Id, number>();
  private opened = new Set<Id>();
  private marks = new Map<Id, number>();
  private hiddenItems = new Set<Id>();
  private roomsTexture: THREE.DataTexture | null = null;
  private probes: Probes | null = null;
  private voxels: Voxels | null = null;
  private houseDeps: readonly unknown[] = [];
  private shadowOld = true;
  private shadowAt = -1e9;
  /** Pictures since the last part of a round of light, and rounds since the last picture that showed them. */
  private pause = 0;
  private rounds = 0;
  private touchedAt = 0;
  private drawnAt = 0;
  private partOf = 1;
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
    this.level = HOME_LEVELS[quality];
    const u = this.uniforms;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the last pass does its own conversion
    this.w = width;
    this.h = height;
    this.post = createPost(renderer, width, height, quality);
    this.gi = createLightField(renderer, { uSunDir: u.uSunDir, uSunColor: u.uSunColor, uZenith: u.uZenith, uHorizon: u.uHorizon, uGround: u.uGround, uGlow: u.uGlow, tRooms: u.tRooms }, this.level);
    u.uGiSize.value = this.gi.size;
    this.materials = createMaterials(u, quality, this.gi.eight);
    const wake = () => this.touch();
    this.book = createSurfaceBook(assets, this.level.color, this.level.detail, this.level.slant, wake);
    u.tMat.value = this.table.texture;
    this.field = new ItemField(assets, this.materials, this.table, this.book, () => {
      this.shadowOld = true;
      this.touch();
    }, () => (u.tMat.value = this.table.texture));
    this.cutTexture = this.floats(this.cuts, 1, 1);
    this.leafTexture = this.floats(new Float32Array(8), 2, 1);
    u.tCuts.value = this.cutTexture;
    u.tLeaves.value = this.leafTexture;
    this.shadowTarget = new THREE.WebGLRenderTarget(this.level.shadow, this.level.shadow, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
    u.tShadow.value = this.shadowTarget.texture;
    this.around = createSurroundings(u, quality);
    this.scene.add(this.around.group, this.house, this.field.group, this.guests);
    this.house.matrixWorldAutoUpdate = this.field.group.matrixWorldAutoUpdate = false; // nothing in them has a place of its own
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

  /**
   * `live`: a finger is changing the home right now. Pieces and walls follow at once, the light, which is long work, comes when it is let go. Give the same
   * document with `live` false at the end.
   */
  setDoc(doc: HomeDoc, plans?: Plan[], live = false): void {
    if (live !== this.live) {
      this.live = live;
      this.touch();
    }
    const old = this.doc;
    if (doc === old) return;
    this.doc = doc;
    const shape = !old || old.walls !== doc.walls || old.openings !== doc.openings || old.rooms !== doc.rooms || old.areas !== doc.areas || old.stairs !== doc.stairs || old.roofs !== doc.roofs || old.levels !== doc.levels || old.shell !== doc.shell || old.plot !== doc.plot || old.base !== doc.base;
    if (shape) {
      this.planList = plans ?? plansOf(doc);
      this.making.order(() => this.build());
    }
    if (shape || old?.items !== doc.items) {
      this.place();
      this.lamps();
    }
    this.lightOld = true;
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
    return this.planList;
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
    this.lightOld = true;
    this.touch();
  }

  /** Marks pieces: 1 = selected, 2 = just placed. */
  setMarks(m: ReadonlyMap<Id, number>): void {
    if (m.size === this.marks.size && [...m].every(([k, v]) => this.marks.get(k) === v)) return;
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

  /** Builds what differs in steps and then puts all of it in place at once. */
  private *build(): Steps<void> {
    const doc = this.doc!;
    const b = yield* buildSteps(doc, this.planList, this.memory);
    // the finishes of the building get lines of their own in the table; the meshes count from zero
    const n = Math.max(32, Math.ceil(b.finishes.length / 32) * 32);
    if (!this.rows || this.rows.n < n) {
      if (this.rows) this.table.release(this.rows.at, this.rows.n);
      const got = this.table.take(n);
      this.rows = { at: got.at, n };
      this.uniforms.uRows.value = got.at;
      if (got.grown) this.uniforms.tMat.value = this.table.texture;
    }
    const had = new Map(this.chunks.map((c) => [c.chunk, c]));
    const next: Shown[] = [];
    for (const c of b.chunks) {
      const same = had.get(c);
      if (!same) yield;
      next.push(same ?? this.chunk(c));
      had.delete(c);
    }
    this.building = b;
    this.chunks = next;
    for (const c of had.values()) {
      this.house.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    for (const c of next) if (!c.mesh.parent) this.house.add(c.mesh);
    this.leafIds = [...new Set(b.leaves.map((l) => l.opening))];
    const used = new Set(next.flatMap((c) => c.rows));
    this.book.want('building', b.finishes.flatMap((f, i) => (used.has(i) ? (surfaceOf(f) ?? []) : [])));
    this.writeBuilding();
    const cuts = b.cuts.length + 1;
    const lines = Math.ceil(cuts / 256);
    if (this.cuts.length !== 256 * lines * 4) {
      const before = this.cuts;
      this.cuts = new Float32Array(256 * lines * 4).fill(1e4);
      this.cuts.set(before.subarray(0, Math.min(before.length, this.cuts.length)));
      this.cutTexture.dispose();
      this.cutTexture = this.floats(this.cuts, 256, lines);
      this.uniforms.tCuts.value = this.cutTexture;
    }
    if (this.leafTexture.image.height !== Math.max(1, b.leaves.length)) {
      this.leafTexture.dispose();
      this.leafTexture = this.floats(new Float32Array(Math.max(1, b.leaves.length) * 8), 2, Math.max(1, b.leaves.length));
      this.uniforms.tLeaves.value = this.leafTexture;
    }
    this.writeLeaves();
    this.around.plot(doc.plot.w, doc.plot.d);
    this.showChunks();
    this.aim();
    this.place();
    this.lamps();
    this.touch();
  }

  /** Sends one mesh of the building to the graphics chip: first what always stands, then the triangles of walls that may be cut down. */
  private chunk(c: Chunk): Shown {
    const m = c.mesh;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
    g.setAttribute('aPart', new THREE.BufferAttribute(m.part, 4));
    const n = m.index.length;
    const index = m.position.length / 3 < 65536 ? new Uint16Array(n) : new Uint32Array(n);
    let front = 0;
    let back = n;
    for (let i = 0; i < n; i += 3) {
      const at = m.part[m.index[i]! * 4 + 2]! > 0 ? (back -= 3) : (front += 3) - 3;
      index[at] = m.index[i]!;
      index[at + 1] = m.index[i + 1]!;
      index[at + 2] = m.index[i + 2]!;
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.addGroup(0, front, 0);
    g.addGroup(front, n - front, 1);
    g.computeBoundingSphere();
    if (g.boundingSphere) g.boundingSphere.radius += 1.5; // open doors
    const veil = veiled(c.kind);
    const solid = veil ? this.materials.buildingVeil : this.materials.building;
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(g, solid);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = c.kind === 'water' ? 4 : veil ? 5 : 0;
    const rows: number[] = [];
    for (let i = 0, last = -1; i < m.part.length; i += 4) {
      const r = m.part[i]!;
      if (r !== last && !rows.includes(r)) rows.push(r);
      last = r;
    }
    return { chunk: c, kind: c.kind, level: c.level, mesh, rows, solid, cut: veil || front === n ? null : [this.materials.building, this.materials.buildingCut] };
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

  /** Where every piece stands: worked out again only for those that changed, or when the walls did. */
  private place(): void {
    const doc = this.doc!;
    const cutOf = new Map(this.building?.cuts.map((c, i) => [c.id, i + 1]));
    const top = this.view.level;
    const next = new Map<Id, { plan: Plan; at: Placed }>();
    const list = doc.items.map((item): Placed => {
      const plan = this.planList[item.l]!;
      const piece = PIECES[item.k]!;
      const was = this.spots.get(item.id);
      const hidden = this.hiddenItems.has(item.id) || (top !== null && (item.l > top || (piece.place === 'ceiling' && item.l === top && this.view.walls !== 'up')));
      const mark = this.marks.get(item.id) ?? 0;
      let at: Placed;
      if (was && was.plan === plan && was.at.item === item && this.spotsOf === this.building) at = was.at.hidden === hidden && was.at.mark === mark ? was.at : { ...was.at, hidden, mark };
      else {
        const r = roomAt(plan, item.x, item.z);
        let cut = 0;
        let no = r?.no ?? 0;
        if (piece.place === 'wall') {
          const w = wallNear(plan, item.x, item.z, 0.6);
          if (w) cut = cutOf.get(w.side.wall.id) ?? 0;
          if (!no) no = plan.rooms[w?.side.room ?? -1]?.no ?? 0;
        }
        at = { item, floor: item.l === 0 && !r ? outsideFloor(doc, item.x, item.z) : elevation(doc, item.l), room: no < this.tableRows ? no : 0, cut, hidden, mark };
      }
      next.set(item.id, { plan, at });
      return at;
    });
    this.spots = next;
    this.spotsOf = this.building;
    if (this.field.set(list)) this.shadowOld = true;
  }
  /** The building the places were worked out for. */
  private spotsOf: Building | null = null;

  // ---- light ------------------------------------------------------------------------------------------------------------

  /** What the light of the house comes from: compared piece by piece, in the order of the document. */
  private lightDeps(): unknown[] {
    const d = this.doc!;
    const deps: unknown[] = [d.walls, d.openings, d.rooms, d.areas, d.stairs, d.roofs, d.levels, d.shell, d.base, d.plot.f, [...this.opened].sort().join()];
    for (const i of d.items) {
      const at = PIECES[i.k]!.place;
      if (at === 'floor' || at === 'any') deps.push(i.k, i.l, i.x, i.y, i.z, i.r, i.s, i.m);
    }
    return deps;
  }

  /** The house as cubes, the points where light is kept, the table of rooms: long work, in steps. */
  private *layLight(): Steps<void> {
    const doc = this.doc!;
    const plans = this.planList;
    const deps = this.lightDeps();
    const opened = this.opened;
    const v = yield* voxelSteps(doc, plans, (id) => opened.has(id));
    const p = yield* probeSteps(doc, plans, v, this.level.fine);
    yield;
    const same = !!this.probes && this.probes.height === p.height && this.probes.grids.length === p.grids.length && this.probes.grids.every((g, i) => g.x === p.grids[i]!.x && g.y === p.grids[i]!.y && g.origin.every((o, k) => Math.abs(o - p.grids[i]!.origin[k]!) < 0.4));
    this.voxels = v;
    this.probes = p;
    this.gi.setHouse(v, p);
    this.gi.wake(!same);
    this.houseDeps = deps;
    this.lampKey = '';
    this.lamps();
    this.spotsOf = null;
    this.place(); // a new room has its line in the table now
    this.touch();
  }

  /** Lamps, and the colours of the rooms: quick, so a lamp that is carried around shines from where it is. */
  private lamps(): void {
    if (!this.probes) return;
    const doc = this.doc!;
    const list = lampsOf(doc, this.planList, isOn);
    const key = `${JSON.stringify(list)}${this.planList.reduce((n, p) => n + p.rooms.length, 0)}`;
    if (key === this.lampKey) return;
    this.lampKey = key;
    const t = roomTable(doc, this.planList, this.probes, list, this.level.lamps);
    if (this.roomsTexture && t.rows === this.tableRows) {
      (this.roomsTexture.image.data as unknown as Float32Array).set(t.data);
      this.roomsTexture.needsUpdate = true;
    } else {
      this.roomsTexture?.dispose();
      this.roomsTexture = this.floats(t.data, ROOM_TEXELS, t.rows);
      this.uniforms.tRooms.value = this.roomsTexture;
      this.tableRows = t.rows;
    }
    this.gi.wake(false);
    this.touch();
  }

  /** Looks once after every change whether the light has to be laid out again. */
  private relight(): void {
    if (!this.lightOld || this.live || this.making.busy) return;
    this.lightOld = false;
    const deps = this.lightDeps();
    if (deps.length === this.houseDeps.length && deps.every((d, i) => d === this.houseDeps[i] || (typeof d === 'object' && typeof this.houseDeps[i] === 'object' && JSON.stringify(d) === JSON.stringify(this.houseDeps[i])))) return this.lighting.drop();
    this.lighting.drop();
    this.lighting.order(() => this.layLight());
  }

  /** Long work for `ms`: first the walls, then their light. */
  private work(ms: number): void {
    if (this.making.busy) {
      this.making.step(ms);
      if (this.making.busy) return;
    }
    this.relight();
    if (this.lighting.busy && !this.live) this.lighting.step(ms);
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
    this.uniforms.uShadowInfo.value.set(this.level.shadow, side / this.level.shadow, cam.far - cam.near, 1);
    this.shadowOld = true;
  }

  private drawShadow(): void {
    const r = this.renderer;
    const seen = this.chunks.map((c) => ({ visible: c.mesh.visible, material: c.mesh.material }));
    for (const c of this.chunks) {
      c.mesh.visible = !veiled(c.kind);
      if (c.mesh.visible) c.mesh.material = this.materials.buildingDepth;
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
      c.mesh.material = seen[i]!.material;
      c.mesh.visible = seen[i]!.visible;
    });
    this.shadowOld = false;
  }

  // ---- moving parts -------------------------------------------------------------------------------------------------------

  private animate(dt: number): boolean {
    let moves = false;
    const b = this.building!;
    // doors
    let leaves = false;
    for (const id of this.leafIds) {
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
    const look = this.look;
    this.camera.getWorldDirection(look);
    let cuts = false;
    let lowest: number | null = null;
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
      if (now < c.elev + c.height) lowest = c.level;
    });
    if (cuts) this.cutTexture.needsUpdate = true;
    // looking whether a point is above the cut costs a phone more than drawing it: only the storey with walls that are down does it
    for (const c of this.chunks) c.mesh.material = c.cut && lowest !== null && c.level === lowest ? c.cut : c.solid;
    this.swinging = leaves;
    return moves;
  }
  private readonly look = new THREE.Vector3();
  private swinging = false;

  /** Skips the opening animations (previews, first picture). */
  finishMoves(): void {
    if (!this.doc) return;
    while (this.making.busy) this.making.step(Infinity);
    this.live = false;
    this.lightOld ||= this.lighting.busy;
    this.relight();
    while (this.lighting.busy) this.lighting.step(Infinity);
    if (!this.building) return;
    for (const l of this.building.leaves) this.leafOpen.set(l.opening, this.opened.has(l.opening) ? 1 : 0);
    this.writeLeaves();
    for (let i = 0; i < 40; i++) this.animate(0.1);
    this.shadowOld = true;
  }

  /** True while files are still on their way or the light has not settled. */
  busy(): boolean {
    return this.working() || this.field.loading > 0 || !this.book.idle() || !this.gi.settled();
  }
  /** Walls or their light are still being worked out. */
  private working(): boolean {
    return !this.probes || this.making.busy || this.lighting.busy || this.lightOld;
  }
  progress(): number {
    if (!this.probes) return this.building ? 0.2 : 0.05;
    const files = this.field.loading ? 0.3 : this.book.idle() ? 1 : 0.7;
    return Math.min(files, 0.4 + 0.6 * this.gi.done());
  }

  /** Makes every shader a home may need, now, behind the loading picture. `draw` draws one whole picture. */
  warm(draw: () => void): void {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    g.setAttribute('aData', new THREE.BufferAttribute(new Float32Array(12), 4));
    g.setAttribute('iInfo', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    g.setAttribute('iCut', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    const m = this.materials;
    const samples = new THREE.Group();
    for (const k of [...m.kinds(), m.item, m.itemVeil, m.itemDepth]) samples.add(new THREE.InstancedMesh(g, k, 1));
    this.scene.add(samples);
    const cut = this.chunks.find((c) => c.cut);
    const was = cut?.mesh.material;
    try {
      showingAll(samples, () => {
        if (cut) cut.mesh.material = cut.cut!;
        this.renderer.setRenderTarget(this.post.scene);
        this.renderer.render(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
        draw();
      });
    } finally {
      if (cut) cut.mesh.material = was!;
      this.scene.remove(samples);
      g.dispose();
      this.touch();
    }
  }

  /** Colours are written as the screen shows them: there is no light left to work with afterwards. */
  get plain(): boolean {
    return this.post.plain;
  }

  /** The part of the picture the last frame drew, in pixels: for lines that keep their width. */
  get drawn(): { w: number; h: number; share: number } {
    return { w: this.w * this.partOf, h: this.h * this.partOf, share: this.partOf };
  }

  /** Draws one picture when there is something new to see; false = the last one is still right. */
  render(f: FrameInfo): boolean {
    if (!this.doc) return false;
    this.work(f.work ?? WORK_MS);
    if (!this.building || !this.probes) return false;
    const r = this.renderer;
    const u = this.uniforms;
    const { level, post } = this;
    if (f.width !== this.w || f.height !== this.h) {
      this.w = f.width;
      this.h = f.height;
      post.resize(f.width, f.height);
      this.touch();
    }
    const share = f.share ?? 1;
    if (share !== this.partOf) {
      this.partOf = share;
      post.use(share);
      this.touch();
    }
    this.setSun(new Date());
    const cam = this.camera;
    const aspect = f.width / f.height;
    cam.aspect = aspect;
    cam.clearViewOffset();
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const moves = this.animate(f.dt);
    const vp = this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    let page = this.book.step(r);
    if (f.hidden) for (let i = 1; i < HIDDEN_ROUNDS; i++) page = this.book.step(r) || page;
    if (page || u.tColor.value !== this.book.color()) {
      u.tColor.value = this.book.color();
      u.tDetail.value = this.book.detail();
      this.writeBuilding();
      this.field.rewrite();
      this.touch();
    }
    if (f.hidden) {
      for (let i = 0; i < HIDDEN_ROUNDS && !this.gi.settled(); i++) this.gi.step(r, 1);
      this.touch();
      return false;
    }
    const seen = vp.equals(this.lastCamera);
    if (moves || f.moving || !seen) this.touch();
    // shadows of what a finger carries or a door that swings come a few times a second, and once more when it rests
    if (this.shadowOld && (!(this.live || this.swinging) || f.now - this.shadowAt >= level.shadowGap || f.now < this.shadowAt)) {
      this.drawShadow();
      this.shadowAt = f.now;
      this.touch();
    }
    if (this.dirty) this.touchedAt = f.now;
    const settling = !this.gi.settled();
    if (settling && ++this.pause >= (this.dirty ? level.giEvery : 1)) {
      this.pause = 0;
      if (this.gi.step(r, this.dirty ? level.slices * (f.spare ? 2 : 1) : 1)) this.rounds++;
    }
    const most = level.still;
    if (!this.dirty && this.still >= most) {
      // light that settles is seen well enough in every third round; water, a fire or a film move on for a while at their own beat
      const lit = this.rounds >= (settling ? 3 : 1);
      const beat = this.field.lively() || this.water ? level.beat : 0;
      const lively = beat > 0 && !f.spare && f.now - this.touchedAt < level.live && f.now - this.drawnAt >= beat - 4;
      if (!lit && !lively) return false;
    }
    this.rounds = 0;
    this.drawnAt = f.now;

    u.uClock.value = (f.now / 1000) % 3600;
    u.uTime2.value = (this.turn * 0.618034) % 1;
    u.uEye.value.copy(cam.position);
    u.tGi.value = this.gi.texture();
    u.uLastOn.value = this.lastDrawn && !post.plain ? 1 : 0;
    u.tLast.value = post.last();
    u.uLastView.value.copy(this.lastView);
    u.tEye.value = post.eye();
    this.frustum.setFromProjectionMatrix(vp);
    this.field.sort(this.frustum.planes, cam.position, level.reach, Math.max(0.6, 50 / cam.fov), !seen);
    // a still picture is drawn again and again, each time moved by a part of a pixel
    this.turn = this.still === 0 || post.plain ? 0 : (this.turn + 1) % 1024;
    if (this.turn > 0) {
      const jx = ((0.5 + this.turn * 0.7548776662466927) % 1) - 0.5;
      const jy = ((0.5 + this.turn * 0.5698402909980532) % 1) - 0.5;
      cam.setViewOffset(f.width, f.height, jx, jy, f.width, f.height);
      cam.updateProjectionMatrix();
    }
    const exposure = this.daylight.exposure * this.exposure;
    u.uDirect.value = post.plain ? exposure : 0;
    r.setRenderTarget(post.scene);
    r.autoClear = true;
    r.setClearColor(0x000000, 0);
    r.render(this.scene, cam);
    u.uLastPart.value.copy(post.part);
    post.finish({ camera: cam, exposure, still: Math.min(this.still, settling || this.field.lively() || this.water ? 6 : 64), glow: 0.05 + 0.08 * this.daylight.night, warm: 1, dt: f.dt, spare: !!f.spare, to: f.to ?? null });
    this.lastDrawn = true;
    cam.clearViewOffset();
    this.lastView.copy(vp);
    this.lastCamera.copy(vp);
    this.dirty = false;
    this.still = Math.min(this.still + 1, most + 1);
    return true;
  }
  private get water(): boolean {
    return this.chunks.some((c) => c.kind === 'water');
  }
  private readonly vp = new THREE.Matrix4();
  private lastDrawn = false;
  private turn = 0;

  dispose(): void {
    for (const c of this.chunks) c.mesh.geometry.dispose();
    this.field.dispose();
    this.materials.dispose();
    this.book.dispose();
    this.table.dispose();
    this.gi.dispose();
    this.post.dispose();
    this.around.dispose();
    this.shadowTarget.dispose();
    this.roomsTexture?.dispose();
    this.cutTexture.dispose();
    this.leafTexture.dispose();
  }
}
