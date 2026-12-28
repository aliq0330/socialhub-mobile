import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { miniOf, TEMPLATES } from '../../../homes/public.ts';
import { plotSolid, topOf } from '../../rendering/homeModels.ts';
import { Kit } from '../../rendering/kit.ts';
import { PhoneLandService } from '../../services/phoneLandService.ts';
import { landErrorOf, SupabaseLandService } from '../../services/supabaseLandService.ts';
import { costOf, islandsOf, landMapOf, neighboursOf, PRICES, ROOFS, sampleLand, STYLE_IDS, STYLE_PRICES } from '../land.ts';
import { areaById, islandAt, plotAt } from '../layout.ts';
import { anyHouse, bestArea, looksOf, nearAreas, plotUnder } from '../plots.ts';

const sql = readFileSync('supabase/migrations/20270110000000_land.sql', 'utf8');
const city = readFileSync('supabase/migrations/20270112000000_land_city.sql', 'utf8');

describe('land: the app and the server say the same', () => {
  it('plots and prices of the main island and of every later one', () => {
    const body = /function public\._land_open[\s\S]*?\$\$;/.exec(city)![0];
    const rows = [...body.matchAll(/\((true|false), '([a-h])', '(\w+)', (\d+), (\d+), (null(?:::integer)?|\d+), (null(?:::integer)?|\d+)\)/g)];
    assert.equal(rows.length, 15);
    for (const [, main, letter, kind, plots, price, from, front] of rows) {
      const island = main === 'true' ? 1 : 2;
      const a = areaById(`i${island}-${letter}`)!;
      assert.equal(a.kind, kind);
      assert.equal(a.plots.length, Number(plots));
      const num = (v: string) => (v.startsWith('null') ? null : Number(v));
      assert.deepEqual((PRICES[main === 'true' ? 'main' : 'more'] as Record<string, unknown>)[letter!], [Number(price), num(from!), num(front!)]);
    }
    assert.equal(islandAt(1).areas.length + islandAt(2).areas.length, 15);
  });
  it('the houses and what they cost', () => {
    const rows = /into public\.land_styles[\s\S]*?on conflict/.exec(sql)![0].matchAll(/\('(\w+)', (\d+), \d+\)/g);
    assert.deepEqual(Object.fromEntries([...rows].map((r) => [r[1], Number(r[2])])), STYLE_PRICES);
    assert.match(sql, new RegExp(`roof between 0 and ${ROOFS.length - 1}`));
  });
});

describe('reading what the server says', () => {
  const raw = {
    areas: [{ id: 'i1-a', price: 0, front_from: null, front_price: null, new: true, taken: [1, 3, 'x'] }, { id: 'i1-c', price: 800, front_from: 13, front_price: 1200, taken: [] }, { id: 'i2-a', price: 0, taken: [] }, {}],
    styles: [{ id: 'own', price: 0, owned: true }, { id: 'castle', price: 2500, owned: false }, { id: 'spaceship', price: 1, owned: true }],
    mine: { area: 'i1-a', no: 3, style: 'own', roof: 99, hidden: false, mini: null, mini_version: null, home_version: 4 },
    friends: [{ area: 'i1-a', no: 1, id: 'f', name: 'Ada', avatar: null }, { area: 3 }],
    fee: 250,
    coins: 900,
  };
  const land = landMapOf(raw);
  it('reads the map and leaves out what it does not know', () => {
    assert.equal(land.areas.length, 3);
    assert.deepEqual(land.areas[0]!.taken, [1, 3]);
    assert.deepEqual(land.styles.map((s) => s.id), ['own', 'castle']);
    assert.equal(land.mine!.roof, ROOFS.length - 1);
    assert.deepEqual([land.areas[0]!.fresh, land.areas[1]!.fresh], [true, false]);
    assert.deepEqual(land.friends, [{ area: 'i1-a', no: 1, id: 'f', name: 'Ada', avatarUrl: null }]);
    assert.equal(islandsOf(land), 2);
    assert.equal(islandsOf(undefined), 1);
    assert.deepEqual(landMapOf(null), { areas: [], styles: [], mine: null, friends: [], buildings: [], deals: [], asks: 0, fee: 0, coins: 0 });
  });
  it('knows what a place costs', () => {
    const sea = land.areas[1]!;
    assert.equal(costOf(land, sea, 12), 1050);
    assert.equal(costOf(land, sea, 13), 1450);
    assert.equal(costOf({ fee: 0 }, land.areas[0]!, 2), 0);
  });
  it('a person who is not shown stays without a name', () => {
    const [a, b] = neighboursOf([{ no: 1, hidden: true }, { no: 3, style: 'villa', roof: 2, owner_id: 'u', owner_name: 'Ada', username: 'ada', can_knock: true, built: true }]);
    assert.equal(a!.owner, null);
    assert.equal(b!.owner!.name, 'Ada');
    assert.equal(b!.canKnock, true);
  });
});

