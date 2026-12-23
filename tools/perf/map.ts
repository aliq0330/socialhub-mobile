/** The map as the app draws it, moved the way a finger moves it (tools/perf/run.cjs map). */
import * as THREE from 'three';

import { miniOf } from '../../src/features/homes/engine/mini';
import { TEMPLATES } from '../../src/features/homes/engine/templates/index';
import { MapCamera } from '../../src/features/map/engine/camera';
import { SignBoard, type Sign } from '../../src/features/map/engine/labels';
import { islandAt, reachOf } from '../../src/features/map/engine/layout';
import { MapRenderer, type MapQuality } from '../../src/features/map/rendering/mapRenderer';
import type { PlotState } from '../../src/features/map/rendering/homeModels';
import { pictures } from './pictures';

const STYLES = ['own', 'own', 'cottage', 'villa', 'tower', 'own', 'treehouse', 'lighthouse', 'dome', 'castle'] as const;
/** From where the finger pulls the map: the whole island, a district, a street, one house. */
const VIEWS = { whole: { x: -22, z: 14, d: 620, step: 5 }, district: { x: 60, z: 20, d: 240, step: 2 }, street: { x: 80, z: 40, d: 90, step: 0.8 }, house: { x: 84, z: 44, d: 45, step: 0.4 } };

(window as never as Record<string, unknown>).start = async (width: number, height: number, w: number, h: number, quality: MapQuality, islands: number, gpu: boolean) => {
  const { three, finish } = pictures(w, h);
  const t0 = performance.now();
  const map = new MapRenderer(three, quality);
  map.setIslands(islands);
  const steps: number[] = [];
  const build = () => {
    for (;;) {
      const a = performance.now();
      const more = map.work(1);
      steps.push(performance.now() - a);
      if (!more) return;
    }
  };
  build();
  const ground = performance.now() - t0;
  const minis = TEMPLATES.map((t) => miniOf(t.make()));
  const signs: Sign[] = [];
  for (let n = 1; n <= islands; n++) for (const a of islandAt(n).areas) {
    const looks = new Map<number, PlotState>();
    for (const p of a.plots) {
      const v = ((p.no * 37 + a.letter.charCodeAt(0) * 11) % 100) / 100;
      looks.set(p.no, v > 0.75 ? { kind: 'free' } : { kind: 'house', look: { style: STYLES[(p.no * 7 + a.letter.charCodeAt(0)) % 10]!, roof: (p.no * 3) % 10, mini: minis[p.no % minis.length]!, lit: p.no % 3 === 0 } } as PlotState);
      signs.push({ id: `p:${a.id}:${p.no}`, kind: v > 0.75 ? 'plot' : 'home', x: p.x, y: p.y + 4, z: p.z, title: `P ${p.no}`, wide: 70 });
    }
    map.setArea(a, looks);
  }
  const cam = new MapCamera(reachOf(islands), { x: 0, z: 0, d: 620 });
  cam.size(width, height);
  const board = new SignBoard();
  (map as unknown as { sky: string }).sky = 'clear';
  map.setHour(13);
  const t1 = performance.now();
  build();
  const out: Record<string, unknown> = { ground: Math.round(ground), houses: Math.round(performance.now() - t1), signs: signs.length };
  for (let i = 0; i < 40; i++) map.animate(0.1);
  for (const [name, v] of Object.entries(VIEWS)) {
    cam.x = v.x; cam.z = v.z; cam.d = v.d; cam.place();
    map.wake();
    // whatever this view needs is built first: the finger comes later
    for (let i = 0; i < 4; i++) { map.animate(0.03); map.render(cam, w, h); build(); }
    finish();
    const js: number[] = [], sign: number[] = [], chip: number[] = [];
    let calls = 0, triangles = 0, most = 0;
    const n = gpu ? 6 : 40;
    for (let i = 0; i < n; i++) {
      const a = performance.now();
      cam.x += v.step; cam.z += v.step * 0.4; cam.place();
      map.wake();
      map.animate(0.033);
      map.render(cam, w, h);
      const b = performance.now();
      board.arrange(signs, cam, { filter: null, selected: null, dt: 0.033, still: false, top: 120 });
      const c = performance.now();
      if (gpu) { finish(); chip.push(performance.now() - a); }
      js.push(b - a); sign.push(c - b);
      calls += map.cost.calls / n; triangles += map.cost.triangles / n;
      most = Math.max(most, map.cost.triangles);
    }
    const mid = (l: number[]) => +([...l].sort((p, q) => p - q)[l.length >> 1] ?? 0).toFixed(1);
    out[name] = gpu ? { chip: mid(chip) } : { js: mid(js), worst: +Math.max(...js).toFixed(1), signs: mid(sign), calls: Math.round(calls), kTriangles: Math.round(triangles / 1000), mostK: Math.round(most / 1000) };
  }
  steps.sort((a, b) => b - a);
  out.longestSteps = steps.slice(0, 6).map((s) => Math.round(s));
  return out;
};
