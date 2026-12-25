import * as T from 'three';

import { clamp, hash01, mix } from '../../engine/math';
import type { QualityProfile } from '../../engine/quality';
import type { TrackDef } from '../../engine/tracks';
import { pointAt, type Track } from '../../engine/trackGeometry';
import type { RGB } from '../materials';
import { lampAt, lampCount, lampRow } from '../shading';
import { inStand } from '../trackDressing';
import { Blocks } from './blocks';
import { fbm, RIVER_LEVEL, vnoise, type Land } from './ground';
import type { Pose, Scenery, Tones } from './kit';
import { ribbonFits, type Ribbon } from './surfaces';

/**
 * The six worlds: what stands, walks, drives, flies and swims where. Everything is placed from the track itself (offsets from the
 * barrier) in layers: the edge of the road, the strip behind it, the middle ground, landmarks; the horizon is in the sky picture. A place
 * is taken once, never on the road or in the grandstand, and people only walk where there is ground behind the barrier.
 */

const HALF_PI = Math.PI / 2;

export class Site {
  readonly def: TrackDef;
  readonly track: Track;
  readonly land: Land;
  readonly s: Scenery;
  readonly q: QualityProfile;
  readonly blocks = new Blocks();
  readonly ribbons: Ribbon[] = [];
  private readonly grid = new Map<number, { x: number; z: number; r: number }[]>();
  constructor(def: TrackDef, track: Track, land: Land, s: Scenery, q: QualityProfile) {
    this.def = def;
    this.track = track;
    this.land = land;
    this.s = s;
    this.q = q;
  }
  index(s: number): number {
    return ((Math.floor(s / this.track.spacing) % this.track.n) + this.track.n) % this.track.n;
  }
  /** Point `off` m outside the barrier on `side` (1 right). `yaw`: driving direction; `face`: turns a model's front to the road. */
  at(s: number, side: number, off: number) {
    const p = pointAt(this.track, s);
    const lat = side * (p.width / 2 + this.track.shape.shoulder + off);
    const yaw = Math.atan2(p.tx, p.tz);
    return { x: p.x - p.tz * lat, z: p.z + p.tx * lat, y: p.y, yaw, face: yaw + side * HALF_PI, tx: p.tx, tz: p.tz };
  }
  clear(x: number, z: number, r: number): boolean {
    const n = this.land.nearest(x, z);
    return n.d > this.track.width[n.i]! / 2 + this.track.shape.shoulder + r && !inStand(this.track, n.i, n.d, r);
  }
  private cells(x: number, z: number, r: number, fn: (key: number) => boolean | void): boolean {
    for (let a = Math.floor((x - r) / 32); a <= Math.floor((x + r) / 32); a++) for (let b = Math.floor((z - r) / 32); b <= Math.floor((z + r) / 32); b++) if (fn(a * 4096 + b)) return true;
    return false;
  }
  free(x: number, z: number, r: number): boolean {
    return !this.cells(x, z, r, (key) => this.grid.get(key)?.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + r) ** 2));
  }
  take(x: number, z: number, r: number): void {
    const t = { x, z, r };
    this.cells(x, z, r, (key) => {
      const l = this.grid.get(key);
      if (l) l.push(t);
      else this.grid.set(key, [t]);
    });
  }
  /** Lowest and highest ground under a round foot. */
  foot(x: number, z: number, r: number): [number, number] {
    let lo = Infinity,
      hi = -Infinity;
    for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as const) {
      const h = this.land.heightAt(x + a * r, z + b * r);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return [lo, hi];
  }
  /** Level of the sea, lake or river (its sheet covers only its own rectangle: `waterAt`). */
  get water(): number {
    return this.land.water[0]?.level ?? -1000;
  }
  waterAt(x: number, z: number): number {
    const s = this.land.water[0];
    return s && x > s.minx && x < s.maxx && z > s.minz && z < s.maxz ? s.level : -1000;
  }
  /** Stands on the land if there is room; false where there is none. */
  stand(model: string, x: number, z: number, yaw: number, scale = 1, o: { r?: number; steep?: number; sink?: number; minY?: number; gap?: number } = {}): boolean {
    const b = this.s.size(model);
    const r = o.r ?? (Math.min(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * scale;
    const wide = (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * scale;
    if (!this.clear(x, z, wide + (o.gap ?? 1)) || !this.free(x, z, r)) return false;
    const [lo, hi] = this.foot(x, z, r);
    if (lo < (o.minY ?? this.waterAt(x, z) + 0.6) || hi - lo > (o.steep ?? 0.45) * r * 2 + 0.6) return false;
    this.take(x, z, r);
    this.s.put(model, x, lo - (o.sink ?? 0.15), z, yaw, scale);
    return true;
  }
  /** Along both sides of the lap: `step` m apart, `from`..`from + spread` m behind the barrier. */
  scatter(models: readonly string[], step: number, from: number, spread: number, chance: number, seed: number, o: { scale?: readonly [number, number]; steep?: number; sink?: number; face?: boolean; minY?: number; side?: number; where?: (i: number, side: number, x: number, z: number) => boolean } = {}): void {
    let k = 0;
    for (let s = step / 2; s < this.track.length; s += step) {
      const i = this.index(s);
      for (const side of o.side ? [o.side] : [-1, 1]) {
        k++;
        if (hash01(k * 3.71 + seed) > chance * (0.35 + 0.65 * this.q.propDensity) || this.track.tunnel[i]) continue;
        const model = models[Math.floor(hash01(k * 9.13 + seed) * models.length)]!;
        const scale = mix(o.scale?.[0] ?? 0.9, o.scale?.[1] ?? 1.1, hash01(k * 5.7 + seed));
        const b = this.s.size(model);
        const wide = (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * scale;
        const p = this.at(s, side, from + wide + spread * hash01(k * 1.93 + seed) ** 1.3);
        if (o.where && !o.where(i, side, p.x, p.z)) continue;
        this.stand(model, p.x, p.z, o.face ? p.face + (hash01(k * 4.4 + seed) - 0.5) * 0.4 : hash01(k * 6.1 + seed) * 6.28, scale, o);
      }
    }
  }
  /** Buildings wall to wall: their fronts `front(i)` m behind the barrier, `gap` m between them. */
  row(models: readonly string[], side: number, front: (i: number) => number, gap: number, seed: number, o: { scale?: number; y?: number; where?: (i: number) => boolean; skip?: number; blind?: boolean; signs?: boolean } = {}): void {
    let k = 0;
    for (let s = 4; s < this.track.length - 4; k++) {
      const i = this.index(s);
      const model = models[Math.floor(hash01(k * 7.77 + seed) * models.length)]!;
      const b = this.s.size(model);
      const sc = o.scale ?? 1;
      const w = (b.max.x - b.min.x) * sc,
        d = (b.max.z - b.min.z) * sc;
      const mid = s + w / 2;
      const j = this.index(mid);
      s += Math.max(6, w * 0.5);
      if ((o.where && !o.where(i)) || hash01(k * 2.9 + seed) < (o.skip ?? 0)) continue;
      const p = this.at(mid, side, front(j) + d / 2);
      const r = Math.min(w, d) / 2;
      if (!this.clear(p.x, p.z, Math.min(front(j) - 0.5, r) + r * 0.6) || !this.free(p.x, p.z, r + gap / 2)) continue;
      this.take(p.x, p.z, r + gap / 2);
      let y = o.y ?? 0;
      if (o.y === undefined) {
        const [lo, hi] = this.foot(p.x, p.z, r);
        if (lo < this.waterAt(p.x, p.z) + 0.7 || hi - lo > 5) continue;
        y = lo - 0.2;
      }
      this.s.put(model, p.x, y - Math.min(0, b.min.y) * sc, p.z, p.face + (o.blind ? Math.floor(hash01(k) * 4) * HALF_PI : 0), sc);
      if (o.signs && hash01(k * 4.7 + seed) < 0.72) {
        // Neon over the shops, and upright signs that stick out and face the cars.
        const n = Math.floor(hash01(k * 8.3) * 8);
        if (hash01(k * 6.1) < 0.45) {
          const f = this.at(mid, side, front(j) - 0.25);
          const width = Math.min(w * 0.62, 9);
          this.s.sign(f.x, y + 5.2 + hash01(k) * 1.6, f.z, f.face, width, width * 0.25, n);
        } else {
          const f = this.at(mid - w * 0.36, side, front(j) - 1.5);
          this.s.sign(f.x, y + 9.5 + 4 * hash01(k), f.z, f.yaw + Math.PI, 1.7, 6.8, n, true);
        }
      }
      s = mid + w / 2 + gap;
    }
  }
  /** People beside the road: standing in small groups that face each other, or walking up and down. */
  crowd(step: number, side: number, from: number, to: number, seed: number, o: { y?: number; walkers?: number; where?: (i: number) => boolean } = {}): void {
    const idle = this.s.people('idle'),
      walk = this.s.people('walk');
    let k = seed * 17;
    const life = this.q.life;
    const yOf = (x: number, z: number, road: number) => (o.y === undefined ? this.land.heightAt(x, z) : road + o.y);
    for (let s = step / 2; s < this.track.length - 20; s += step) {
      const i = this.index(s);
      k++;
      if (hash01(k * 2.17) > life * 0.8 || this.track.tunnel[i] || this.track.bridge[i] || (o.where && !o.where(i))) continue;
      const off = mix(from, to, hash01(k * 5.31));
      if (hash01(k * 9.7) < (o.walkers ?? 0.5) && walk) {
        const long = 9 + 14 * hash01(k * 3.3);
        const a = this.at(s, side, off),
          b = this.at(s + long, side, off);
        const j = this.index(s + long);
        if (this.track.tunnel[j] || this.track.bridge[j] || !this.clear(a.x, a.z, 1.2) || !this.clear(b.x, b.z, 1.2) || !this.free(a.x, a.z, 0.4) || !this.free(b.x, b.z, 0.4) || !this.free((a.x + b.x) / 2, (a.z + b.z) / 2, 0.4)) continue;
        const ya = yOf(a.x, a.z, a.y),
          yb = yOf(b.x, b.z, b.y);
        if (o.y === undefined && (ya < this.waterAt(a.x, a.z) + 0.5 || yb < this.waterAt(b.x, b.z) + 0.5 || Math.abs(ya - yb) > 2.4)) continue;
        this.s.walker(k, a.x, ya, a.z, b.x, yb, b.z);
        if (hash01(k * 1.7) < 0.45) this.s.walker(k + 3, a.x + 0.7 * a.tz * side, ya, a.z - 0.7 * a.tx * side, b.x + 0.7 * b.tz * side, yb, b.z - 0.7 * b.tx * side);
      } else if (idle) this.group(s, side, off, 1 + Math.floor(hash01(k * 7.9) * 3.4), k, o.y);
    }
  }
  group(s: number, side: number, off: number, n: number, seed: number, up?: number): void {
    const idle = this.s.people('idle');
    const c = this.at(s, side, off);
    if (!idle || !this.clear(c.x, c.z, 1.4) || !this.free(c.x, c.z, 0.9)) return;
    this.take(c.x, c.z, 0.9);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 6.28 + hash01(seed) * 6.28,
        r = n > 1 ? 0.62 + 0.1 * n : 0;
      const x = c.x + Math.sin(a) * r,
        z = c.z + Math.cos(a) * r;
      const y = up === undefined ? this.land.heightAt(x, z) : c.y + up;
      if (up === undefined && y < this.waterAt(x, z) + 0.4) continue;
      // Alone: watches the race. In a group: they look at each other.
      this.s.put(`idle${Math.floor(hash01(seed * 1.3 + j * 7) * idle)}`, x, y, z, n > 1 ? a + Math.PI + (hash01(seed + j) - 0.5) * 0.7 : c.face + (hash01(seed * 3) - 0.5));
    }
  }
  chunk(s: number, size = 120): number {
    return Math.floor((((s % this.track.length) + this.track.length) % this.track.length) / size);
  }
  /** Trees by the road: `rows` per step, from the barrier to `spread` m, cells of the plant sheet with sizes (width, height). */
  trees(step: number, rows: number, from: number, spread: number, kinds: readonly { cell: number; w: number; h: number; p: number }[], seed: number, o: { minY?: number; clump?: number; where?: (i: number, side: number) => boolean } = {}): void {
    let k = 0;
    for (let s = 0; s < this.track.length; s += step) {
      const i = this.index(s);
      for (const side of [-1, 1]) {
        for (let r = 0; r < rows; r++) {
          k++;
          if (hash01(k * 1.37 + seed) > this.q.propDensity || (o.where && !o.where(i, side))) continue;
          const p = this.at(s + step * hash01(k * 3.3 + seed), side, from + spread * hash01(k * 2.71 + seed) ** 1.55);
          if (o.clump && fbm(p.x / 38 + seed, p.z / 38) < o.clump) continue;
          this.plant(this.chunk(s), p.x, p.z, kinds, k * 1.1 + seed, o.minY);
        }
      }
    }
  }
  plant(chunk: number, x: number, z: number, kinds: readonly { cell: number; w: number; h: number; p: number }[], k: number, minY = this.waterAt(x, z) + 0.8): boolean {
    let u = hash01(k * 9.77),
      kind = kinds[0]!;
    for (const q of kinds) {
      kind = q;
      if ((u -= q.p) < 0) break;
    }
    if (!this.clear(x, z, kind.w * 0.28) || !this.free(x, z, 1.2)) return false;
    const y = this.land.heightAt(x, z);
    if (y < minY) return false;
    const g = 0.72 + 0.56 * hash01(k * 4.13);
    this.take(x, z, 1);
    this.s.tree(chunk, kind.cell, x, y - 0.3 * g, z, kind.w * g, kind.h * g, hash01(k * 6.1) * Math.PI);
    return true;
  }
  /** Undergrowth right behind the barrier, thinning out with distance. */
  tufts(step: number, rows: number, spread: number, high: readonly [number, number, number, number], seed: number, o: { from?: number; minY?: number; where?: (i: number, side: number) => boolean } = {}): void {
    let k = 0;
    const density = this.q.plants;
    for (let s = 0; s < this.track.length; s += step) {
      const i = this.index(s);
      if (this.track.tunnel[i] || this.track.bridge[i]) continue;
      for (const side of [-1, 1]) {
        if (o.where && !o.where(i, side)) continue;
        for (let r = 0; r < rows * Math.max(1, density); r++) {
          k++;
          if (hash01(k * 1.91 + seed) > density) continue;
          const p = this.at(s + step * hash01(k * 2.3 + seed), side, (o.from ?? 1.3) + spread * hash01(k * 3.17 + seed) ** 2);
          const patch = vnoise(p.x / 13 + seed, p.z / 13);
          const row = Math.min(3, Math.floor((patch * 0.75 + 0.25 * hash01(k * 5.9)) * 4.4));
          const y = this.land.heightAt(p.x, p.z);
          if (y < (o.minY ?? this.waterAt(p.x, p.z) + 0.7) || !this.clear(p.x, p.z, 1) || !this.free(p.x, p.z, 0.5)) continue;
          const h = high[row]! * (0.7 + 0.6 * hash01(k * 7.7));
          this.s.tuft(this.chunk(s, 60), row, p.x, y - 0.08, p.z, h * 4, h, p.yaw + (hash01(k * 8.3) - 0.5) * 1.5 + HALF_PI * Math.floor(hash01(k) * 1.4));
        }
      }
    }
  }
  /** Goes round (or along an ellipse) for ever. */
  circle(model: string, x: number, y: number, z: number, rx: number, rz: number, speed: number, phase: number, scale = 1, wave = 0, bank = 0): void {
    const w = speed / Math.max(rx, rz);
    this.s.mover(model, (t, p) => {
      const a = t * w + phase;
      p.x = x + Math.cos(a) * rx;
      p.z = z + Math.sin(a) * rz;
      p.y = y + wave * Math.sin(t * 0.9 + phase * 7);
      p.yaw = Math.atan2(-Math.sin(a) * rx * Math.sign(w), Math.cos(a) * rz * Math.sign(w));
      p.pitch = bank * Math.sin(t * 0.7 + phase);
      p.scale = scale;
    });
  }
  /** Straight from A to B again and again, `gap` seconds hidden in between; grows in and shrinks out at the ends. */
  shuttle(model: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number, speed: number, phase: number, scale = 1): void {
    const L = Math.hypot(bx - ax, by - ay, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    this.s.mover(model, (t, p) => {
      const d = (t * speed + phase * L) % L;
      const k = d / L;
      p.x = mix(ax, bx, k);
      p.y = mix(ay, by, k) + 0.25 * Math.sin(t * 1.3 + phase * 20) * (scale > 1.5 ? 1 : 0);
      p.z = mix(az, bz, k);
      p.yaw = yaw;
      p.pitch = 0;
      p.scale = scale * clamp(Math.min(d, L - d) / 12);
    });
  }
  /** Traffic along the road's own course: between `s0` and `s1`, `lat` m outside the barrier, against the race with `dir` -1. */
  traffic(models: readonly string[], s0: number, s1: number, side: number, lat: number, up: number, dir: number, speed: number, every: number, seed: number): void {
    const L = s1 - s0;
    const n = Math.floor((L / every) * Math.min(1.2, this.q.life));
    for (let k = 0; k < n; k++) {
      const model = models[Math.floor(hash01(k * 3.9 + seed) * models.length)]!;
      const phase = (k + 0.6 * hash01(k * 1.7 + seed)) / n;
      this.s.mover(model, (t, p) => {
        const d = (((phase * L + t * speed) % L) + L) % L;
        const a = this.at(dir > 0 ? s0 + d : s1 - d, side, lat);
        p.x = a.x;
        p.z = a.z;
        p.y = a.y + up;
        p.yaw = dir > 0 ? a.yaw : a.yaw + Math.PI;
        p.pitch = 0;
        p.scale = clamp(Math.min(d, L - d) / 8);
      });
    }
  }
  /** Pieces of the lap (metres) on which `ok` holds for at least `min` m. */
  runs(ok: (i: number) => boolean, min: number): [number, number][] {
    const out: [number, number][] = [];
    let from = -1;
    for (let i = 0; i <= this.track.n; i++) {
      const yes = i < this.track.n && ok(i);
      if (yes && from < 0) from = i;
      if (!yes && from >= 0) {
        const a = from * this.track.spacing,
          b = i * this.track.spacing;
        if (b - a >= min) out.push([a, b]);
        from = -1;
      }
    }
    return out;
  }
  lamps(tone: RGB, size: number): void {
    const row = lampRow(this.def.look);
    if (!row) return;
    for (let k = 0; k < lampCount(row, this.track); k++) {
      const l = lampAt(row, this.track, k);
      if (this.track.tunnel[this.index(l.s)]) continue;
      const p = this.at(l.s, l.side, 1.6),
        h = this.at(l.s, l.side, -row.reach);
      this.s.put('lamp', p.x, p.y - 0.1, p.z, p.face);
      this.take(p.x, p.z, 0.5);
      this.s.glow(h.x, h.y + row.height - 0.15, h.z, size, tone);
    }
  }
}

const CARS = ['taxi', 'taxi', 'suv', 'lux', 'hatch', 'ev', 'red', 'van', 'bus'];

function city(w: Site): void {
  const { track, land, s, q } = w;
  const wide: Record<number, Uint8Array> = {};
  for (const side of [1, -1]) {
    const flags = new Uint8Array(track.n);
    for (const [a, b] of w.runs((i) => ribbonFits(track, land, i, side, 24), 70)) for (let m = a; m < b; m += track.spacing) flags[w.index(m)] = 1;
    wide[side] = flags;
    const has = (i: number) => flags[i] === 1;
    w.ribbons.push(
      { kind: 0, side: side as 1 | -1, from: 0.72, to: 5.6, up: 0.12, where: () => true },
      { kind: 1, side: side as 1 | -1, from: 5.6, to: 17.2, up: 0, where: has },
      { kind: 0, side: side as 1 | -1, from: 17.2, to: 23.5, up: 0.12, where: has },
      { kind: 0, side: side as 1 | -1, from: 5.6, to: 9, up: 0.12, where: (i) => !has(i) },
    );
    for (const [a, b] of w.runs(has, 70)) {
      w.traffic(CARS, a, b, side, 5.6 + 4.9, 0.02, 1, 10.5, 34, side * 3 + a);
      w.traffic(CARS, a, b, side, 5.6 + 9.2, 0.02, -1, 9.5, 38, side * 5 + a);
      for (let m = a + 5, k = 0; m < b - 5; m += 6, k++) {
        if (hash01(k * 3.1 + a) > 0.62 * q.life || (m % 96) < 8) continue;
        const p = w.at(m, side, 5.6 + 1.35);
        s.put(CARS[Math.floor(hash01(k * 5.7 + a) * 7)]!, p.x, p.y + 0.02, p.z, p.yaw + (hash01(k) < 0.2 ? Math.PI : 0));
      }
    }
    const front = (i: number) => (has(i) ? 22 : 7.4);
    // Shops, cafes, hotels and houses at the street; offices behind them; towers over the roofs.
    w.row(['shops', 'cafe', 'brick', 'paris', 'corner', 'apart', 'store', 'theater', 'midrise', 'nyc', 'shops', 'cafe'], side, front, 1.2, side * 11 + 40, { y: 0, skip: 0.04, signs: true });
    w.row(['office2', 'nyc', 'hongkong', 'midrise', 'glass', 'tower'], side, (i) => front(i) + 24, 5, side * 7 + 90, { y: 0, skip: 0.25, blind: true });
    // Things on the pavement.
    for (let m = 6, k = side * 1000; m < track.length; m += 5.4, k++) {
      const i = w.index(m);
      const h = hash01(k * 2.33);
      const near = w.at(m, side, 3.9),
        kerb = w.at(m, side, 4.9);
      const up = 0.12;
      const put = (model: string, p: { x: number; y: number; z: number }, yaw: number, r: number) => {
        if (!w.clear(p.x, p.z, 0.9) || !w.free(p.x, p.z, r)) return;
        w.take(p.x, p.z, r);
        s.put(model, p.x, p.y + up, p.z, yaw);
      };
      if (k % 3 === 0 && h < 0.35 + 0.6 * q.propDensity) {
        if (w.clear(kerb.x, kerb.z, 1) && w.free(kerb.x, kerb.z, 0.6)) {
          w.take(kerb.x, kerb.z, 0.6);
          const palm = hash01(k * 3.3);
          s.tree(w.chunk(m), palm < 0.4 ? 0 : palm < 0.8 ? 3 : 1, kerb.x, up, kerb.z, 4.6 + 1.6 * palm, 6.2 + 2 * palm, h * 3);
          s.tuft(w.chunk(m, 60), 0, kerb.x, up - 0.05, kerb.z, 2.2, 0.55, near.yaw + HALF_PI);
        }
      } else if (h < 0.1) put('bench', near, near.face, 0.9);
      else if (h < 0.16) put('trash', kerb, near.face, 0.4);
      else if (h < 0.2) put('hydrant', kerb, near.face, 0.4);
      else if (h < 0.235) put('kiosk', near, near.face, 1.5);
      else if (h < 0.26) put('vending', near, near.face, 0.7);
      else if (h < 0.29 && has(i)) put('busstop', kerb, near.face + Math.PI, 1.9);
      else if (h < 0.31) put('foodtruck', w.at(m, side, 3.4), near.yaw, 3);
      if (has(i) && k % 4 === 0) {
        const far = w.at(m, side, 18);
        if (k % 8 === 0) {
          s.put('lamp', far.x, far.y + up, far.z, far.face + Math.PI);
          s.glow(far.x - (far.x - near.x) * 0.2, 8.7, far.z - (far.z - near.z) * 0.2, 3.6, [2.0, 1.3, 0.7]);
        } else s.tree(w.chunk(m), 3, far.x, up, far.z, 4, 5.8, h * 3);
      }
      if (has(i) && m % 96 < 5.4) {
        const l = w.at(m, side, 5.1),
          r = w.at(m + 4, side, 17.7);
        put('lights', l, near.yaw, 0.4);
        s.put('lights', r.x, r.y + up, r.z, near.yaw + Math.PI);
        s.glow(l.x, 4.6, l.z, 1.3, [0.3, 2.2, 0.8]);
      }
    }
    w.crowd(4.8, side, 1.6, 4.4, side + 3, { y: 0.12, walkers: 0.62 });
    w.crowd(9, side, 18.4, 21.3, side + 8, { y: 0.12, walkers: 0.7, where: has });
  }
  skylineBlocks(w, { near: 0, step: 19, first: 62, rows: 3, low: 34, high: 120, ring: 70, ringLow: 90, ringHigh: 230 });
  // Footbridges and an elevated railway across the race.
  const steel: RGB = [0.2, 0.21, 0.25];
  for (const m of [430, 1010, 1420]) {
    const p = pointAt(track, m);
    const yaw = Math.atan2(p.tx, p.tz);
    const half = p.width / 2 + track.shape.shoulder + 4.6;
    s.box(half * 2, 0.5, 3.4, p.x, 7.0, p.z, steel, yaw);
    for (const e of [-1.7, 1.7]) {
      s.box(half * 2, 1.2, 0.08, p.x + p.tx * e, 7.85, p.z + p.tz * e, [0.12, 0.16, 0.2], yaw);
      s.bar(half * 2, 0.09, 0.1, p.x + p.tx * e, 6.86, p.z + p.tz * e, e < 0 ? [0.5, 2.6, 4] : [4, 0.5, 2.2], yaw);
    }
    for (const side of [-1, 1]) {
      const l = w.at(m, side, 4.3);
      s.box(0.7, 7, 3, l.x, 3.5, l.z, steel, yaw);
      w.take(l.x, l.z, 2.4);
    }
    s.sign(p.x - p.tx * 1.85, 7.9, p.z - p.tz * 1.85, yaw + Math.PI, 9, 1.7, Math.round(m), false, true);
  }
  w.lamps([2.2, 1.45, 0.8], 5.2);
}

/** Plain towers behind the modelled ones, with signs and screens on the first row's fronts. */
function skylineBlocks(w: Site, o: { near: number; step: number; first: number; rows: number; low: number; high: number; ring: number; ringLow: number; ringHigh: number; screens?: boolean }): void {
  const { track, s, q } = w;
  let k = 0;
  for (let m = 0; m < track.length; m += o.step) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < o.rows; row++) {
        k++;
        if (hash01(k * 3.1) > 0.3 + 0.7 * q.propDensity) continue;
        const a = 16 + 17 * hash01(k * 1.3),
          d = 15 + 14 * hash01(k * 1.7);
        const off = o.near + (row ? o.first + (row - 1) * 34 : o.first * 0.55) + d / 2 + 8 * hash01(k * 2.9);
        const p = w.at(m, side, off);
        const r = Math.hypot(a, d) / 2;
        if (!w.clear(p.x, p.z, r + 1) || !w.free(p.x, p.z, r * 0.8)) continue;
        w.take(p.x, p.z, r * 0.8);
        const h = o.low + (o.high - o.low) * hash01(k * 5.3) ** 1.7 * (0.55 + 0.25 * row);
        const f = Math.floor(hash01(k * 8.9) * 6);
        const pod = 8 + 6 * hash01(k * 6.1),
          inset = 0.72 + 0.2 * hash01(k * 2.2);
        w.blocks.add(f, p.x, -0.05, p.z, p.yaw, d, pod, a);
        w.blocks.add(f, p.x, pod - 0.05, p.z, p.yaw, d * inset, h - pod, a * inset);
        if (h > 45) w.blocks.add(f, p.x, h - 0.05, p.z, p.yaw, d * inset * 0.6, 6 + 11 * hash01(k * 3.9), a * inset * 0.6);
        if (row > 0 || hash01(k * 7.7) > 0.7) continue;
        const face = w.at(m, side, off - (d * inset) / 2 - 0.3);
        const screen = o.screens && hash01(k * 4.1) < 0.6;
        const width = a * inset * 0.8;
        const at = screen ? 30 + 34 * hash01(k * 9.9) : pod + 6 + 10 * hash01(k * 9.9);
        if (at + width * 0.3 < h) s.sign(face.x, at, face.z, face.face, width, width * (screen ? 0.62 : 0.26), Math.floor(hash01(k * 8.3) * 8), false, screen || hash01(k * 2.7) < 0.4);
      }
    }
  }
  const c = middle(track);
  const n = Math.round(o.ring * (0.4 + 0.6 * q.propDensity));
  for (let j = 0; j < n; j++) {
    const a = (j / n) * Math.PI * 2 + hash01(j * 3.3) * 0.2,
      r = 0.62 + 0.55 * hash01(j * 7.7);
    const x = c.x + Math.cos(a) * (c.rx + 170) * r,
      z = c.z + Math.sin(a) * (c.rz + 170) * r,
      b = 24 + 22 * hash01(j * 2.1),
      h = o.ringLow + (o.ringHigh - o.ringLow) * hash01(j * 1.9) ** 1.7;
    if (!w.clear(x, z, 32) || !w.free(x, z, b * 0.7)) continue;
    w.take(x, z, b * 0.7);
    const f = [0, 1, 4, 5][j % 4]!;
    w.blocks.add(f, x, -0.05, z, hash01(j) * 3, b, h, b * 0.85);
    w.blocks.add(f, x, h - 0.05, z, hash01(j) * 3, b * 0.66, 12 + 26 * hash01(j * 4.7), b * 0.56);
  }
}
function middle(track: Track) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < track.n; i++) {
    x0 = Math.min(x0, track.x[i]!); x1 = Math.max(x1, track.x[i]!);
    z0 = Math.min(z0, track.z[i]!); z1 = Math.max(z1, track.z[i]!);
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 };
}

