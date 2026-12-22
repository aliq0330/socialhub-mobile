import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { setActiveLanguage } from '../../../../../core/i18n/translate.ts';
import { isWalkable } from '../../../engine/layout.ts';
import type { WorldLayout } from '../../../engine/types.ts';
import { signText, type VenueDecor } from '../decor/index.ts';
import { parseGlb, type GlbFile } from '../venue/glb.ts';
import type { VenueSceneData } from '../venue/sceneFile.ts';

export const ASSETS = path.resolve(import.meta.dirname, '../../../../../../assets/venues');

const cache = new Map<string, GlbFile>();
export function readGlb(file: string): GlbFile {
  let g = cache.get(file);
  if (!g) {
    const b = fs.readFileSync(path.join(ASSETS, file));
    g = parseGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    cache.set(file, g);
  }
  return g;
}

export const readScene = (id: string): { file: GlbFile; data: VenueSceneData } => {
  const file = readGlb(`${id}/scene.glb`);
  return { file, data: file.extras as unknown as VenueSceneData };
};

/** Width and height of a JPEG, read from its header (throws for a file that is not one). */
export function jpegSize(file: string): { w: number; h: number; bytes: number } {
  const b = fs.readFileSync(path.join(ASSETS, file));
  assert.ok(b[0] === 0xff && b[1] === 0xd8, `${file} is not a JPEG`);
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), bytes: b.length };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${file}: no picture size`);
}

/** Every point of the layout that can be walked to from the first spawn point (a grid search, `step` metres). */
export function walkableFromSpawn(layout: WorldLayout, step = 0.1): Array<[number, number]> {
  const b = layout.bounds;
  const cols = Math.round((b.maxX - b.minX) / step);
  const rows = Math.round((b.maxZ - b.minZ) / step);
  const seen = new Uint8Array((cols + 1) * (rows + 1));
  const spawn = layout.spawnPoints[0]!;
  const out: Array<[number, number]> = [];
  const queue: Array<[number, number]> = [];
  const visit = (i: number, j: number) => {
    if (i < 0 || j < 0 || i > cols || j > rows || seen[j * (cols + 1) + i]) return;
    seen[j * (cols + 1) + i] = 1;
    const x = b.minX + i * step;
    const z = b.minZ + j * step;
    if (!isWalkable(layout, x, z)) return;
    queue.push([i, j]);
    out.push([x, z]);
  };
  const si = Math.floor((spawn.x - b.minX) / step);
  const sj = Math.floor((spawn.z - b.minZ) / step);
  for (const [i, j] of [[si, sj], [si + 1, sj], [si, sj + 1], [si + 1, sj + 1]] as const) visit(i, j);
  for (let q = 0; q < queue.length; q += 1) {
    const [i, j] = queue[q]!;
    visit(i + 1, j);
    visit(i - 1, j);
    visit(i, j + 1);
    visit(i, j - 1);
  }
  return out;
}

export function assertSigns(decor: VenueDecor): void {
  for (const sign of decor.signs) {
    const words = (['tr', 'en'] as const).map((lang) => {
      setActiveLanguage(lang);
      return signText(sign.id);
    });
    setActiveLanguage('tr');
    assert.ok(words.every((w) => w.length > 1 && !w.includes('venueSigns')), `${sign.id}: ${words.join(' / ')}`);
    assert.ok(sign.within > 5);
  }
  assert.equal(new Set(decor.signs.map((s) => s.id)).size, decor.signs.length);
}
