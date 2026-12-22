import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';

/** RULES.md L: every frame and gift the server knows has its own picture in the app, and every picture is a real file. */
const ROOT = resolve(import.meta.dirname, '../../../../..');
const sql = readdirSync(join(ROOT, 'supabase/migrations')).map((f) => readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8')).join('\n');
const ids = (pattern: RegExp) => [...new Set([...sql.matchAll(pattern)].map((m) => m[1]!))].sort();

function pictured(file: string, prefix: string): string[] {
  const code = readFileSync(join(ROOT, file), 'utf8');
  for (const [, path] of code.matchAll(/require\('([^']+\.webp)'\)/g)) assert.ok(existsSync(resolve(dirname(join(ROOT, file)), path!)), `missing file ${path}`);
  return [...code.matchAll(new RegExp(`^  (${prefix}_\\w+):`, 'gm'))].map((m) => m[1]!).sort();
}

describe('pictures of frames and gifts', () => {
  it('every frame has one', () => {
    const frames = ids(/'(global_frame_\w+)',\s*'global',\s*'global_frame'/g);
    assert.ok(frames.length >= 6);
    assert.deepEqual(pictured('src/core/frames/index.ts', 'global_frame'), frames);
  });
  it('every gift has one', () => {
    const gifts = ids(/\('(gift_\w+)',\s*\d+,\s*'\w+'/g);
    assert.ok(gifts.length >= 7);
    assert.deepEqual(pictured('src/features/rewards/components/giftArt.ts', 'gift'), gifts);
  });
});
