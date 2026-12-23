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

const CAPACITY = 8;

/** All furniture. Copies of one model are drawn together; a changed finish is a changed line in the table, a moved piece a changed matrix. */
export class ItemField {
  readonly group = new THREE.Group();
  private readonly models = new Map<string, Model | 'loading' | 'failed'>();
  private placed: Placed[] = [];
  private rows = new Map<string, { at: number; n: number; key: string }>();
  private byModel = new Map<string, number[]>();
  private matrices = new Float32Array(0);
  private shown = new Map<Part[], string>();
  private stamp = 0;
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

  set(placed: Placed[]): void {
    this.placed = placed;
    this.stamp++;
    this.matrices = new Float32Array(placed.length * 16);
    this.byModel = new Map();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const need = new Set<string>();
    const live = new Set<string>();
    placed.forEach((p, i) => {
      const it = p.item;
      m.compose(new THREE.Vector3(it.x, p.floor + it.y, it.z), q.setFromAxisAngle(up, (it.r * Math.PI) / 180), new THREE.Vector3(it.s, it.s, it.s));
      m.toArray(this.matrices, i * 16);
      const list = this.byModel.get(it.k);
      if (list) list.push(i);
      else this.byModel.set(it.k, [i]);
      for (const slot of Object.keys(PIECES[it.k]!.slots)) {
        const s = surfaceOf(finishOf(it, slot));
        if (s) need.add(s);
      }
      live.add(it.id);
    });
    this.book.want('items', need);
    for (const [id, r] of this.rows) {
      if (live.has(id)) continue;
      this.table.release(r.at, r.n);
      this.rows.delete(id);
    }
    for (const p of placed) this.write(p.item);
    for (const k of this.byModel.keys()) if (!this.models.has(k)) void this.load(k);
    this.shown.clear();
  }

  /** The surfaces have moved to other pages: every line is written again. */
  rewrite(): void {
    for (const r of this.rows.values()) r.key = '';
    for (const p of this.placed) this.write(p.item);
  }

  private write(item: Item): void {
    const piece = PIECES[item.k]!;
    const slots = Object.keys(piece.slots);
    let r = this.rows.get(item.id);
    if (r && r.n !== slots.length) {
      this.table.release(r.at, r.n);
      r = undefined;
    }
    if (!r) {
      const got = this.table.take(slots.length);
      r = { at: got.at, n: slots.length, key: '' };
      this.rows.set(item.id, r);
      if (got.grown) this.onTable();
      this.stamp++;
    }
    const on = isOn(item);
    const list = slots.map((s) => finishOf(item, s));
    const pages = list.map((f) => {
      const s = surfaceOf(f);
      return s ? this.book.page(s) : -1;
    });
    const key = JSON.stringify([list, pages, on]);
    if (key === r.key) return;
    r.key = key;
    list.forEach((f, i) => {
      const kind = FINISHES[f.s]?.kind;
      const power = on ? (kind === 'light' ? (piece.light?.[5] ?? 1) : kind === 'shade' ? 1.5 : kind === 'screen' || kind === 'fire' || f.s === 'own' ? 1 : 0) : 0;
      this.table.set(r.at + i, f, pages[i]!, power, piece.bright);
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
      this.stamp++;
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

  private fill(parts: Part[], list: readonly number[]): void {
    const key = `${this.stamp}:${list.join()}`;
    if (this.shown.get(parts) === key) return;
    this.shown.set(parts, key);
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
      const info = g.getAttribute('iInfo') as THREE.InstancedBufferAttribute;
      const cut = g.getAttribute('iCut') as THREE.InstancedBufferAttribute;
      list.forEach((i, j) => {
        const it = this.placed[i]!;
        (p.mesh.instanceMatrix.array as Float32Array).set(this.matrices.subarray(i * 16, i * 16 + 16), j * 16);
        info.setXYZW(j, this.rows.get(it.item.id)!.at, it.room, it.mark, seedOf(it.item.id));
        cut.setX(j, it.cut);
      });
      p.mesh.instanceMatrix.needsUpdate = info.needsUpdate = cut.needsUpdate = true;
      p.mesh.count = list.length;
    }
  }

  /** Chooses what is drawn: near pieces in full, far ones light, none outside the picture. `planes` null: everything, light (shadows). */
  sort(planes: readonly THREE.Plane[] | null, eye: THREE.Vector3, reach: number, zoom: number): void {
    for (const [k, list] of this.byModel) {
      const m = this.models.get(k);
      if (typeof m !== 'object' || !m) continue;
      const near: number[] = [];
      const far: number[] = [];
      for (const i of list) {
        const p = this.placed[i]!;
        if (planes && p.hidden) continue;
        const s = p.item.s;
        const a = this.matrices;
        const o = i * 16;
        const x = a[o]! * m.mid.x + a[o + 8]! * m.mid.z + a[o + 12]!;
        const y = m.mid.y * s + a[o + 13]!;
        const z = a[o + 2]! * m.mid.x + a[o + 10]! * m.mid.z + a[o + 14]!;
        const r = m.radius * s;
        if (planes) {
          if (planes.some((q) => q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < -r)) continue;
          const d = Math.hypot(eye.x - x, eye.y - y, eye.z - z) / zoom;
          if (r / Math.max(d, 0.1) < 0.003) continue;
          (d > reach * Math.min(2.4, Math.max(0.4, r * 1.5)) ? far : near).push(i);
        } else far.push(i);
      }
      if (m.levels.length === 1) this.fill(m.levels[0]!, [...near, ...far]);
      else {
        this.fill(m.levels[0]!, near);
        this.fill(m.levels[1]!, far);
      }
    }
    for (const [k, m] of this.models) if (typeof m === 'object' && !this.byModel.has(k)) for (const l of m.levels) for (const p of l) p.mesh.count = 0;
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

  /** Something that moves by itself stands in the house (fire, water, a film, leaves in the wind). */
  lively(): boolean {
    return this.placed.some((p) => {
      const q = PIECES[p.item.k]!;
      return !p.hidden && isOn(p.item) && (q.act === 'tv' || q.act === 'pc' || q.act === 'fire' || q.act === 'tap' || q.act === 'water' || q.act === 'run' || q.act === 'music');
    });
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
