import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { GOODS } from '../../../../../tools/store-pictures/goods.mjs';
import type { StoreOffers } from '../../../rewards/public.ts';
import { guestShelf, leftOf, percentOff, priceOf, triedOn } from '../shelf.ts';

const offers = (item: string, full: number, price: number): StoreOffers => ({ endsAt: '2027-01-06T00:00:00.000Z', deal: { item, full, price }, set: null });

describe('the prices of today', () => {
  const board = guestShelf('chess').find((i) => i.id === 'chess_board_onyx')!;
  it('takes the deal of the server for its item only', () => {
    assert.deepEqual(priceOf(board, offers('chess_board_onyx', 520, 390)), { now: 390, full: 520, minLevel: 1, deal: true });
    assert.deepEqual(priceOf(board, offers('chess_board_royal', 1200, 900)), { now: 520, full: 520, minLevel: 1, deal: false });
    assert.deepEqual(priceOf(board, null), { now: 520, full: 520, minLevel: 1, deal: false });
  });
  it('never shows a deal that is dearer than the shelf', () => assert.equal(priceOf(board, offers('chess_board_onyx', 520, 600))!.now, 520));
  it('has no price for what is mine or cannot be bought', () => {
    assert.equal(priceOf({ ...board, owned: true }, offers('chess_board_onyx', 520, 390)), null);
    assert.equal(priceOf({ ...board, listed: false }), null);
    assert.equal(priceOf(guestShelf('chess').find((i) => i.id === 'chess_board_rose')!), null);
  });
  it('counts percent and the time that is left', () => {
    assert.equal(percentOff(520, 390), 25);
    assert.equal(percentOff(0, 0), 0);
    const now = Date.parse('2027-01-05T18:29:30.000Z');
    assert.deepEqual(leftOf('2027-01-06T00:00:00.000Z', now), { h: 5, m: 31 });
    assert.equal(leftOf('2027-01-05T18:29:30.000Z', now), null);
    assert.equal(leftOf('nonsense', now), null);
  });
  it('lets everything be tried on but words on a profile', () => {
    for (const s of ['board', 'victory', 'vehicle']) assert.ok(triedOn(s));
    for (const s of ['title', 'badge', 'collection']) assert.ok(!triedOn(s));
  });
});

describe('the photographs of the goods', () => {
  const dir = new URL('../../../../../assets/art/store/', import.meta.url);
  const list = readFileSync(new URL('../pictures.ts', import.meta.url), 'utf8');
  const counters = new Map<string, string[]>();
  for (const g of GOODS) counters.set(`${g.game}_${g.slot}`, [...(counters.get(`${g.game}_${g.slot}`) ?? []), g.value]);
  const files = new Set(GOODS.map((g) => `${g.game}_${g.slot}_${g.value}.webp`));
  it('are there for every good of a counter with a place for the camera', () => {
    assert.ok(counters.size > 30);
    for (const f of files) assert.ok(existsSync(new URL(f, dir)), `${f}: run tools/store-pictures/capture.mjs and photos.mjs`);
    for (const [name, values] of counters) assert.ok(list.includes(`  ${name}: [${values.map((v) => `'${v}'`).join(', ')}],`), `${name}: run tools/store-pictures/photos.mjs`);
  });
  it('have no leftovers', () => assert.deepEqual(readdirSync(dir).filter((f) => !files.has(f)), []));
  // An iPhone shares an opened picture between tiles only up to 2 MB (RCTImageCache), and opens a larger one again for every tile: that closed the app on 2027-01-02.
  it('are small enough to be opened once for all tiles', () => {
    for (const f of files) {
      const { w, h } = webpSize(readFileSync(new URL(f, dir)));
      assert.ok(w * h * 4 <= 2 * 1024 * 1024, `${f}: ${w} x ${h}`);
    }
  });
});

/** Width and height of a lossy WebP. */
function webpSize(b: Buffer): { w: number; h: number } {
  const at = b.indexOf('VP8 ', 8, 'latin1');
  assert.ok(at > 0, 'not a lossy webp');
  return { w: b.readUInt16LE(at + 14) & 0x3fff, h: b.readUInt16LE(at + 16) & 0x3fff };
}
