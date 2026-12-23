import * as THREE from 'three';

import type { GlbFile } from '../../world/public.ts';
import { finishOf, isOn, PIECES } from '../engine/catalog.ts';
import { FINISHES } from '../engine/finishes.ts';
import type { Item } from '../engine/types.ts';

import type { HomeAssets } from './assets.ts';
import { surfaceOf, type FinishTable } from './finishTable.ts';
import type { HomeMaterials } from './materials.ts';
import type { SurfaceBook } from './surfaces.ts';

/** One placed piece, ready to draw. */
export interface Placed {
  item: Item;
  /** Height of its level's floor. */
  floor: number;
  room: number;
  /** Number of the wall it hangs on (it goes away with the wall when that is cut down), or 0. */
  cut: number;
  hidden: boolean;
  /** 0 = plain, 1 = selected, 2 = in the way. */
  mark: number;
}

interface Part {
  veil: boolean;
  geometry: THREE.InstancedBufferGeometry;
  mesh: THREE.InstancedMesh;
  depth: THREE.ShaderMaterial | null;
}
interface Model {
  levels: Part[][];
  slots: string[];
  /** Middle and half size. */
  mid: THREE.Vector3;
  radius: number;
  free(): void;
}

/** A placed piece with what is worked out once for it. */
interface Piece {
  p: Placed;
  matrix: Float32Array;
  row: { at: number; n: number };
  /** The finishes as they are written in the table. */
  written: { item: Item; pages: string } | null;
  seed: number;
}
/** All copies of one model. `stamp` counts up when one of them has changed. */
interface Kind {
  pieces: Piece[];
  stamp: number;
}

const CAPACITY = 8;
const UP = new THREE.Vector3(0, 1, 0);
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

/** All furniture. Copies of one model are drawn together; a changed finish is a changed line in the table, a moved piece a changed matrix: nothing else is touched. */
export class ItemField {
  readonly group = new THREE.Group();
  private readonly models = new Map<string, Model | 'loading' | 'failed'>();
  private pieces = new Map<string, Piece>();
  private kinds = new Map<string, Kind>();
  private shown = new Map<Part[], { stamp: number; list: Piece[] }>();
  /** Copies chosen the last time: for the eye, or for the shadows. */
  private sorted: 'eye' | 'sun' | null = null;
  private moves = false;
  loading = 0;
  private alive = true;

  constructor(
    private readonly assets: HomeAssets,
    private readonly materials: HomeMaterials,
    private readonly table: FinishTable,
    private readonly book: SurfaceBook,
    private readonly onChange: () => void,
    private readonly onTable: () => void,
  ) {}

  /** Bytes of triangles drawn now. */
  triangles(): number {
    let n = 0;
    for (const m of this.models.values()) if (typeof m === 'object') for (const l of m.levels) for (const p of l) n += (p.mesh.count * (p.geometry.index?.count ?? 0)) / 3;
    return n;
  }

