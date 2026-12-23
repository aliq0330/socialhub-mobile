import type * as THREE from 'three';

import type { Area, Plot } from '../engine/layout.ts';
import { themeOf } from '../engine/terrain.ts';
import { plotSolid, SEEN, type PlotState } from './homeModels.ts';
import { Kit, type Solid } from './kit.ts';
import { LAWNS } from './landMesh.ts';
import type { Fineness } from './pieces.ts';

/** One neighbourhood at one fineness: all its houses in one mesh, and those that changed since, each in its own. */
interface Built {
  mesh: THREE.Mesh | null;
  /** Corners of every plot in the mesh, by its number. */
  spans: Map<number, readonly [from: number, to: number]>;
  has: Map<number, string>;
  own: Map<number, THREE.Mesh>;
}
interface Quarter {
  area: Area;
  looks: ReadonlyMap<number, PlotState>;
  keys: Map<number, string>;
  at: (Built | null)[];
  /** Being built or waiting for it. */
  busy: boolean[];
  /** Goes up when everything is to be built again. */
  turn: number;
}

const lawnOf = (q: Quarter): string => LAWNS[themeOf(q.area.island)];
const minis = new WeakMap<object, number>();
let next = 1;
/** Says whether two houses look the same, without comparing whole plans. */
function keyOf(s: PlotState): string {
  if (s.kind === 'free') return 'free';
  if (s.kind === 'building') return JSON.stringify(s.look);
  const m = s.look.style === 'own' ? s.look.mini : null;
  let id = 0;
  if (m && typeof m === 'object') {
    id = minis.get(m) ?? next++;
    minis.set(m, id);
  }
  return `${s.look.style}:${s.look.roof}:${s.look.lit ? 1 : 0}:${id}`;
}
/** So many changed houses get a mesh of their own; when there are more the neighbourhood is built again. */
const FEW = 6;

/** The houses of all neighbourhoods. What is seen from near is built only when somebody comes near, and given back after. */
export class Quarters {
  private readonly all = new Map<string, Quarter>();
  constructor(
    private readonly add: (s: Solid, island: number) => THREE.Mesh,
    private readonly remove: (m: THREE.Mesh) => void,
    private readonly later: (job: Generator<void>, soon: boolean) => void,
    private readonly changed: () => void,
  ) {}

  /** What stands on the plots of a neighbourhood now. */
  set(area: Area, looks: ReadonlyMap<number, PlotState>): void {
    const keys = new Map<number, string>();
    for (const [no, s] of looks) keys.set(no, keyOf(s));
    let q = this.all.get(area.id);
    if (!q) {
      q = { area, looks, keys, at: [null, null, null], busy: [false, false, false], turn: 0 };
      this.all.set(area.id, q);
      for (const f of [2, 1] as const) this.order(q, f);
      return;
    }
    q.looks = looks;
    q.keys = keys;
    this.renew(q);
  }
  /** Brings what is built in line with what should stand there. */
  private renew(q: Quarter): void {
    let old = false;
    q.at.forEach((b, i) => {
      if (!b) return;
      const other = [...q.keys].filter(([no, key]) => b.has.get(no) !== key);
      if (!other.length) return;
      this.changed();
      if (b.own.size + other.length > FEW) {
        old = true;
        return;
      }
      for (const [no, key] of other) {
        const span = b.spans.get(no);
        if (span && b.mesh) {
          // the old house shrinks to nothing inside the common mesh
          const p = b.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
          p.array.fill(0, span[0] * 3, span[1] * 3);
          p.needsUpdate = true;
          b.spans.delete(no);
        }
        const was = b.own.get(no);
        if (was) this.remove(was);
        b.own.delete(no);
        b.has.set(no, key);
        const s = q.looks.get(no);
        const plot = q.area.plots[no - 1];
        if (!s || !plot) continue;
        const k = new Kit();
        plotSolid(k, plot, s, i as Fineness, lawnOf(q));
        const solid = k.solid();
        if (solid.count) b.own.set(no, this.add(solid, q.area.island));
      }
    });
    if (!old) return;
    q.turn++;
    for (const f of [2, 1, 0] as const) if (q.at[f] || q.busy[f]) this.order(q, f, true);
  }
  private order(q: Quarter, f: Fineness, again = false): void {
    if (q.busy[f] && !again) return;
    q.busy[f] = true;
    this.later(this.build(q, f, q.turn), f === 0 || again);
  }
  private *build(q: Quarter, f: Fineness, turn: number): Generator<void> {
    if (q.turn !== turn) return;
    const k = new Kit();
    const b: Built = { mesh: null, spans: new Map(), has: new Map(), own: new Map() };
    for (const p of q.area.plots as readonly Plot[]) {
      const s = q.looks.get(p.no);
      if (!s) continue;
      const from = k.corners;
      plotSolid(k, p, s, f, lawnOf(q));
      b.spans.set(p.no, [from, k.corners]);
      b.has.set(p.no, q.keys.get(p.no)!);
      if (f < 2 || p.no % 6 === 0) yield;
      if (q.turn !== turn) return;
    }
    const solid = k.solid();
    if (solid.count) b.mesh = this.add(solid, q.area.island);
    this.drop(q, f);
    q.at[f] = b;
    q.busy[f] = false;
    this.renew(q);
    this.changed();
  }
  private drop(q: Quarter, f: Fineness): void {
    const b = q.at[f];
    if (!b) return;
    if (b.mesh) this.remove(b.mesh);
    for (const m of b.own.values()) this.remove(m);
    q.at[f] = null;
  }
  private show(b: Built | null | undefined, on: boolean): void {
    if (!b) return;
    if (b.mesh) b.mesh.visible = on;
    for (const m of b.own.values()) m.visible = on;
  }

  /** Chooses for every neighbourhood how finely it is drawn from here. `k`: how far fine things are seen. */
  choose(eye: ArrayLike<number>, k: number, trim: (m: THREE.Mesh, far: number) => void): void {
    for (const q of this.all.values()) {
      const a = q.area;
      const far = Math.max(0, Math.hypot(eye[0]! - a.x, eye[2]! - a.z) - a.reach) + Math.max(0, eye[1]! - a.y) * 0.75;
      let f: Fineness = far < SEEN[0]![1] * k ? 0 : far < SEEN[1]![1] * k ? 1 : 2;
      if (far < SEEN[0]![1] * k + 30 && !q.at[0]) this.order(q, 0);
      else if (far > SEEN[0]![1] * k + 90 && q.at[0]) this.drop(q, 0);
      // the coarser one stands in while the fine one is being built
      while (f < 2 && !q.at[f]) f = (f + 1) as Fineness;
      if (!q.at[f]) f = 1;
      for (let i = 0; i < 3; i++) this.show(q.at[i], i === f);
      const b = q.at[f];
      if (b?.mesh) trim(b.mesh, far);
      if (b?.own.size) for (const m of b.own.values()) trim(m, far);
    }
  }
}