function neo(w: Site): void {
  const { track, land, s, q } = w;
  const c = middle(track);
  const Y = track.y[0]!;
  // Decks beside the motorway: squares in the air with people, machines and holograms.
  for (const side of [1, -1] as const) {
    const deck = (i: number) => !track.tunnel[i] && vnoise((i * track.spacing) / 95 + side * 9, 3) > 0.42 && ribbonFits(track, land, i, side, 12);
    const flags = new Uint8Array(track.n);
    for (const [a, b] of w.runs(deck, 40)) for (let m = a; m < b; m += track.spacing) flags[w.index(m)] = 1;
    const has = (i: number) => flags[i] === 1;
    w.ribbons.push({ kind: 3, side, from: 0.72, to: 10.5, up: 0.05, where: has });
    for (const [a, b] of w.runs(has, 40)) {
      for (let m = a + 4, k = Math.round(a) + side; m < b - 4; m += 7, k++) {
        const h = hash01(k * 2.33);
        const p = w.at(m, side, 8.6),
          e = w.at(m, side, 5.2);
        const put = (model: string, t: { x: number; y: number; z: number }, yaw: number, r: number, scale = 1) => {
          if (!w.clear(t.x, t.z, 1) || !w.free(t.x, t.z, r)) return false;
          w.take(t.x, t.z, r);
          s.put(model, t.x, t.y + 0.05, t.z, yaw, scale);
          return true;
        };
        if (k % 5 === 0 && put('projector', e, 0, 1.6, 1.1)) s.holo(e.x, e.y + 4.6, e.z, p.yaw + Math.PI, 7, k % 2 === 0);
        else if (h < 0.16) put('vending', p, p.face, 0.8);
        else if (h < 0.3) put('bench', p, p.face, 0.9);
        else if (h < 0.4) put('generator', p, p.face, 2.2, 0.42);
        else if (h < 0.5) put(hash01(k) < 0.5 ? 'hover' : 'police', w.at(m, side, 3.6), p.yaw + Math.PI * Math.round(h * 20), 2.6);
        else if (h < 0.72 * q.propDensity + 0.2) {
          s.tree(w.chunk(m), k % 2 ? 0 : 3, p.x, p.y, p.z, 4.4, 6, h * 3);
          s.tuft(w.chunk(m, 60), k % 4, p.x, p.y, p.z, 3.4, 0.85, p.yaw + HALF_PI);
        }
      }
      // Legs of the deck down to the ground.
      for (let m = a + 8; m < b; m += 36) {
        const p = w.at(m, side, 5.6);
        s.box(1.6, Y - 0.5, 1.6, p.x, (Y - 0.5) / 2, p.z, [0.16, 0.17, 0.24], p.yaw);
      }
    }
    w.crowd(6, side, 1.8, 8, side + 13, { y: 0.05, walkers: 0.6, where: has });
    w.row(['cyber', 'glass', 'hongkong', 'office2', 'cyber', 'tower', 'hongkong'], side, () => 16, 30, side * 5 + 300, { y: 0, skip: 0.3 });
    w.row(['farm', 'spiral', 'tower', 'farm', 'glass', 'shard', 'hongkong'], side, () => 86, 26, side * 3 + 500, { y: 0, skip: 0.1, blind: true });
    // Flying traffic above the race, both ways, in two levels.
    w.traffic(['flying', 'evtol', 'hover', 'police', 'concept', 'flying'], 0, track.length, side, 6, 17, side, 24, 95, side * 9 + 70);
    w.traffic(['flying', 'concept', 'evtol'], 0, track.length, side, 24, 33, -side, 31, 120, side * 4 + 31);
  }
  skylineBlocks(w, { near: 6, step: 23, first: 30, rows: 3, low: 38, high: 190, ring: 80, ringLow: 120, ringHigh: 360, screens: true });
  // Two high roads across the district, with their own traffic.
  const steel: RGB = [0.13, 0.14, 0.2];
  for (const [ax, az, bx, bz, y] of [[c.x - c.rx - 380, c.z + 95, c.x + c.rx + 380, c.z - 130, 44], [c.x - 150, c.z - c.rz - 380, c.x + 110, c.z + c.rz + 380, 60]] as const) {
    const L = Math.hypot(bx - ax, bz - az),
      yaw = Math.atan2(bx - ax, bz - az);
    const mx = (ax + bx) / 2,
      mz = (az + bz) / 2;
    s.box(12, 1.2, L, mx, y, mz, steel, yaw);
    for (const e of [-6, 6]) {
      const ox = Math.cos(yaw) * e,
        oz = -Math.sin(yaw) * e;
      s.box(0.3, 1.1, L, mx + ox, y + 1.1, mz + oz, [0.1, 0.1, 0.16], yaw);
      s.bar(0.12, 0.16, L, mx + ox * 1.03, y + 0.5, mz + oz * 1.03, e < 0 ? [0.2, 2.6, 4.4] : [3.8, 0.4, 2.8], yaw);
    }
    for (let d = 20; d < L; d += 58) {
      const x = ax + ((bx - ax) * d) / L,
        z = az + ((bz - az) * d) / L;
      if (w.clear(x, z, 5) && w.free(x, z, 2)) s.box(3, y, 4.2, x, y / 2, z, steel, yaw);
    }
    const n = Math.round(9 * q.life);
    for (let k = 0; k < n; k++) {
      const dir = k % 2 ? 1 : -1,
        ox = Math.cos(yaw) * 2.8 * dir,
        oz = -Math.sin(yaw) * 2.8 * dir;
      const from = [ax + ox, az + oz],
        to = [bx + ox, bz + oz];
      const [f, t] = dir > 0 ? [from, to] : [to, from];
      w.shuttle(['hover', 'concept', 'police', 'hover'][k % 4]!, f[0]!, y + 0.7, f[1]!, t[0]!, y + 0.7, t[1]!, 26 + 5 * hash01(k), k / n);
    }
  }
  // Rings to drive past, reactors and landing pads as landmarks; ships and search lights over everything.
  w.scatter(['portal', 'reactor'], 210, 20, 40, 1, 61, { steep: 9 });
  for (let k = 0; k < 9; k++) {
    const p = w.at(140 + k * 240, k % 2 ? 1 : -1, 26);
    if (w.clear(p.x, p.z, 12) && w.free(p.x, p.z, 9)) {
      w.take(p.x, p.z, 9);
      s.box(3.4, Y + 5, 3.4, p.x, (Y + 5) / 2, p.z, steel);
      s.put('pad', p.x, Y + 5, p.z, p.face, 0.9);
      s.put(k % 2 ? 'evtol' : 'flying', p.x, Y + 7.6, p.z, p.yaw + k);
    }
  }
  for (let k = 0; k < 4; k++) w.circle('dropship', c.x + (k % 2 ? 90 : -90), 78 + k * 16, c.z + (k < 2 ? 60 : -80), 150 + k * 40, 190 + k * 20, 17 * (k % 2 ? 1 : -1), k * 1.7, 1.8);
  for (let k = 0; k < 10; k++) {
    const a = k * 0.63,
      p = w.at((k * track.length) / 10, k % 2 ? 1 : -1, 70);
    s.shaft(p.x, 40, p.z, new T.Vector3(Math.cos(a * 3) * 70, 190, Math.sin(a * 3) * 70), 9, k % 2 ? [0.2, 0.5, 0.9] : [0.7, 0.25, 0.8], true);
  }
  // Big holograms over the road's edge.
  for (let m = 170, k = 0; m < track.length - 60; m += 330, k++) {
    const p = w.at(m, k % 2 ? 1 : -1, 13);
    if (!track.tunnel[w.index(m)]) s.holo(p.x, Y + 20, p.z, p.yaw + Math.PI + (k % 2 ? 0.25 : -0.25), 24, k % 2 === 1);
  }
  w.lamps([1.2, 1.7, 2.4], 4.6);
}

