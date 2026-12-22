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
  const seen = new Uint8Array((cols + 2) * (rows + 2));
  const spawn = layout.spawnPoints[0]!;
  const key = (x: number, z: number) => Math.round((z - b.minZ) / step) * cols + Math.round((x - b.minX) / step);
  const queue: Array<[number, number]> = [[spawn.x, spawn.z]];
  seen[key(spawn.x, spawn.z)] = 1;
  for (let i = 0; i < queue.length; i += 1) {
    const [x, z] = queue[i]!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ) continue;
      const k = key(nx, nz);
      if (seen[k] || !isWalkable(layout, nx, nz)) continue;
      seen[k] = 1;
      queue.push([nx, nz]);
    }
  }
  return queue;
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
