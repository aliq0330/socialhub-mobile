import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { buildingTop, drawBuilding } from '../../rendering/buildingModels.ts';
import { Kit } from '../../rendering/kit.ts';
import type { Fineness } from '../../rendering/pieces.ts';
import { SupabaseBuildingService } from '../../services/supabaseBuildingService.ts';
import { buildingDetailOf, panelOf } from '../buildingDetail.ts';
import { BALCONIES, BUILDING_COLOURS, buildingLook, buildingsOf, MOST_FLOORS, SHAPES, WINDOWS, type BuildingLook } from '../buildings.ts';
import { landMapOf, neighboursOf, worthOf, type AreaState } from '../land.ts';
import { looksOf } from '../plots.ts';

const moving = readFileSync(new URL('../../../../../supabase/migrations/20270223000000_moving.sql', import.meta.url), 'utf8');
const sql = moving + readFileSync(new URL('../../../../../supabase/migrations/20270113000000_buildings.sql', import.meta.url), 'utf8') + readFileSync(new URL('../../../../../supabase/migrations/20270203000000_lighter_lists.sql', import.meta.url), 'utf8');
const raw = { id: 'b1', area: 'i1-a', no: 3, name: 'Deniz', shape: 1, colour: 2, floors: 3, community: { id: 'c1', name: 'Club', avatar_path: 'x/y.png' }, flats: [[0, 0, 1], [2, 3, 4]] };
const area: AreaState = { id: 'i1-a', price: 0, frontFrom: null, frontPrice: 0, fresh: false, taken: [3, 5] };
const person = (no: number, floor: number | null, people = 0) => ({ no, floor, owner_id: `u${floor}`, owner_name: 'U', style: 'cottage', roof: 0, people });

