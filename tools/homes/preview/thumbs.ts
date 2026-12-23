/** The small pictures of the app's lists, drawn with its own renderer (tools/homes/thumbs.cjs). */
import * as THREE from 'three';

import { PIECES } from '../../../src/features/homes/engine/catalog';
import { ARTS, FINISHES, naturalColor, tileOf } from '../../../src/features/homes/engine/finishes';
import { TEMPLATES } from '../../../src/features/homes/engine/templates/index';
import type { HomeDoc, Wall } from '../../../src/features/homes/engine/types';
import './home';

const w = window as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const WARM = { s: 'paint', c: '#e6dfd4' };
const studio = (): HomeDoc => ({
  v: 1, plot: { w: 30, d: 30, f: WARM }, base: 0, levels: [2.8], shell: { edge: WARM, top: WARM, over: 0, rim: 0.2 },
  walls: [], openings: [], rooms: [], areas: [], stairs: [], roofs: [], items: [], env: { hour: 11, sky: 'soft', north: 20 },
});
const wall = (id: string, ax: number, az: number, bx: number, bz: number, f = WARM, h = 6, k: Wall['k'] = 'wall'): Wall => ({ id, l: 0, ax, az, bx, bz, t: 0.2, h, k, fa: f, fb: f });

function pieceShot(k: string) {
  const p = PIECES[k]!;
  const size = p.max.map((v, i) => v - p.min[i]!) as [number, number, number];
  const mid = p.max.map((v, i) => (v + p.min[i]!) / 2) as [number, number, number];
  const doc = studio();
  const y = p.place === 'wall' ? Math.max(1.2, p.mount ?? 1.4) : p.place === 'ceiling' ? Math.max(2.4, -p.min[1] + 0.5) : 0;
  const back = p.place === 'wall' ? p.min[2] - 0.1 : p.min[2] - Math.max(1.1, size[1] * 0.9);
  const big = Math.max(size[0], size[1], size[2]) > 5;
  if (big) doc.plot = { w: 60, d: 60, f: { s: 'grass', c: '#ffffff' } };
  else if (p.step) doc.plot.f = { s: 'whiteoak', c: '#ffffff' };
  if (!big) doc.walls.push(wall('back', -13, back, 13, back));
  doc.items.push({ id: 'it', k, l: 0, x: 0, y, z: 0, r: 0, s: 1 });
  const yaw = p.place === 'wall' ? 0.42 : 0.6;
  const tilt = p.place === 'ceiling' ? -0.05 : p.place === 'wall' ? 0.1 : p.step ? 0.75 : 0.34;
  const fov = 22;
  const dir = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)];
  // the smallest distance from which every corner is in the picture
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), -Math.cos(yaw) * Math.sin(tilt)];
  const t = Math.tan((fov * Math.PI) / 360) * (big ? 1.05 : 0.88);
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  let far = 0.4;
  for (let i = 0; i < 8; i++) {
    const c = [0, 1, 2].map((a) => (((i >> a) & 1) * 2 - 1) * size[a]! * 0.5);
    far = Math.max(far, dot(c, dir) + Math.max(Math.abs(dot(c, right)), Math.abs(dot(c, up))) / t);
  }
  const at = [mid[0], mid[1] + y, mid[2]];
  return { doc, eye: at.map((v, i) => v + dir[i]! * far), at, fov };
}
/** A corner of a wall in this surface, seen a little from the side. */
function surfaceShot(s: string) {
  const doc = studio();
  const f = { s, c: naturalColor(s) };
  if (!FINISHES[s]!.tex && s !== 'glass') {
    // a plain surface shows itself on something round
    doc.walls.push(wall('back', -13, -1.6, 13, -1.6));
    doc.items.push({ id: 'it', k: 'lamp-mushroom', l: 0, x: 0, y: 0, z: 0, r: 0, s: 2, m: { body: f, base: f }, on: false });
    return { doc, eye: [0.35, 0.95, 1.05], at: [0, 0.4, 0], fov: 27 };
  }
  const tile = Math.min(2.4, Math.max(0.6, FINISHES[s]!.tex ? tileOf(s) * 0.8 : 1));
  if (s === 'glass') doc.walls.push(wall('back', -6, -3, 6, -3, { s: 'botanic', c: '#ffffff' }));
  doc.walls.push(wall('a', -4, 0, 4, 0, f, 5, s === 'glass' ? 'glass' : 'wall'));
  const y = ARTS.includes(s) ? 0.6 : 1.6;
  return { doc, eye: [tile * 0.55, y + tile * 0.25, tile * 1.9], at: [0, y, 0.1], fov: 34 };
}
const VIEWS: Record<string, { eye: number[]; at: number[]; hour: number }> = {};
function templateShot(id: string) {
  const doc = TEMPLATES.find((t) => t.id === id)!.make();
  const pts = doc.walls.filter((q) => q.k === 'wall' || q.k === 'glass').flatMap((q) => [[q.ax, q.az], [q.bx, q.bz]]);
  const xs = pts.map((p) => p[0]!);
  const zs = pts.map((p) => p[1]!);
  const [x0, x1, z0, z1] = pts.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [-6, 6, -5, 5];
  const r = Math.hypot(x1 - x0, z1 - z0) / 2 + 1.5;
  const high = doc.levels.reduce((a, b) => a + b, 0) * 0.4;
  const v = VIEWS[id];
  return { doc: { ...doc, env: { ...doc.env, hour: v?.hour ?? 18.2 } }, eye: v?.eye ?? [(x0 + x1) / 2 + r * 1.45, high + r * 0.75, (z0 + z1) / 2 + r * 2.2], at: v?.at ?? [(x0 + x1) / 2, high * 0.8, (z0 + z1) / 2], fov: 38 };
}

w.thumb = async (id: string) => {
  const kind = id[0]!;
  const name = id.slice(2);
  const s = kind === 'p' ? pieceShot(name) : kind === 's' ? surfaceShot(name) : templateShot(name);
  (w.home as { setDoc(d: HomeDoc): void }).setDoc(s.doc);
  return w.shot({ eye: s.eye, at: s.at, fov: s.fov, frames: kind === 't' ? 14 : 12 });
};
w.names = () => [...Object.keys(PIECES).map((k) => `p-${k}`), ...Object.keys(FINISHES).filter((k) => FINISHES[k]!.pick || k === 'none').map((k) => `s-${k}`), ...TEMPLATES.map((t) => `t-${t.id}`)];
void THREE;
