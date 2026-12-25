import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasSmallCopy, largeExtension, photoCacheKey, photoPlan, shrinkTo, smallPathOf, withSmallCopies } from '../photoRules.ts';
import { SignedUrls } from '../signedUrls.ts';
import { sendFile } from '../upload.ts';

describe('photo rules', () => {
  it('shrinks only the longer side, and only when it is too long', () => {
    assert.equal(shrinkTo(1920, 1440, 1920), null);
    assert.deepEqual(shrinkTo(4032, 3024, 1920), { width: 1920 });
    assert.deepEqual(shrinkTo(3024, 4032, 1920), { height: 1920 });
  });
  it('writes a camera photo always again as JPEG, HEIC included', () => {
    assert.deepEqual(photoPlan({ mime: 'image/heic', size: 2e6, width: 4032, height: 3024 }, 1920, false), { resize: { width: 1920 }, mime: 'image/jpeg' });
    assert.deepEqual(photoPlan({ mime: 'image/jpeg', size: 1000, width: 100, height: 100 }, 1920, false), { resize: null, mime: 'image/jpeg' });
  });
  it('keeps see-through pictures see-through, and a light one as it is', () => {
    assert.equal(photoPlan({ mime: 'image/png', size: 1000, width: 100, height: 100 }, 1920, false), null);
    assert.equal(photoPlan({ mime: 'image/png', size: 4e6, width: 1200, height: 1600 }, 1920, false)?.mime, 'image/webp');
    assert.equal(photoPlan({ mime: 'image/png', size: 4e6, width: 1200, height: 1600 }, 1920, true)?.mime, 'image/png');
    assert.equal(photoPlan({ mime: 'video/mp4', size: 4e6 }, 1920, true), null);
  });
  it('says in the name whether there is a small copy', () => {
    assert.equal(largeExtension('jpg'), 'jpgl');
    assert.equal(smallPathOf('p/u/a.jpgl'), 'p/u/a.jpgs');
    assert.equal(smallPathOf('p/u/a.jpg'), 'p/u/a.jpg');
    assert.equal(hasSmallCopy('p/u/a.html'), false);
    assert.deepEqual(withSmallCopies([{ bucket: 'b', path: 'x.webpl' }, { bucket: 'b', path: 'y.png' }]), [{ bucket: 'b', path: 'x.webpl' }, { bucket: 'b', path: 'x.webps' }, { bucket: 'b', path: 'y.png' }]);
  });
  it('fits the file name rule of chat (send_message)', () => {
    const rule = /^[0-9a-f-]{36}\.[a-z0-9]{1,8}$/;
    for (const e of ['jpg', 'png', 'webp']) assert.match(`${'a'.repeat(36)}.${largeExtension(e)}`, rule);
  });
  it('knows a file by its address without the token', () => {
    assert.equal(photoCacheKey('https://x/sign/b/a.jpg?token=1'), 'https://x/sign/b/a.jpg');
    assert.equal(photoCacheKey('file:///a.jpg'), null);
  });
});

describe('sendFile', () => {
  const file = { uri: 'big', mimeType: 'image/jpeg' };
  const small = { uri: 'small', mimeType: 'image/jpeg' };
  const run = (statuses: Record<string, number>, withSmall = true) => {
    const sent: string[] = [];
    const dropped: string[] = [];
    const job = sendFile({
      name: 'n', extension: 'jpg', file, small: withSmall ? small : null,
      send: async (path) => { sent.push(path); return { status: statuses[path] ?? 200, body: '' }; },
      drop: async (path) => dropped.push(path),
    });
    return { sent, dropped, job };
  };
  it('sends the small copy first and says so in the name', async () => {
    const r = run({});
    assert.equal((await r.job).path, 'n.jpgl');
    assert.deepEqual(r.sent, ['n.jpgs', 'n.jpgl']);
  });
  it('sends the photo under a plain name when the copy fails or there is none', async () => {
    const r = run({ 'n.jpgs': 500 });
    assert.equal((await r.job).path, 'n.jpg');
    assert.equal((await run({}, false).job).path, 'n.jpg');
  });
  it('takes the copy away when the photo does not arrive', async () => {
    const r = run({ 'n.jpgl': 413 });
    assert.equal((await r.job).answer.status, 413);
    assert.deepEqual(r.dropped, ['n.jpgs']);
  });
});

describe('SignedUrls', () => {
  it('asks once for everything wanted at the same moment, and again only after the address ran out', async () => {
    let now = 0;
    const asked: string[][] = [];
    const store = new SignedUrls({ lifetime: 100, gather: 1, now: () => now, sign: async (files) => { asked.push(files.map((f) => f.path)); return Object.fromEntries(files.filter((f) => f.path !== 'gone').map((f) => [`b/${f.path}`, `url-${f.path}`])); } });
    const f = (path: string) => ({ bucket: 'b', path });
    const [a, b] = await Promise.all([store.load([f('1'), f('2')]), store.load([f('2'), f('gone')])]);
    assert.deepEqual(a, { 'b/1': 'url-1', 'b/2': 'url-2' });
    assert.deepEqual(b, { 'b/2': 'url-2' });
    assert.deepEqual(asked, [['1', '2', 'gone']]);
    await store.load([f('1')]);
    assert.equal(asked.length, 1);
    now = 101;
    await store.load([f('1')]);
    assert.equal(asked.length, 2);
  });
  it('keeps nothing of an answer that comes after everything was forgotten', async () => {
    const store = new SignedUrls({ lifetime: 100, gather: 1, sign: async () => ({ 'b/1': 'old' }) });
    const waiting = store.load([{ bucket: 'b', path: '1' }]);
    store.forget();
    assert.deepEqual(await waiting, {});
    assert.deepEqual(store.get([{ bucket: 'b', path: '1' }]), {});
  });
});