const isWater = (w: Site, x: number, z: number, deep: number) => w.land.heightAt(x, z) < w.water - deep;

function coast(w: Site): void {
  const { track, land, s, q } = w;
  const inner = land.insideLoop(w.at(100, 1, 20).x, w.at(100, 1, 20).z) ? 1 : -1;
  const outer = -inner as 1 | -1;
  const town = (i: number) => track.x[i]! < 90 && !track.bridge[i] && !track.tunnel[i];
  const quay = (i: number) => !track.bridge[i] && !track.tunnel[i] && vnoise((i * track.spacing) / 150, 7) > 0.36;
  w.ribbons.push({ kind: 0, side: outer, from: 0.6, to: 7.5, up: -0.12, where: town }, { kind: 2, side: inner as 1 | -1, from: 0.6, to: 5.4, up: -0.1, where: quay });
  // The town: cafes and hotels at the promenade, houses up the hill.
  w.row(['coffee', 'icecream', 'seafood', 'greek', 'hotel', 'villa', 'medvilla', 'apartment', 'greek', 'coffee'], outer, () => 9, 2.4, 21, { where: town, skip: 0.06 });
  w.row(['apartment', 'hotel', 'medvilla', 'glassoffice', 'villa', 'greek'], outer, () => 40, 6, 33, { where: town, skip: 0.1 });
  let k = 0;
  for (let m = 0; m < track.length; m += 15) {
    const i = w.index(m);
    for (let r = 0; r < 3; r++) {
      k++;
      if (!town(i) || hash01(k * 1.9) > q.propDensity) continue;
      const p = w.at(m, outer, 72 + 200 * hash01(k * 3.7));
      w.stand(['greek', 'medvilla', 'villa', 'greek', 'cliffhouse'][k % 5]!, p.x, p.z, p.face + hash01(k) - 0.5, 1, { steep: 0.55, sink: 0.6 });
    }
  }
  w.scatter(['villa', 'cliffhouse', 'medvilla', 'hotel', 'apartment'], 74, 12, 26, 0.8, 5, { face: true, side: outer, steep: 0.5, sink: 0.5, where: (i) => !town(i) && !track.bridge[i] });
  // Lagoon: houses on stilts with their walks, a harbour with piers, boats at anchor and under way.
  const wood: RGB = [0.42, 0.3, 0.2];
  for (let m = 60, j = 0; m < track.length; m += 230, j++) {
    const i = w.index(m);
    if (track.bridge[i] || track.tunnel[i]) continue;
    const a = w.at(m, inner, 5),
      b = w.at(m, inner, 62);
    if (!w.clear(b.x, b.z, 30) || !isWater(w, b.x, b.z, 1)) continue;
    const L = 58,
      mx = (a.x + b.x) / 2,
      mz = (a.z + b.z) / 2,
      y = w.water + 1.5;
    s.box(2.8, 0.25, L, mx, y, mz, wood, a.face);
    for (let d = 14; d < L; d += 9) for (const e of [-1.2, 1.2]) s.box(0.24, 5, 0.24, mix(a.x, b.x, d / L) + a.tx * e, y - 2.2, mix(a.z, b.z, d / L) + a.tz * e, [0.3, 0.22, 0.16]);
    for (let d = 20, e = 0; d < L; d += 13, e++) {
      const side = e % 2 ? 1 : -1;
      const x = mix(a.x, b.x, d / L),
        z = mix(a.z, b.z, d / L);
      if (j % 2 === 0) {
        const bx = x + a.tx * side * 9,
          bz = z + a.tz * side * 9;
        if (!w.free(bx, bz, 5) || !w.clear(bx, bz, 9)) continue;
        w.take(bx, bz, 6);
        s.box(1.4, 0.2, 5, x + a.tx * side * 3.4, y, z + a.tz * side * 3.4, wood, a.yaw);
        s.put(e % 3 ? 'bungalow' : 'stilts', bx, y - 1.9, bz, a.yaw + (side > 0 ? Math.PI : 0));
      } else {
        const bx = x + a.tx * side * 6,
          bz = z + a.tz * side * 6;
        w.take(bx, bz, 4);
        s.put(['yacht', 'sailboat', 'tourboat', 'tugboat', 'sailboat'][e % 5]!, bx, w.water - 0.9, bz, a.yaw + (side > 0 ? 0 : Math.PI), e % 5 === 0 ? 0.72 : 0.9);
      }
    }
  }
  const c = middle(track);
  for (let j = 0, n = 0; j < 90 && n < 16; j++) {
    const x = c.x + (hash01(j * 3.9) - 0.5) * (c.rx * 2 + 700),
      z = c.z + (hash01(j * 7.1) - 0.5) * (c.rz * 2 + 700);
    if (!isWater(w, x, z, 2.2) || !w.clear(x, z, 34) || !w.free(x, z, 20)) continue;
    n++;
    w.take(x, z, 20);
    const model = ['yacht', 'sailboat', 'sailboat', 'tourboat'][j % 4]!;
    if (n % 3 === 0 && isWater(w, x + 30, z, 2) && isWater(w, x - 30, z, 2) && isWater(w, x, z + 30, 2) && isWater(w, x, z - 30, 2)) w.circle(model, x, w.water - 0.7, z, 26, 26, 4.5, j, 1, 0.12, 0.02);
    else s.put(model, x, w.water - 0.9, z, hash01(j) * 6.28, 1);
  }
  for (let j = 0; j < 4; j++) w.circle('yacht', c.x, w.water - 0.8, c.z, c.rx + 210 + j * 90, c.rz + 240 + j * 80, 9 * (j % 2 ? 1 : -1), j * 1.9, 1.3, 0.2, 0.02);
  // The lighthouse off the bridge.
  const bridge = w.runs((i) => track.bridge[i] === 1, 20)[0];
  if (bridge) {
    for (const side of [outer, inner]) {
      const p = w.at((bridge[0] + bridge[1]) / 2, side, 84);
      if (!w.clear(p.x, p.z, 40)) continue;
      w.take(p.x, p.z, 26);
      s.put('lighthouse', p.x, Math.max(w.water - 1.5, land.heightAt(p.x, p.z) - 1), p.z, p.face, 1.4);
      break;
    }
    cableBridge(w, bridge[0], bridge[1], 30, [0.85, 0.86, 0.88]);
  }
  // Cliffs and boulders at the water, the beach with everything on it.
  w.scatter(['cliff', 'boulder', 'boulder', 'cliff'], 17, 9, 60, 0.42, 3, { scale: [0.7, 1.5], steep: 3, sink: 2.2, minY: -7, side: outer, where: (i) => !town(i) });
  w.scatter(['boulder'], 19, 14, 40, 0.3, 9, { scale: [0.4, 1.1], steep: 3, sink: 0.8, minY: -4 });
  for (let m = 0; m < track.length; m += 6.5) {
    const i = w.index(m);
    if (track.bridge[i] || track.tunnel[i]) continue;
    for (const side of [inner, outer]) {
      k++;
      if (hash01(k * 2.9) > 0.35 + 0.5 * q.propDensity) continue;
      const p = w.at(m, side, 8 + 22 * hash01(k * 4.3));
      const y = land.heightAt(p.x, p.z);
      if (y < w.water + 0.55 || y > w.water + 3.1 || !w.clear(p.x, p.z, 3) || !w.free(p.x, p.z, 2)) continue;
      w.take(p.x, p.z, 2);
      const sea = p.face + Math.PI;
      const pick = hash01(k * 6.6);
      if (pick < 0.05) s.put('lifeguard', p.x, y - 0.2, p.z, sea);
      else if (pick < 0.62) {
        s.put('umbrella', p.x, y - 0.1, p.z, k);
        for (const e of [-1, 1]) s.put('lounger', p.x + p.tx * e * 1.1, y, p.z + p.tz * e * 1.1, sea + 0.15 * e);
      } else if (q.life > 0.3) w.group(m, side, 8 + 22 * hash01(k * 4.3), 2 + (k % 2), k);
    }
  }
  promenade(w, outer, town, 6.4);
  w.crowd(4.6, outer, 1.6, 5.6, 31, { y: -0.12, walkers: 0.66, where: town });
  w.crowd(10, inner, 1.5, 4.6, 32, { y: -0.1, walkers: 0.7, where: quay });
  for (let j = 0; j < 14 * q.life; j++) {
    const p = w.at((j * track.length) / 14, j % 2 ? 1 : -1, 26);
    w.circle('seagull', p.x, p.y + 9 + (j % 5) * 3, p.z, 14 + (j % 4) * 5, 20, 8, j * 2.1, 2.2, 1.1);
  }
  // Palms as an avenue, then groves; islets get theirs too.
  const palms = [{ cell: 2, w: 5.4, h: 10.8, p: 0.45 }, { cell: 3, w: 5.6, h: 11.2, p: 0.35 }, { cell: 0, w: 6.5, h: 7, p: 0.12 }, { cell: 1, w: 3.4, h: 2.8, p: 0.08 }] as const;
  for (let m = 5; m < track.length; m += 13) for (const side of [-1, 1]) if (hash01(m * 3 + side) < 0.4 + 0.6 * q.propDensity) {
    const p = w.at(m, side, 6.1);
    w.plant(w.chunk(m), p.x, p.z, palms.slice(0, 2), m + side * 7);
  }
  w.trees(11, 3, 9, 95, palms, 2);
  w.trees(16, 4, 60, 260, [{ cell: 0, w: 8, h: 8, p: 0.55 }, { cell: 1, w: 5, h: 4, p: 0.3 }, { cell: 2, w: 5.4, h: 10.8, p: 0.15 }], 6, { where: (i, side) => side === outer || !town(i) });
  w.tufts(3.4, 2, 16, [1.5, 1.0, 1.4, 0.8], 4, { from: 1.2, where: (i, side) => (side === outer ? !town(i) : !quay(i)) });
  w.tufts(5, 2, 14, [1.5, 1.1, 1.5, 0.8], 8, { from: 7.8 });
  w.lamps([1.2, 0.8, 0.45], 2.4);
}
/** Benches, bins, parked cars and small tables along a promenade. */
function promenade(w: Site, side: number, where: (i: number) => boolean, off: number): void {
  for (let m = 9, k = 0; m < w.track.length; m += 7, k++) {
    const i = w.index(m);
    if (!where(i)) continue;
    const h = hash01(k * 4.7),
      p = w.at(m, side, off);
    if (!w.clear(p.x, p.z, 1) || !w.free(p.x, p.z, 0.9)) continue;
    w.take(p.x, p.z, 0.9);
    const y = p.y - 0.12;
    if (h < 0.25) w.s.put('bench', p.x, y, p.z, p.face + Math.PI);
    else if (h < 0.55) {
      w.s.put('bistro', p.x, y, p.z, k);
      w.s.put('umbrella', p.x + 0.1, y, p.z + 0.1, k);
      if (w.q.life > 0.3) w.group(m, side, off - 1.3, 2, k, -0.12);
    } else if (h < 0.62) w.s.put('trash', p.x, y, p.z, p.face);
    else if (h < 0.68) w.s.put('truck', p.x, y, p.z, p.face);
  }
}
/** Pylons with cables over a bridge of the race. */
function cableBridge(w: Site, from: number, to: number, high: number, c: RGB): void {
  const L = to - from;
  for (const k of L > 130 ? [0.25, 0.75] : [0.5]) {
    const m = from + L * k;
    const p = pointAt(w.track, m);
    const yaw = Math.atan2(p.tx, p.tz);
    for (const side of [-1, 1]) {
      const a = w.at(m, side, 1.9);
      const foot = Math.min(w.land.heightAt(a.x, a.z), p.y - 9);
      w.s.box(1.7, high + p.y - foot, 2.6, a.x, (p.y + high + foot) / 2, a.z, c, yaw);
      const reach = L * (L > 130 ? 0.24 : 0.46);
      for (let j = 1; j <= 6; j++) for (const e of [-1, 1]) {
        const d = (reach * j) / 6;
        const b = w.at(m + e * d, side, 0.9);
        const top = p.y + high * (0.98 - 0.05 * (6 - j));
        const flat = Math.hypot(b.x - a.x, b.z - a.z),
          rise = top - b.y;
        w.s.box(0.13, 0.13, Math.hypot(flat, rise), (a.x + b.x) / 2, (top + b.y) / 2, (a.z + b.z) / 2, [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75], Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(rise, flat));
      }
    }
    w.s.box(p.width + w.track.shape.shoulder * 2 + 5, 1.4, 1.8, p.x, p.y + high * 0.84, p.z, c, yaw);
  }
}

