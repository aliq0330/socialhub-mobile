import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { SHOTS } from '../../../../../tools/store-pictures/shots.mjs';
import type { StoreOffers } from '../../../rewards/public.ts';
import { REWARD_ITEMS } from '../../../rewards/public.ts';
import { VEHICLES } from '../../games/racing/engine/vehicles.ts';
import { SHOPS } from '../catalog.ts';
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
  const goods = Object.entries(SHOPS).flatMap(([game, shop]) => shop.slots.filter((s) => `${game}_${s.slot}` in SHOTS).flatMap((s) => Object.keys(s.items).map((v) => `${game}_${s.slot}_${v}`)));
  goods.push(...VEHICLES.map((v) => `racing_car_${v.id}`), ...REWARD_ITEMS.map((i) => i.id));
  it('are there for every good with a place for the camera', () => {
    for (const id of goods) {
      assert.ok(existsSync(new URL(`${id}.webp`, dir)), `${id}: run tools/store-pictures/capture.mjs`);
      assert.ok(list.includes(`  ${id}: require('../../../../assets/art/store/${id}.webp')`), `${id}: run tools/store-pictures/index.mjs`);
    }
  });
  it('have no leftovers', () => assert.deepEqual(readdirSync(dir).filter((f) => !goods.includes(f.replace('.webp', ''))), []));
});
