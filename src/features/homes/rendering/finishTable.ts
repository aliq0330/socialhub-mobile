import * as THREE from 'three';

import { ARTS, FINISHES, rgbOf, tileOf, type FinishKind } from '../engine/finishes.ts';
import type { Finish } from '../engine/types.ts';

const KINDS: readonly FinishKind[] = ['solid', 'glass', 'water', 'light', 'shade', 'screen', 'fire', 'sheer', 'mirror'];
export const KIND_LEAF = 9;
const ROW = 16;
const PER_LINE = 64;

/** The finishes in use as lines of a small picture: colour and kind; page, scale, roughness, metal; glow, bumps, variation. */
export class FinishTable {
  texture: THREE.DataTexture;
  private data = new Float32Array(PER_LINE * ROW * 16);
  private lines = 16;
  private next = 0;
  private readonly free: { at: number; n: number }[] = [];

  constructor() {
    this.texture = this.make();
  }

  private make(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.data, PER_LINE * 4, this.lines, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  /** `n` lines in a row; true in `grown` when the picture is a new one. */
  take(n: number): { at: number; grown: boolean } {
    const i = this.free.findIndex((f) => f.n === n);
    if (i >= 0) return { at: this.free.splice(i, 1)[0]!.at, grown: false };
    const at = this.next;
    this.next += n;
    let grown = false;
    while (this.next > this.lines * PER_LINE) {
      this.lines *= 2;
      grown = true;
    }
    if (grown) {
      const d = new Float32Array(this.lines * PER_LINE * ROW);
      d.set(this.data);
      this.data = d;
      this.texture.dispose();
      this.texture = this.make();
    }
    return { at, grown };
  }

  release(at: number, n: number): void {
    this.free.push({ at, n });
  }

  /** `power`: how strongly it glows now (lamps, screens). */
  set(row: number, f: Finish, page: number, power = 0, bright = 1): void {
    const d = FINISHES[f.s] ?? FINISHES.paint!;
    const c = rgbOf(f.c);
    const leaf = f.s === 'leaf' || f.s === 'grassblade';
    const ground = d.group === 'ground' && !!d.tex;
    const o = row * ROW;
    this.data.set([c[0] * bright, c[1] * bright, c[2] * bright, leaf ? KIND_LEAF : KINDS.indexOf(d.kind), page, 1 / tileOf(f.s), d.rough, d.metal, power, d.tex ? 1 : 0, ground ? 1 : 0, ARTS.includes(f.s) ? 1 : 0], o);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** The picture a finish needs, or null. */
export const surfaceOf = (f: Finish): string | null => FINISHES[f.s]?.tex ?? null;