function forest(w: Site): void {
  const { track, land, s, q } = w;
  const lake = land.lake!;
  const level = w.water;
  // At the lake: boathouses on the shore, a covered bridge over the inlet.
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    for (let r = lake.r * 0.6; r < lake.r * 1.4; r += 3) {
      const x = lake.x + Math.cos(a) * r,
        z = lake.z + Math.sin(a) * r;
      if (land.heightAt(x, z) < level + 0.5) continue;
      w.stand(['boathouse', 'logcabin', 'timber'][k % 3]!, x, z, Math.atan2(lake.x - x, lake.z - z), 1.1, { steep: 0.7, sink: 0.5, minY: level + 0.2 });
      break;
    }
  }
  waterfalls(w, ['cliff'], [0.16, 0.34, 0.52, 0.7, 0.88], 17, 7, 19);
  w.scatter(['chalet', 'logcabin', 'aframe', 'timber'], 86, 9, 12, 0.72, 1, { face: true, scale: [1.05, 1.2], steep: 0.5, sink: 0.5 });
  w.scatter(['watchtower', 'arch', 'covered'], 230, 14, 22, 0.8, 7, { face: true, steep: 0.5, sink: 0.6 });
  w.scatter(['cliff', 'mossy', 'limestone', 'cliff'], 21, 3, 26, 0.5, 3, { scale: [0.5, 1.35], steep: 3, sink: 1.2 });
  w.scatter(['mossy', 'limestone', 'log', 'stump', 'mossy', 'log'], 9, 1.4, 11, 0.55, 5, { scale: [0.5, 1.15], steep: 2, sink: 0.3 });
  campsites(w, 118, ['ranger', 'suv', 'camper', 'logtruck'], ['tent', 'picnic', 'campfire', 'bench'], 11);
  w.scatter(['stag', 'deer', 'deer'], 88, 9, 14, 0.7, 13, { scale: [0.95, 1.1], steep: 1 });
  fences(w, (i, side) => vnoise((i * track.spacing) / 70, side * 5) > 0.56, 2.1);
  w.crowd(17, 1, 1.8, 5, 41, { walkers: 0.45 });
  w.crowd(19, -1, 1.8, 5, 42, { walkers: 0.45 });
  const wood = [{ cell: 2, w: 6.4, h: 17, p: 0.36 }, { cell: 3, w: 5.8, h: 14.5, p: 0.3 }, { cell: 0, w: 11, h: 11.5, p: 0.2 }, { cell: 1, w: 9.5, h: 9, p: 0.14 }] as const;
  w.trees(4.6, 5, 3, 34, wood, 1, { clump: 0.27 });
  w.trees(5.2, 6, 26, 150, wood, 2, { clump: 0.22 });
  w.trees(9, 3, 150, 200, wood, 3, { clump: 0.25 });
  w.tufts(1.9, 4, 17, [1.15, 0.8, 1.6, 0.75], 3);
  // Mist between the trunks, light through the crowns.
  const sun = new T.Vector3(...w.def.look.sun).normalize();
  for (let m = 8, k = 0; m < track.length; m += 26, k++) {
    if (track.tunnel[w.index(m)]) continue;
    const side = k % 2 ? 1 : -1;
    const p = w.at(m, side, 16 + 22 * hash01(k * 3.3));
    const y = land.heightAt(p.x, p.z);
    if (hash01(k * 1.9) < 0.75) s.mist(p.x, y + 3.5, p.z, 42 + 20 * hash01(k), 11, 0.34);
    if (hash01(k * 2.7) < q.propDensity) {
      const g = w.at(m + 9, side, 5 + 12 * hash01(k * 5.1));
      s.shaft(g.x, land.heightAt(g.x, g.z), g.z, sun.clone().multiplyScalar(26), 3.4 + 3 * hash01(k * 7), [0.42, 0.38, 0.24]);
    }
  }
  s.mist(lake.x, level + 2.5, lake.z, 120, 9, 0.4);
}
/** A rock wall beside the road with water falling over it. */
function waterfalls(w: Site, rocks: readonly string[], places: readonly number[], off: number, wide: number, high: number): void {
  const { s, track, land } = w;
  for (const [k, u] of places.entries()) {
    for (const side of [k % 2 ? 1 : -1, k % 2 ? -1 : 1]) {
      const m = u * track.length;
      const p = w.at(m, side, off);
      if (track.tunnel[w.index(m)] || track.bridge[w.index(m)] || !w.clear(p.x, p.z, off - 4) || !w.free(p.x, p.z, 8)) continue;
      const y = land.heightAt(p.x, p.z);
      if (y < w.waterAt(p.x, p.z) + 0.5) continue;
      const b = s.size(rocks[0]!);
      const sc = (high * 1.08) / b.max.y;
      const back = w.at(m, side, off + 5.5);
      w.take(p.x, p.z, 13);
      s.put(rocks[0]!, back.x + (p.x - back.x) * -0.35, y - 1.2, back.z + (p.z - back.z) * -0.35, p.face, sc);
      for (const e of [-1, 1]) s.put(rocks[k % rocks.length]!, back.x + p.tx * e * (wide * 0.5 + 5.6), y - 2, back.z + p.tz * e * (wide * 0.5 + 5.6), p.face + e * 0.5, sc * 0.9);
      const f = w.at(m, side, off + 0.4);
      s.waterfall(f.x, y - 0.6, f.z, p.face + Math.PI, wide, high);
      const pool = w.at(m, side, off - 2.5);
      s.box(wide + 3, 0.12, 5, pool.x, y + 0.12, pool.z, [0.3, 0.42, 0.44], p.face);
      for (let j = 0; j < 7; j++) {
        const a = w.at(m + (j - 3) * 2, side, off - 4 - hash01(j + k) * 1.5);
        s.put(w.def.look.kind === 'forest' ? 'mossy' : 'karoo', a.x, y - 0.5, a.z, j * 1.7, (w.def.look.kind === 'forest' ? 0.45 : 0.3) * (0.5 + 1.1 * hash01(j * 5.3 + k)));
      }
      break;
    }
  }
}
/** Lay-bys: a car or two, a table, a tent, and people at it. */
function campsites(w: Site, step: number, cars: readonly string[], things: readonly string[], seed: number): void {
  for (let m = 40, k = seed; m < w.track.length - 30; m += step, k++) {
    const i = w.index(m);
    const side = hash01(k * 3.7) < 0.5 ? 1 : -1;
    if (w.track.tunnel[i] || w.track.bridge[i]) continue;
    const p = w.at(m, side, 4.6);
    w.stand(cars[k % cars.length]!, p.x, p.z, p.yaw + (k % 2 ? Math.PI : 0) + 0.1, 1, { steep: 0.9, sink: 0.05, r: 2, gap: 0.6 });
    for (let j = 0; j < 4; j++) {
      const t = w.at(m + 6 + j * 3.4, side, 4 + 4.5 * hash01(k * 2.1 + j));
      w.stand(things[(k + j) % things.length]!, t.x, t.z, t.face + hash01(k + j) * 2 - 1, 1, { steep: 0.9, sink: 0.04, gap: 0.6 });
    }
    if (w.q.life > 0.15) w.group(m - 6, side, 4.2, 3, k * 3.1);
    if (w.q.life > 0.5) w.group(m + 21, side, 3.4, 2, k * 5.3);
  }
}
function fences(w: Site, where: (i: number, side: number) => boolean, off: number): void {
  if (w.q.propDensity < 0.4) return;
  const b = w.s.size('fence');
  const step = b.max.x - b.min.x;
  for (let m = 0; m < w.track.length; m += step) {
    const i = w.index(m);
    if (w.track.tunnel[i] || w.track.bridge[i]) continue;
    for (const side of [-1, 1]) {
      if (!where(i, side)) continue;
      const p = w.at(m, side, off);
      if (!w.clear(p.x, p.z, 1) || !w.free(p.x, p.z, 0.5)) continue;
      w.s.put('fence', p.x, w.land.heightAt(p.x, p.z) - 0.05, p.z, p.face);
    }
  }
}