describe('what stands on the plots', () => {
  const land = sampleLand(null);
  const town = { ...land.areas[0]!, taken: [1, 2, 3] };
  const homes = neighboursOf([{ no: 1, hidden: true }, { no: 2, style: 'castle', roof: 1, owner_id: 'u', owner_name: 'Ada', people: 2 }]);
  it('free ground, houses, and the same unnamed house before and after it was read', () => {
    const before = looksOf(town, undefined, null, null);
    const after = looksOf(town, homes, null, null);
    assert.deepEqual(before.get(1), after.get(1));
    assert.deepEqual(before.get(1), { kind: 'house', look: anyHouse(1) });
    assert.deepEqual(after.get(2), { kind: 'house', look: { style: 'castle', roof: 1, mini: null, lit: true } });
    assert.deepEqual(after.get(4), { kind: 'free' });
  });
  it('a house to try stands only on its plot', () => {
    const m = looksOf(town, homes, null, { area: 'i1-a', no: 7, style: 'dome', roof: 0 });
    assert.equal((m.get(7) as { look: { style: string } }).look.style, 'dome');
    assert.deepEqual(m.get(8), { kind: 'free' });
  });
  it('every house stands inside its ground and under its sign', () => {
    const a = areaById('i1-a')!;
    const p = a.plots[0]!;
    const look = [...STYLE_IDS.map((style) => ({ style, mini: null })), ...TEMPLATES.map((t) => ({ style: 'own' as const, mini: miniOf(t.make()) }))];
    for (const l of look) {
      const full = { ...l, roof: 1, lit: true };
      const k = new Kit();
      plotSolid(k, { ...p, y: 0, ry: 0 }, { kind: 'house', look: full }, 0);
      const s = k.solid();
      let top = 0;
      for (let i = 0; i < s.position.length; i += 3) {
        assert.ok(Math.abs(s.position[i]! - p.x) < 4.7 && Math.abs(s.position[i + 2]! - p.z) < 4.7, `${l.style}: ${s.position[i]! - p.x}, ${s.position[i + 2]! - p.z}`);
        top = Math.max(top, s.position[i + 1]!);
      }
      assert.ok(topOf(full) > top - 0.9 && topOf(full) < top + 2.5, `${l.style}: sign ${topOf(full)}, top ${top}`);
      // fewer and fewer pieces the farther away it is seen
      const count = ([0, 1, 2] as const).map((f) => {
        const q = new Kit();
        plotSolid(q, p, { kind: 'house', look: full }, f);
        return q.corners / 3;
      });
      assert.ok(count[0]! < (l.style === 'own' ? 6500 : 4200) && count[1]! < 2000 && count[2]! < 260 && count[1]! < count[0]! && count[2]! < count[1]!, `${l.style}: ${count}`);
    }
  });
  it('reads only the neighbourhoods somebody looks at', () => {
    const a = areaById('i1-a')!;
    assert.deepEqual(nearAreas(land, { x: 0, z: 0, d: 700 }), []);
    assert.equal(nearAreas(land, { x: a.x, z: a.z, d: 60 })[0], 'i1-a');
    assert.ok(!nearAreas(land, { x: a.x, z: a.z, d: 60 }).includes('i1-b'));
    assert.deepEqual(nearAreas(undefined, { x: 0, z: 0, d: 60 }), []);
  });
  it('shows friends first to whoever looks for a place', () => {
    const f = { area: 'i1-h', no: 2, id: 'x', name: 'X', avatarUrl: null };
    assert.equal(bestArea({ ...land, friends: [f] }), 'i1-h');
    assert.equal(bestArea({ ...land, friends: [{ ...f, area: 'i1-b' }] }), 'i1-a');
    assert.equal(bestArea({ ...land, areas: land.areas.map((a) => (a.id === 'i1-d' ? { ...a, taken: [1] } : a)) }), 'i1-d');
  });
  it('finds the plot under a finger', () => {
    const p = plotAt('i1-b', 4)!;
    assert.equal(plotUnder(land, p.x + 3, p.z - 3), p);
    const turned = plotAt('i1-f', 20)!;
    assert.equal(plotUnder(land, turned.x + Math.sin(turned.ry) * 4.2, turned.z + Math.cos(turned.ry) * 4.2), turned);
    assert.equal(plotUnder(land, 0, 0), null);
    assert.equal(plotUnder({ areas: [] }, p.x, p.z), null);
  });
});

