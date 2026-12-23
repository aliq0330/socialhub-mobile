/** A home in use: what is switched on, which doors stand open, and what is within reach. Pure. */
import { isOn, PIECES } from './catalog.ts';
import { dist } from './geom.ts';
import { isDoor, openingOf, opens } from './openings.ts';
import type { HomeDoc, Id } from './types.ts';

type State = Readonly<Record<Id, boolean>>;

/** The plan with the switches as they are now. */
export function withState(doc: HomeDoc, state: State): HomeDoc {
  return doc.items.some((i) => i.id in state && state[i.id] !== i.on) ? { ...doc, items: doc.items.map((i) => (i.id in state && state[i.id] !== i.on ? { ...i, on: state[i.id] } : i)) } : doc;
}

interface Gate {
  id: Id;
  l: number;
  x: number;
  z: number;
  /** A person this near opens it. */
  near: number;
}
export function gatesOf(doc: HomeDoc): Gate[] {
  const out: Gate[] = [];
  for (const o of doc.openings) {
    const w = doc.walls.find((v) => v.id === o.w);
    if (!w || !opens(o)) continue;
    const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
    out.push({ id: o.id, l: w.l, x: w.ax + ((w.bx - w.ax) * o.at) / L, z: w.az + ((w.bz - w.az) * o.at) / L, near: isDoor(o) ? Math.max(1.25, o.sw / 2 + 0.55) + (openingOf(o).motion === 'lift' ? 0.6 : 0) : 0 });
  }
  return out;
}
/** Doors open for whoever comes near and stay open when somebody opened them on purpose. Everybody sees the same: it follows from where people are. */
export function openNow(gates: readonly Gate[], state: State, people: readonly { l: number; x: number; z: number }[]): Set<Id> {
  const out = new Set<Id>();
  for (const g of gates) if (state[g.id] || (g.near && people.some((p) => p.l === g.l && dist(p.x, p.z, g.x, g.z) < g.near))) out.add(g.id);
  return out;
}

export interface Reach {
  id: Id;
  /** Key of the piece or of the opening. */
  k: string;
  kind: 'item' | 'opening';
  /** Words for the button: `light`, `tv`, ... or `open`. */
  act: string;
  on: boolean;
}
/** What a remote control reaches from the sofa. */
const REMOTE = 6;
const FROM_AFAR = new Set(['tv', 'music']);
/** The nearest thing that can be used from here (scene coordinates). The lamp overhead comes last: somebody beside a table lamp means that one. */
export function withinReach(doc: HomeDoc, state: State, l: number, x: number, z: number, sitting = false, far = 1.7): Reach | null {
  const overhead = (i: HomeDoc['items'][number]) => PIECES[i.k]?.place === 'ceiling';
  const at = (i: HomeDoc['items'][number]): Reach => ({ id: i.id, k: i.k, kind: 'item', act: PIECES[i.k]!.act!, on: state[i.id] ?? isOn(i) });
  let best: Reach | null = null;
  let d = far;
  for (const i of doc.items) {
    const p = PIECES[i.k];
    if (!p?.act || i.l !== l || overhead(i)) continue;
    const half = Math.min(p.max[0] - p.min[0], p.max[2] - p.min[2]) * 0.5 * i.s;
    const e = dist(i.x, i.z, x, z) - half;
    if (e < d) {
      d = e;
      best = at(i);
    }
  }
  if (sitting) {
    d = REMOTE;
    for (const i of doc.items) {
      const e = dist(i.x, i.z, x, z);
      if (i.l === l && e < d && FROM_AFAR.has(PIECES[i.k]?.act ?? '')) {
        d = e;
        best = at(i);
      }
    }
  }
  if (best) return best;
  d = far;
  for (const g of gatesOf(doc)) {
    // doors people walk through need no button; windows do
    const e = dist(g.x, g.z, x, z);
    if (g.l === l && !g.near && e < Math.min(d, 1.4)) {
      d = e;
      best = { id: g.id, k: doc.openings.find((o) => o.id === g.id)!.k, kind: 'opening', act: 'open', on: !!state[g.id] };
    }
  }
  if (best) return best;
  d = 2.4;
  for (const i of doc.items) {
    const e = dist(i.x, i.z, x, z);
    if (i.l === l && e < d && PIECES[i.k]?.act && overhead(i)) {
      d = e;
      best = at(i);
    }
  }
  return best;
}
/** Music that is playing, and how loud it is here (0..1). */
export function musicAt(doc: HomeDoc, state: State, l: number, x: number, z: number): number {
  let loud = 0;
  for (const i of doc.items) {
    if (PIECES[i.k]?.act !== 'music' || !(state[i.id] ?? isOn(i))) continue;
    const d = Math.hypot(i.x - x, i.z - z, (i.l - l) * 5);
    loud = Math.max(loud, Math.min(1, 1.25 - d / 14));
  }
  return Math.max(0, loud);
}