function canyon(w: Site): void {
  const { track, land, s, q } = w;
  const c = middle(track);
  for (const [a, b] of w.runs((i) => track.bridge[i] === 1, 30)) cableBridge(w, a, b, 34, [0.5, 0.2, 0.14]);
  // Falls into the gorge beside both bridges, the old bridge further down the river.
  const river = land.river!;
  for (let k = 0; k < river.length - 1; k++) {
    const [ax, az] = river[k]!,
      [bx, bz] = river[k + 1]!;
    for (const t of [0.2, 0.55, 0.85]) {
      const x = mix(ax, bx, t),
        z = mix(az, bz, t);
      const yaw = Math.atan2(bx - ax, bz - az) + (hash01(k * 7 + t * 10) < 0.5 ? HALF_PI : -HALF_PI);
      let r = 14;
      while (r < 80 && land.heightAt(x + Math.sin(yaw) * r, z + Math.cos(yaw) * r) < RIVER_LEVEL + 17) r += 2;
      const px = x + Math.sin(yaw) * r,
        pz = z + Math.cos(yaw) * r;
      const top = land.heightAt(px, pz);
      if (r >= 80 || !w.clear(px, pz, 18)) continue;
      s.waterfall(px - Math.sin(yaw) * 7, RIVER_LEVEL, pz - Math.cos(yaw) * 7, yaw + Math.PI, 11, top - RIVER_LEVEL + 0.5);
      for (const e of [-1, 1]) s.put('cliff', px + Math.cos(yaw) * e * 13, RIVER_LEVEL - 2, pz - Math.sin(yaw) * e * 13, yaw + Math.PI, (top - RIVER_LEVEL + 3) / 24);
    }
  }
  s.put('bridge', 352, 6, -20, 1.2, 1);
  waterfalls(w, ['cliff'], [0.06, 0.47, 0.93], 20, 8, 26);
  w.scatter(['arch', 'spire', 'spire', 'pueblo', 'sandstone'], 96, 16, 60, 0.85, 1, { scale: [0.8, 1.35], steep: 0.8, sink: 3 });
  w.scatter(['spire', 'arch', 'cliff', 'spire'], 60, 110, 190, 0.8, 21, { scale: [1.2, 2.4], steep: 1.4, sink: 6, minY: -8 });
  w.scatter(['cliff', 'basalt', 'cliff', 'karoo'], 24, 3.5, 24, 0.55, 3, { scale: [0.45, 1.3], steep: 2.5, sink: 1.6 });
  w.scatter(['karoo', 'karoo', 'basalt', 'karoo'], 11, 1.5, 13, 0.5, 5, { scale: [0.2, 0.62], steep: 2, sink: 0.35 });
  w.scatter(['gas', 'cabin', 'observatory', 'watertower', 'cabin', 'watertower'], 170, 8, 8, 0.95, 8, { face: true, steep: 0.6, sink: 0.4 });
  w.scatter(['turbine'], 130, 60, 160, 0.6, 9, { scale: [0.85, 1.1], steep: 1, sink: 1 });
  campsites(w, 150, ['expedition', 'camper', 'suv'], ['picnic', 'bench', 'agave', 'karoo'], 23);
  fences(w, (i, side) => vnoise((i * track.spacing) / 90, side * 5) > 0.6, 2.2);
  w.scatter(['saguaro', 'joshua', 'agave', 'agave', 'saguaro'], 10, 2.2, 32, 0.55, 12, { scale: [0.7, 1.3], steep: 1.5, sink: 0.15 });
  w.crowd(23, 1, 1.8, 4.6, 51, { walkers: 0.4 });
  w.crowd(25, -1, 1.8, 4.6, 52, { walkers: 0.4 });
  // A cable car over the gorge.
  const [gx, gz, hx, hz] = [150, 120, 470, -40];
  const ga = land.heightAt(gx, gz) + 26,
    gb = land.heightAt(hx, hz) + 26;
  for (const [x, z, y] of [[gx, gz, ga], [hx, hz, gb]] as const) if (w.clear(x, z, 4)) s.box(1.4, 32, 1.4, x, y - 14, z, [0.34, 0.36, 0.4]);
  const L = Math.hypot(hx - gx, hz - gz);
  for (const e of [-1.6, 1.6]) s.box(0.09, 0.09, Math.hypot(L, gb - ga), (gx + hx) / 2 + e * 0.45, (ga + gb) / 2 + 0.4, (gz + hz) / 2 + e * 0.9, [0.12, 0.12, 0.13], Math.atan2(hx - gx, hz - gz), -Math.atan2(gb - ga, L));
  for (let k = 0; k < 5; k++) w.shuttle('gondola', k % 2 ? hx : gx, (k % 2 ? gb : ga) - 3.2, k % 2 ? hz + 1.4 : gz - 1.4, k % 2 ? gx : hx, (k % 2 ? ga : gb) - 3.2, k % 2 ? gz + 1.4 : hz - 1.4, 4.5, k / 5, 1.2);
  for (let k = 0; k < 7 * q.life; k++) {
    const p = w.at((k * track.length) / 7, k % 2 ? 1 : -1, 45);
    w.circle('eagle', p.x, p.y + 32 + (k % 3) * 9, p.z, 34 + k * 3, 46, 9, k * 1.7, 1.5, 2);
  }
  const trees = [{ cell: 2, w: 5.4, h: 13, p: 0.4 }, { cell: 0, w: 6.5, h: 6.2, p: 0.25 }, { cell: 3, w: 4.6, h: 7.4, p: 0.15 }, { cell: 1, w: 4.6, h: 3.4, p: 0.2 }] as const;
  w.trees(9, 2, 4, 50, trees, 1, { clump: 0.42 });
  w.trees(11, 4, 40, 210, trees, 2, { clump: 0.4 });
  w.tufts(2.8, 2, 15, [0.95, 0.9, 0.85, 0.75], 3);
  for (let k = 0; k < 16; k++) {
    const a = k * 2.4,
      r = 0.55 + 0.6 * hash01(k * 3.3);
    s.mist(c.x + Math.cos(a) * c.rx * r * 1.4, 26 + 50 * hash01(k), c.z + Math.sin(a) * c.rz * r * 1.4, 110, 16, 0.22, [1, 0.82, 0.74]);
  }
}