  /** What stands in the home now. True when a shadow may fall differently. */
  set(placed: readonly Placed[]): boolean {
    const old = this.pieces;
    const next = new Map<string, Piece>();
    const kinds = new Map<string, Kind>();
    let shadow = placed.length !== old.size;
    let finishes = shadow;
    for (const p of placed) {
      const it = p.item;
      let q = old.get(it.id);
      if (q && q.p.item.k !== it.k) q = undefined;
      let kind = kinds.get(it.k);
      if (!kind) kinds.set(it.k, (kind = { pieces: [], stamp: this.kinds.get(it.k)?.stamp ?? 0 }));
      if (!q) {
        const got = this.table.take(Object.keys(PIECES[it.k]!.slots).length);
        if (got.grown) this.onTable();
        q = { p, matrix: new Float32Array(16), row: { at: got.at, n: Object.keys(PIECES[it.k]!.slots).length }, written: null, seed: seedOf(it.id) };
        this.lay(q);
        kind.stamp++;
        shadow = finishes = true;
      } else if (q.p.item !== it || q.p.floor !== p.floor || q.p.room !== p.room || q.p.cut !== p.cut || q.p.mark !== p.mark || q.p.hidden !== p.hidden) {
        const was = q.p.item;
        const stands = was.x === it.x && was.y === it.y && was.z === it.z && was.r === it.r && was.s === it.s && q.p.floor === p.floor;
        if (was !== it && (was.m !== it.m || was.on !== it.on)) finishes = true;
        q.p = p;
        if (!stands) {
          this.lay(q);
          shadow = true;
        }
        kind.stamp++;
      }
      kind.pieces.push(q);
      next.set(it.id, q);
    }
    for (const [id, q] of old) {
      if (next.get(id) === q) continue;
      this.table.release(q.row.at, q.row.n);
      const kind = kinds.get(q.p.item.k);
      if (kind) kind.stamp++;
      shadow = true;
    }
    this.pieces = next;
    this.kinds = kinds;
    this.sorted = null;
    if (finishes) {
      const need = new Set<string>();
      for (const q of next.values()) for (const slot of Object.keys(PIECES[q.p.item.k]!.slots)) {
        const s = surfaceOf(finishOf(q.p.item, slot));
        if (s) need.add(s);
      }
      this.book.want('items', need);
    }
    for (const q of next.values()) this.write(q);
    for (const k of kinds.keys()) if (!this.models.has(k)) void this.load(k);
    // something that moves by itself stands in the house (fire, water, a film)
    this.moves = placed.some((p) => {
      const act = PIECES[p.item.k]!.act;
      return !p.hidden && isOn(p.item) && (act === 'tv' || act === 'pc' || act === 'fire' || act === 'tap' || act === 'water' || act === 'run' || act === 'music');
    });
    return shadow;
  }

  private lay(q: Piece): void {
    const it = q.p.item;
    M.compose(P.set(it.x, q.p.floor + it.y, it.z), Q.setFromAxisAngle(UP, (it.r * Math.PI) / 180), S.set(it.s, it.s, it.s)).toArray(q.matrix);
  }

  /** The surfaces have moved to other pages: every line is written again. */
  rewrite(): void {
    for (const q of this.pieces.values()) {
      if (q.written) q.written.item = null as never;
      this.write(q);
    }
  }

  private write(q: Piece): void {
    const item = q.p.item;
    const was = q.written;
    if (was && was.item && (was.item === item || (was.item.m === item.m && was.item.on === item.on))) return;
    const piece = PIECES[item.k]!;
    const on = isOn(item);
    const list = Object.keys(piece.slots).map((s) => finishOf(item, s));
    const pages = list.map((f) => {
      const s = surfaceOf(f);
      return s ? this.book.page(s) : -1;
    });
    const key = JSON.stringify([list, pages, on]);
    q.written = { item, pages: key };
    if (was?.pages === key) return;
    list.forEach((f, i) => {
      const kind = FINISHES[f.s]?.kind;
      const power = on ? (kind === 'light' ? (piece.light?.[5] ?? 1) : kind === 'shade' ? 1.5 : kind === 'screen' || kind === 'fire' || f.s === 'own' ? 1 : 0) : 0;
      this.table.set(q.row.at + i, f, pages[i]!, power, piece.bright);
    });
  }

  private async load(k: string): Promise<void> {
    this.models.set(k, 'loading');
    this.loading++;
    try {
      const piece = PIECES[k]!;
      const set = piece.pics ?? 'homes';
      const [file, map, bump] = await Promise.all([
        this.assets.model(set, k),
        piece.pics ? this.assets.picture(set, `models/${k}_c.jpg`, true, true) : null,
        piece.pics ? this.assets.picture(set, `models/${k}_n.jpg`, true, true).catch(() => null) : null,
      ]);
      if (!this.alive) {
        map?.dispose();
        bump?.dispose();
        return;
      }
      this.models.set(k, this.build(k, file, map, bump));
    } catch {
      this.models.set(k, 'failed');
    } finally {
      this.loading--;
      this.sorted = null;
      if (this.alive) this.onChange();
    }
  }

