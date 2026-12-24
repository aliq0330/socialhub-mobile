import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * EAS Update refuses an update with more than 1000 files, and only says so while publishing, after the merge (it happened on 2026-12-22 with 1722).
 * This counts the files the app's code bundles; Expo, the icon fonts and Expo Router add 56 more (counted in an export of 2026-12-24).
 */
const LIMIT = 1000;
const FRAMEWORK = 60;
const ROOT = resolve(import.meta.dirname, '../../..');

function bundled(): number {
  const seen = new Set<string>();
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const f = join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== '__tests__') walk(f);
      } else if (/\.tsx?$/.test(e.name)) {
        for (const [, name] of readFileSync(f, 'utf8').matchAll(/require\(\s*'([^']+\.(?!json|js|ts)\w+)'/g)) {
          const file = name!.startsWith('@/') ? join(ROOT, 'src', name!.slice(2)) : resolve(dirname(f), name!);
          if (existsSync(file)) seen.add(createHash('md5').update(readFileSync(file)).digest('hex')); // the same file twice counts once
        }
      }
    }
  };
  walk(join(ROOT, 'src'));
  walk(join(ROOT, 'app'));
  return seen.size;
}

describe('files in one app update', () => {
  it('stays under the limit of EAS Update', () => {
    const n = bundled();
    assert.ok(n > 500, `only ${n} files found: the count itself is broken`);
    assert.ok(n + FRAMEWORK <= LIMIT, `${n} files + about ${FRAMEWORK} of the framework: over ${LIMIT}, the phone would get no update. Pack small files together (tools/packs.mjs).`);
  });
});
