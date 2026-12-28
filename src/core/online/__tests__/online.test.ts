import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { readPackIndex } from '../../packs/pack.ts';
import { addressOf, FILES_URL, storedName } from '../address.ts';
import { ONLINE_FILES } from '../files.ts';
import { createLine, createShared, withPatience } from '../patience.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');
const later = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));
const quick = { waits: [1, 1], timeoutMs: 1000 };

describe('fetching a file (docs/ONLINE-FILES.md)', () => {
  it('a bad line is tried again, and given up in the end', async () => {
    let n = 0;
    assert.equal(await withPatience(async () => (++n < 3 ? Promise.reject(new Error('line')) : 'here'), quick), 'here');
    assert.equal(n, 3);
    n = 0;
    await assert.rejects(withPatience(async () => { n += 1; throw new Error('line'); }, quick), /line/);
    assert.equal(n, 3);
  });

  it('a try that hangs is ended, even when it does not listen', async () => {
    let told = false;
    await assert.rejects(withPatience((signal) => { signal.addEventListener('abort', () => { told = true; }); return new Promise<never>(() => undefined); }, { waits: [], timeoutMs: 5 }), /timeout/);
    assert.ok(told);
  });

  it('only so many run at once, all get their turn, and a failed one frees its place', async () => {
    const inLine = createLine(3);
    let now = 0;
    let most = 0;
    const done = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => inLine(async () => {
      most = Math.max(most, ++now);
      await later(1);
      now -= 1;
      if (i % 5 === 0) throw new Error('no');
      return i;
    })));
    assert.equal(most, 3);
    assert.equal(done.filter((d) => d.status === 'fulfilled').length, 16);
  });

  it('two that want the same file share one download; after a failure it is asked for again', async () => {
    const once = createShared<number>();
    let n = 0;
    const job = async () => { n += 1; await later(1); return n; };
    assert.deepEqual(await Promise.all([once('a', job), once('a', job), once('b', job)]), [2, 2, 2].map(() => n));
    assert.equal(n, 2);
    await assert.rejects(once('c', async () => { throw new Error('no'); }));
    assert.equal(await once('c', async () => 7), 7);
  });
});

describe('the files on the server', () => {
  const rows = Object.entries(ONLINE_FILES);

  it('are the ones of this repository, byte for byte (otherwise: node tools/packs.mjs)', () => {
    assert.ok(rows.length > 300, `${rows.length}`);
    for (const [name, [hash, bytes, w, h]] of rows) {
      const file = join(ROOT, 'assets/avatars', name);
      assert.ok(existsSync(file), name);
      const b = readFileSync(file);
      assert.equal(b.length, bytes, name);
      assert.equal(createHash('sha256').update(b).digest('hex').slice(0, 20), hash, name);
      assert.equal(w > 0 && h > 0, !name.endsWith('.glb'), name);
    }
  });

  it('have an address that says what is in them, over https', () => {
    const [name, f] = rows[0]!;
    assert.match(FILES_URL, /^https:\/\//);
    assert.match(addressOf(name, f), /^https:\/\/[a-z0-9.-]+\/f\/[0-9a-f]{20}\.(glb|jpg|png)$/);
    assert.equal(new Set(rows.map(([n, x]) => storedName(n, x))).size, new Set(rows.map(([, x]) => x[0])).size);
  });

  it('are not carried by the app as well', () => {
    const packs = join(ROOT, 'assets/packs');
    for (const p of readdirSync(packs).filter((x) => x.startsWith('clothes'))) {
      const b = readFileSync(join(packs, p));
      for (const name of readPackIndex(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer).keys()) assert.ok(!(name in ONLINE_FILES), name);
    }
  });
});

describe('files of earlier versions (tools/files/collect.mjs)', () => {
  it('stay for the phones that have not updated yet, but not for ever', async () => {
    // @ts-expect-error a script without types
    const { oldFiles, KEEP_DAYS } = (await import('../../../../tools/files/collect.mjs')) as { oldFiles: (now: Set<string>, live: unknown, today: string) => Record<string, string>; KEEP_DAYS: number };
    const f = (c: string, type = 'glb') => `${c.repeat(20)}.${type}`;
    const live = { now: [f('a'), f('b')], old: { [f('c')]: '2026-12-20', [f('d')]: '2026-01-01', '../secret': '2026-12-20', [f('a')]: '2026-12-01' } };
    assert.deepEqual(oldFiles(new Set([f('a')]), live, '2026-12-28'), { [f('c')]: '2026-12-20', [f('b')]: '2026-12-28' });
    assert.deepEqual(oldFiles(new Set([f('a')]), null, '2026-12-28'), {});
    assert.ok(KEEP_DAYS >= 30);
  });
});