describe('apartment buildings', () => {
  it('knows the same choices as the server', () => {
    const most = (column: string) => Number(new RegExp(`${column} between 0 and (\\d+)`).exec(sql)![1]);
    assert.equal(most('shape'), SHAPES.length - 1);
    assert.equal(most('colour'), BUILDING_COLOURS.length - 1);
    assert.equal(most('balcony'), BALCONIES.length - 1);
    assert.equal(most('windows'), WINDOWS.length - 1);
    assert.equal(Number(/floors between 1 and (\d+)/.exec(sql)![1]), MOST_FLOORS);
  });
  it('reads what the server sends and survives nonsense', () => {
    const m = landMapOf({ areas: [], styles: [], buildings: [raw, null, { id: 4 }], deals: [{ building: 'b1', area: 'i1-a', no: 3, name: 'Deniz', kind: 'invite', from: 'Ada' }, 7], asks: 2, mine: { area: 'i1-a', no: 3, building: 'b1', floor: 2, balcony: 3, windows: 4, leave_at: null } });
    assert.deepEqual(m.buildings, [{ ...raw, community: { id: 'c1', name: 'Club', avatarPath: 'x/y.png' }, flats: [{ floor: 0, balcony: 0, windows: 1 }, { floor: 2, balcony: 3, windows: 4 }] }]);
    assert.deepEqual(m.deals, [{ building: 'b1', area: 'i1-a', no: 3, name: 'Deniz', kind: 'invite', from: 'Ada' }]);
    assert.equal(m.asks, 2);
    assert.deepEqual(m.mine!.flat, { building: 'b1', floor: 2, balcony: 3, windows: 4, leaveAt: null, leaveWhy: 'vote', leaveOwn: false });
    assert.equal(landMapOf({ mine: { area: 'i1-a', no: 3, building: 'b1', leave_why: 'club', leave_own: true } }).mine!.flat!.leaveOwn, true);
    // no name that I may know: the screen says what it is instead
    assert.equal(buildingsOf([{ ...raw, name: null }])[0]!.name, '');
    // a server that does not know buildings yet
    const old = landMapOf({ areas: [], styles: [], mine: { area: 'i1-a', no: 3 } });
    assert.deepEqual([old.buildings, old.deals, old.asks, old.mine!.flat], [[], [], 0, null]);
    assert.deepEqual(buildingsOf([{ ...raw, shape: 99, colour: -4, floors: 70, flats: 'x' }]).map((b) => [b.shape, b.colour, b.floors, b.flats.length]), [[SHAPES.length - 1, 0, MOST_FLOORS, 0]]);
  });
  it('has a bell for every floor from the top down, with the empty ones', () => {
    const d = buildingDetailOf({ ...raw, flats: [{ ...person(3, 0), votes: 1 }, { no: 3, hidden: true, floor: 2, since: '2026-12-01T10:00:00.123456+00:00', leave_at: '2026-12-20', leave_why: 'club' }], votes_needed: 2, club_friends: ['a', 7], offer: { floor: 1, new: false, cost: 250 }, deal: { kind: 'ask', ok: false }, open: true, deals: [{ person: { id: 'p', display_name: 'Ada', username: 'ada' }, kind: 'ask', ok: false, floor: null }] })!;
    assert.deepEqual(panelOf(d).map((x) => [x.floor, x.flat ? (x.flat.owner?.id ?? 'hidden') : null]), [[2, 'hidden'], [1, null], [0, 'u0']]);
    assert.deepEqual(d.offer, { floor: 1, fresh: false, cost: 250 });
    assert.deepEqual(d.deal, { kind: 'ask', ok: false });
    assert.equal(d.flats[0]!.votes, 1);
    assert.deepEqual(d.deals[0]!.person, { id: 'p', name: 'Ada', username: 'ada', avatarUrl: null });
    assert.equal(d.deals[0]!.floor, null);
    // the moment stays as the server wrote it, to the microsecond: a vote names it
    assert.deepEqual([d.flats[1]!.since, d.flats[1]!.leaveWhy, d.flats[0]!.leaveWhy], ['2026-12-01T10:00:00.123456+00:00', 'club', 'vote']);
    assert.deepEqual([...d.clubFriends!], ['a']);
    assert.equal(buildingDetailOf(raw)!.clubFriends, null);
    assert.equal(buildingDetailOf(null), null);
  });
  it('says what I give up by moving', () => {
    const land = { areas: [{ ...area, price: 600, frontFrom: 5, frontPrice: 1200 }], buildings: buildingsOf([raw, { ...raw, id: 'alone', flats: [[0, 0, 0]] }]) };
    const at = (no: number, flat: object | null) => worthOf(land, { area: 'i1-a', no, flat: flat as never });
    assert.deepEqual([at(3, null), at(5, null), at(5, { building: 'b1' }), at(5, { building: 'alone' }), worthOf({ areas: [], buildings: [] }, { area: 'i1-a', no: 3, flat: null })], [600, 1200, 600, 1200, 0]);
  });
  it('stands on its plot with light on the floors where somebody is', () => {
    const b = buildingsOf([raw]);
    const homes = neighboursOf([person(3, 0), person(3, 2, 2), person(5, null, 1)]);
    const looks = looksOf(area, homes, null, null, b);
    const at3 = looks.get(3)!;
    assert.equal(at3.kind, 'building');
    assert.deepEqual((at3.look as BuildingLook).flats.map((f) => [f.floor, f.lit]), [[0, false], [2, true]]);
    assert.equal(looks.get(5)!.kind, 'house');
    assert.equal(looks.get(1)!.kind, 'free');
  });
  it('shows a floor I could have, and a building I am thinking of', () => {
    const b = buildingsOf([raw]);
    const look = (p: object) => looksOf(area, [], null, { area: 'i1-a', no: 3, style: 'cottage', roof: 0, ...p }, b).get(3)!.look as BuildingLook;
    assert.equal(look({ floor: 3 }).floors, 4);
    assert.deepEqual(look({ floor: 1 }).flats.map((f) => f.floor), [0, 2, 1]);
    assert.equal(look({ floor: 1 }).floors, 3);
    // somebody lives there already: nothing is shown twice
    assert.equal(look({ floor: 2 }).flats.length, 2);
    const mine = looksOf(area, [], null, { area: 'i1-a', no: 5, style: 'villa', roof: 0, founding: { shape: 2, colour: 4, community: true } }, b).get(5)!;
    assert.deepEqual([mine.kind, (mine.look as BuildingLook).floors, (mine.look as BuildingLook).community], ['building', 1, true]);
  });
  it('stays on its plot in every shape and height, and gets simpler with the distance', () => {
    SHAPES.forEach((_, shape) => {
      for (const floors of [1, 4, MOST_FLOORS]) {
        const look: BuildingLook = { shape, colour: shape, floors, community: true, flats: Array.from({ length: floors }, (_, i) => ({ floor: i, balcony: i % 5, windows: (i + shape) % 5, lit: i % 2 === 0 })).filter((f) => f.floor !== 3) };
        const count = ([0, 1, 2] as Fineness[]).map((f) => {
          const k = new Kit();
          drawBuilding(k, look, 5, f, '#93B96C');
          const s = k.solid();
          let [wide, high] = [0, 0];
          for (let i = 0; i < s.count * 3; i += 3) {
            assert.ok(Number.isFinite(s.position[i]! + s.position[i + 1]! + s.position[i + 2]!));
            wide = Math.max(wide, Math.abs(s.position[i]!), Math.abs(s.position[i + 2]!));
            high = Math.max(high, s.position[i + 1]!);
          }
          assert.ok(wide <= 4.05, `${shape}/${floors}/${f} is ${wide} wide`);
          assert.ok(high <= buildingTop(look) + 0.05, `${shape}/${floors}/${f}: ${high}`);
          return s.index.length / 3;
        });
        assert.ok(count[0]! < 11500 && count[1]! < 3200 && count[2]! < 900, `${shape}/${floors}: ${count}`);
        assert.ok(count[0]! > count[1]! && count[1]! > count[2]!);
      }
    });
  });
  it('asks the server with the names it knows', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const s = new SupabaseBuildingService({ rpc: ((fn: string, args: Record<string, unknown>) => (calls.push([fn, args]), Promise.resolve({ data: null, error: null }))) as never });
    await s.get('b');
    await s.create({ name: null, shape: 0, colour: 0 }, null);
    await s.change('b', { shape: 1 });
    await s.dress({ balcony: 1 });
    await s.invite('b', 'p');
    await s.ask('b', 2);
    await s.answer('b', 'p', true);
    await s.decline('b');
    await s.moveIn('b', 1, 'r', 0, true);
    await s.vote(2, 'since', true);
    await s.changeFloor(1);
    await s.dissolve();
    await s.handOver('p');
    await s.chat('Deniz');
    assert.equal(calls.length, 14);
    for (const [fn, args] of calls) {
      const head = new RegExp(`function public\\.${fn}\\(([^)]*)\\)`).exec(sql);
      assert.ok(head, fn);
      assert.deepEqual(Object.keys(args), head[1]!.split(', ').filter(Boolean).map((x) => x.split(' ')[0]), fn);
    }
    const no = new SupabaseBuildingService({ rpc: (() => Promise.resolve({ data: null, error: { message: 'building_full' } })) as never });
    const r = await no.ask('b', null);
    assert.equal(!r.ok && r.code, 'building_full');
  });
  it('lights a floor only where it is told to', () => {
    assert.deepEqual(buildingLook(buildingsOf([raw])[0]!, new Set([0])).flats.map((f) => f.lit), [true, false]);
  });
});