describe('the services', () => {
  it('without an account a free plot is kept on the phone', async () => {
    const map = new Map<string, string>();
    const s = new PhoneLandService({ getItem: async (k) => map.get(k) ?? null, setItem: async (k, v) => void map.set(k, v), removeItem: async (k) => void map.delete(k) }, 'u');
    const codeOf = (r: { ok: boolean }) => ('code' in r ? r.code : null);
    assert.equal(codeOf(await s.take('i1-c', 1)), 'not_enough_coins');
    assert.equal(codeOf(await s.take('i1-a', 99)), 'not_found');
    assert.ok((await s.take('i1-a', 4)).ok);
    assert.equal(codeOf(await s.look({ style: 'castle' })), 'not_owned');
    assert.ok((await s.look({ style: 'tower', roof: 3 })).ok);
    const r = await s.map();
    assert.ok(r.ok && r.value.mine!.style === 'tower' && r.value.mine!.no === 4 && r.value.areas[0]!.taken.includes(4));
    assert.ok((await s.leave()).ok);
    const e = await s.map();
    assert.ok(e.ok && e.value.mine === null);
  });
  it('sends what the functions take, and words what went wrong', async () => {
    const calls: [string, unknown][] = [];
    const s = new SupabaseLandService({ rpc: (async (fn: string, args: unknown) => (calls.push([fn, args]), { data: null, error: { message: 'plot_taken' } })) as never });
    const r = await s.take('i1-a', 2, 'req', 0, true);
    assert.ok(!r.ok && r.code === 'plot_taken' && r.message.length > 5);
    assert.deepEqual(calls[0], ['land_take', { area: 'i1-a', plot: 2, request: 'req', expected: 0, hide: true }]);
    assert.equal(landErrorOf({ code: 'PGRST202', message: 'x' }), 'missing');
    assert.equal(landErrorOf({ message: 'account_suspended' }), 'account_restricted');
    // every name exists in the migration
    for (const [fn, args] of [['land_look', ['new_style', 'new_roof', 'new_hidden', 'new_mini', 'new_mini_version']], ['land_style_buy', ['wanted', 'request', 'expected']], ['land_take', ['area', 'plot', 'request', 'expected', 'hide']]] as const) {
      const head = new RegExp(`function public\\.${fn}\\(([^)]*)\\)`).exec(sql)![1]!;
      for (const a of args) assert.match(head, new RegExp(`\\b${a}\\b`));
    }
  });
});