  private build(k: string, file: GlbFile, map: THREE.Texture | null, bump: THREE.Texture | null): Model {
    const piece = PIECES[k]!;
    const slots = Object.keys(piece.slots);
    const levels = file.meshes.slice(0, 2).map((prims): Part[] => {
      if (map) {
        return prims.map((p) => {
          const g = new THREE.InstancedBufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
          g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 4 * (p.position.length / 3) === p.normal.length ? 4 : 3, true));
          g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
          g.setAttribute('aData', new THREE.BufferAttribute(p.color!, 4, true));
          g.setIndex(new THREE.BufferAttribute(p.index, 1));
          const own = this.materials.own({ map, bump }, p.material, p.material === 'cut' && (piece.cat === 'garden' || piece.cat === 'plants'));
          return this.part(g, own.shown, own.depth, p.material === 'glass');
        });
      }
      const merge = (veil: boolean) => {
        const mine = prims.filter((p) => {
          const kind = FINISHES[piece.slots[p.material]?.[0] ?? 'paint']!.kind;
          return (kind === 'glass' || kind === 'water' || kind === 'sheer' || kind === 'fire') === veil;
        });
        const verts = mine.reduce((s, p) => s + p.position.length / 3, 0);
        if (!verts) return null;
        const position = new Float32Array(verts * 3);
        const normal = new Int8Array(verts * 4);
        const uv = new Float32Array(verts * 2);
        const data = new Uint8Array(verts * 4);
        const index = new Uint32Array(mine.reduce((s, p) => s + p.index.length, 0));
        let v = 0;
        let n = 0;
        for (const p of mine) {
          const c = p.position.length / 3;
          position.set(p.position, v * 3);
          const wide = p.normal.length / c;
          const kind = FINISHES[piece.slots[p.material]?.[0] ?? 'paint']!;
          // metres; pictures and screens keep 0..1
          const scale = ((p.extras.s as number | undefined) ?? 1) / 65535;
          const s = Math.max(0, slots.indexOf(p.material));
          for (let i = 0; i < c; i++) {
            for (let a = 0; a < 3; a++) normal[(v + i) * 4 + a] = p.normal[i * wide + a]!;
            uv[(v + i) * 2] = p.uv[i * 2]! * scale;
            uv[(v + i) * 2 + 1] = p.uv[i * 2 + 1]! * scale;
            data[(v + i) * 4] = p.color?.[i * 4] ?? 255;
            data[(v + i) * 4 + 1] = s;
          }
          for (let i = 0; i < p.index.length; i++) index[n + i] = p.index[i]! + v;
          v += c;
          n += p.index.length;
          void kind;
        }
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setAttribute('aData', new THREE.BufferAttribute(data, 4, true));
        g.setIndex(new THREE.BufferAttribute(verts < 65536 ? Uint16Array.from(index) : index, 1));
        return this.part(g, veil ? this.materials.itemVeil : this.materials.item, veil ? null : this.materials.itemDepth, veil);
      };
      return [merge(false), merge(true)].filter((p): p is Part => !!p);
    });
    const lo = new THREE.Vector3(...piece.min);
    const hi = new THREE.Vector3(...piece.max);
    return {
      levels, slots, mid: lo.clone().add(hi).multiplyScalar(0.5), radius: hi.distanceTo(lo) / 2,
      free: () => {
        for (const p of levels.flat()) {
          p.geometry.dispose();
          p.mesh.dispose();
        }
        map?.dispose();
        bump?.dispose();
      },
    };
  }

  private part(geometry: THREE.InstancedBufferGeometry, material: THREE.ShaderMaterial, depth: THREE.ShaderMaterial | null, veil: boolean): Part {
    const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.room(geometry, CAPACITY);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = veil ? 6 : 0;
    this.group.add(mesh);
    return { veil, geometry, mesh, depth };
  }

  private room(g: THREE.InstancedBufferGeometry, n: number): void {
    g.setAttribute('iInfo', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('iCut', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
  }

  private fill(parts: Part[], list: Piece[], stamp: number): void {
    const was = this.shown.get(parts);
    if (was && was.stamp === stamp && was.list.length === list.length && was.list.every((q, i) => q === list[i])) return;
    this.shown.set(parts, { stamp, list });
    for (const p of parts) {
      let g = p.geometry;
      if (list.length > (g.getAttribute('iInfo') as THREE.BufferAttribute).count) {
        // more copies than there is room for: new instance buffers (the shape stays)
        const n = Math.ceil(list.length * 1.5);
        g = new THREE.InstancedBufferGeometry();
        for (const a of ['position', 'normal', 'uv', 'aData']) g.setAttribute(a, p.geometry.getAttribute(a));
        g.setIndex(p.geometry.index);
        this.room(g, n);
        p.geometry = g;
        p.mesh.geometry = g;
        p.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
      }
      p.mesh.count = list.length;
      if (!list.length) continue;
      const matrix = p.mesh.instanceMatrix;
      const info = g.getAttribute('iInfo') as THREE.InstancedBufferAttribute;
      const cut = g.getAttribute('iCut') as THREE.InstancedBufferAttribute;
      list.forEach((q, j) => {
        (matrix.array as Float32Array).set(q.matrix, j * 16);
        info.setXYZW(j, q.row.at, q.p.room, q.p.mark, q.seed);
        cut.setX(j, q.p.cut);
      });
      // only the copies in use travel to the graphics chip
      for (const a of [matrix, info, cut]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, list.length * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }

  /** Chooses what is drawn: near pieces in full, far ones light, none outside the picture. `planes` null: everything, light (shadows). `moved`: the eye is elsewhere than last time. */
  sort(planes: readonly THREE.Plane[] | null, eye: THREE.Vector3, reach: number, zoom: number, moved = true): void {
    const who = planes ? 'eye' : 'sun';
    if (this.sorted === who && !moved) return;
    this.sorted = who;
    for (const [k, kind] of this.kinds) {
      const m = this.models.get(k);
      if (typeof m !== 'object' || !m) continue;
      const near: Piece[] = [];
      const far: Piece[] = [];
      for (const q of kind.pieces) {
        if (!planes) {
          far.push(q);
          continue;
        }
        if (q.p.hidden) continue;
        const s = q.p.item.s;
        const a = q.matrix;
        const x = a[0]! * m.mid.x + a[8]! * m.mid.z + a[12]!;
        const y = m.mid.y * s + a[13]!;
        const z = a[2]! * m.mid.x + a[10]! * m.mid.z + a[14]!;
        const r = m.radius * s;
        let out = false;
        for (const l of planes) if (l.normal.x * x + l.normal.y * y + l.normal.z * z + l.constant < -r) {
          out = true;
          break;
        }
        if (out) continue;
        const [dx, dy, dz] = [eye.x - x, eye.y - y, eye.z - z];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / zoom;
        if (r / Math.max(d, 0.1) < 0.003) continue;
        (d > reach * Math.min(2.4, Math.max(0.4, r * 1.5)) ? far : near).push(q);
      }
      if (m.levels.length === 1) this.fill(m.levels[0]!, near.length ? near.concat(far) : far, kind.stamp);
      else {
        this.fill(m.levels[0]!, near, kind.stamp);
        this.fill(m.levels[1]!, far, kind.stamp);
      }
    }
    for (const [k, m] of this.models) if (typeof m === 'object' && !this.kinds.has(k)) for (const l of m.levels) this.fill(l, [], -1);
  }

  /** Lends every mesh its shadow material (or takes it back). */
  depthMode(on: boolean): void {
    for (const m of this.models.values()) {
      if (typeof m !== 'object') continue;
      for (const l of m.levels) for (const p of l) {
        if (on) {
          p.mesh.userData.shown = p.mesh.material;
          if (p.depth) p.mesh.material = p.depth;
          p.mesh.visible = !!p.depth;
        } else {
          p.mesh.material = p.mesh.userData.shown as THREE.Material;
          p.mesh.visible = true;
        }
      }
    }
  }

  /** Something that moves by itself stands in the house. */
  lively(): boolean {
    return this.moves;
  }

  dispose(): void {
    this.alive = false;
    for (const m of this.models.values()) if (typeof m === 'object') m.free();
    this.models.clear();
    this.group.clear();
  }
}

export function seedOf(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h / 997;
}