/** The solar fields look at the evening sun. */
const SOLAR_YAW = 0.61;
function desert(w: Site): void {
  const { track, land, s, q } = w;
  const c = middle(track);
  for (const [a, b] of w.runs((i) => track.bridge[i] === 1, 30)) cableBridge(w, a, b, 40, [0.78, 0.74, 0.68]);
  // Solar fields along the long straight, industry and the space port behind them.
  for (const [m, side, long] of [[60, -1, 190], [330, 1, 150], [1900, -1, 170], [2700, 1, 150]] as const) {
    for (let a = 0; a < long; a += 6.4) for (let r = 0; r < 4; r++) {
      if (hash01(a * 3 + r) > 0.35 + 0.65 * q.propDensity) continue;
      const p = w.at(m + a, side, 9 + r * 7.5);
      const y = land.heightAt(p.x, p.z);
      s.box(0.22, 2.2, 0.22, p.x, y + 0.9, p.z, [0.42, 0.42, 0.42], SOLAR_YAW);
      s.box(5.2, 0.14, 3.3, p.x, y + 2, p.z, [0.62, 0.62, 0.6], SOLAR_YAW, 0.55);
      // Three dark panes a little above the frame.
      for (const k of [-1.7, 0, 1.7]) s.box(1.6, 0.06, 3.1, p.x + Math.cos(SOLAR_YAW) * k + Math.sin(SOLAR_YAW) * 0.055, y + 2.09, p.z - Math.sin(SOLAR_YAW) * k + Math.cos(SOLAR_YAW) * 0.055, [0.03, 0.05, 0.13], SOLAR_YAW, 0.55);
    }
  }
  const marks: readonly (readonly [string, number, number, number, number])[] = [['launch', 300, 1, 74, 1], ['dome', 560, -1, 60, 1.3], ['dome', 200, 1, 26, 1], ['dome', 255, 1, 34, 0.75], ['spiral', 980, 1, 120, 0.85], ['reactor', 760, -1, 30, 1], ['factory', 1280, 1, 16, 1], ['factory', 1320, 1, 20, 1.1], ['observatory', 1450, -1, 14, 1.2], ['dome', 2100, 1, 24, 1.1], ['reactor', 2350, 1, 60, 1.6], ['launch', 2600, -1, 60, 0.9], ['spiral', 3000, -1, 100, 0.7], ['reactor', 2850, 1, 34, 1.1], ['factory', 1980, 1, 18, 1]];
  for (const [model, m, side, off, scale] of marks) {
    for (const d of [0, 30, -30, 60]) {
      const b = s.size(model);
      const p = w.at(m + d, side, off + ((b.max.z - b.min.z) / 2) * scale);
      if (w.stand(model, p.x, p.z, p.face, scale, { steep: 1.2, sink: 1.2 + 1.5 * scale })) break;
    }
  }
  w.scatter(['dish', 'generator', 'pad', 'dish'], 128, 9, 20, 0.75, 4, { face: true, steep: 0.9, sink: 0.6 });
  w.scatter(['spire', 'arch', 'sandstone', 'spire'], 88, 24, 90, 0.75, 1, { scale: [0.7, 1.4], steep: 1.2, sink: 4 });
  w.scatter(['spire', 'arch', 'spire', 'sandstone'], 74, 130, 230, 0.7, 21, { scale: [1.3, 2.6], steep: 1.5, sink: 7 });
  w.scatter(['turbine'], 104, 46, 200, 0.62, 9, { scale: [0.8, 1.1], steep: 1.2, sink: 1 });
  w.scatter(['adobe', 'windcatcher', 'adobe'], 74, 7, 16, 0.45, 6, { face: true, steep: 0.7, sink: 0.6 });
  w.scatter(['sandstone', 'spire', 'sandstone'], 17, 2, 22, 0.4, 5, { scale: [0.1, 0.3], steep: 2, sink: 1.4 });
  // The oasis village.
  const o = land.lake!;
  for (let k = 0; k < 26; k++) {
    const a = k * 0.62,
      r = o.r * (0.85 + 0.75 * hash01(k * 3.1));
    const x = o.x + Math.cos(a) * r,
      z = o.z + Math.sin(a) * r;
    w.stand(['adobe', 'bedouin', 'windcatcher', 'camel', 'adobe', 'camel'][k % 6]!, x, z, Math.atan2(o.x - x, o.z - z) + hash01(k) - 0.5, 1, { steep: 1, sink: 0.3 });
  }
  campsites(w, 185, ['expedition', 'buggy', 'suv', 'buggy'], ['bedouin', 'camel', 'agave', 'camel'], 31);
  w.scatter(['saguaro', 'joshua', 'agave', 'agave'], 15, 2.2, 40, 0.45, 12, { scale: [0.7, 1.35], steep: 1.5, sink: 0.15 });
  w.crowd(27, 1, 1.8, 4.6, 61, { walkers: 0.35 });
  w.crowd(29, -1, 1.8, 4.6, 62, { walkers: 0.35 });
  // Buggies racing along behind the barrier, hover trucks and ships in the air.
  for (const [a, b] of w.runs((i) => !track.bridge[i] && !track.tunnel[i], 300)) {
    w.traffic(['hover', 'hover'], a, b, 1, 30, 9, 1, 38, 330, a + 3);
    w.traffic(['dropship', 'hover'], a, b, -1, 60, 34, -1, 26, 520, a + 9);
  }
  for (let k = 0; k < 5; k++) w.circle('eagle', c.x + (k - 2) * 130, 58 + k * 6, c.z + (k % 2 ? 160 : -170), 60, 46, 9, k * 1.7, 1.5, 2);
  const trees = [{ cell: 2, w: 5.6, h: 10.5, p: 0.5 }, { cell: 0, w: 5.5, h: 5, p: 0.2 }, { cell: 3, w: 4.6, h: 7.4, p: 0.14 }, { cell: 1, w: 3.6, h: 2.4, p: 0.16 }] as const;
  for (let k = 0; k < 150 * (0.4 + 0.6 * q.propDensity); k++) {
    const a = k * 2.39996,
      r = o.r * (0.72 + 0.95 * hash01(k * 2.7) ** 1.4);
    w.plant(900, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, trees, k);
  }
  w.trees(17, 2, 3, 36, trees, 1, { clump: 0.5 });
  w.tufts(3.4, 2, 16, [0.95, 0.85, 0.8, 0.7], 3);
  // Sand smoking off the crests.
  for (let m = 20, k = 0; m < track.length; m += 62, k++) {
    const p = w.at(m, k % 2 ? 1 : -1, 26 + 70 * hash01(k * 3.3));
    s.mist(p.x, land.heightAt(p.x, p.z) + 3, p.z, 74, 9, 0.3, [1.0, 0.76, 0.52]);
  }
}

const WORLDS = { city, neo, coast, forest, canyon, desert } as const;
export function furnish(w: Site): void {
  WORLDS[w.def.look.kind](w);
}
/** Finishing of the models and the plants per world: the light is the scene's, these only balance the source pictures. */
export const TONES: Readonly<Record<keyof typeof WORLDS, Tones>> = {
  city: { solid: 0.62, plants: [0.8, 0.85, 0.75], glow: 3.2 },
  neo: { solid: 0.42, plants: [0.6, 0.8, 0.95], glow: 4 },
  coast: { solid: 0.6, plants: [0.9, 0.86, 0.7], glow: 0 },
  forest: { solid: 0.66, plants: [0.85, 0.95, 0.75], glow: 0 },
  canyon: { solid: 0.62, plants: [0.95, 0.85, 0.65], glow: 0, paint: { cliff: [1.7, 0.98, 0.72], basalt: [1.35, 0.85, 0.66], karoo: [1.15, 0.85, 0.7] } },
  desert: { solid: 0.6, plants: [0.95, 0.85, 0.65], glow: 0, paint: { spire: [1.15, 1.05, 0.95], arch: [1.15, 1.05, 0.95], sandstone: [1.15, 1.05, 0.95] } },
};
