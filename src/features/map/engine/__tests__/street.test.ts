import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { SeenAnswers } from '../../../../shared/utils/seen.ts';
import { fetchStreet } from '../../services/streetService.ts';
import { MOST_FLOORS } from '../buildings.ts';
import { ROOFS, STYLE_IDS } from '../land.ts';
import { actAt, floorBand, gait, keepPlaces, pictureOf, placeAt, placesOf, STREET_FRIENDS, streetOf, streetSize, whereIs, type StreetFriend } from '../street.ts';
import { chimneyOf, isDay, isLate, skyHour } from '../sky.ts';

const row = (id: string, more: Record<string, unknown> = {}) => ({ id, username: `u_${id}`, name: `User ${id}`, avatar: null, online: true, built: true, can_visit: false, can_knock: true, people: 0, ...more });
const friend = (id: string, more: Record<string, unknown> = {}): StreetFriend => streetOf({ friends: [row(id, more)] }).friends[0]!;

describe('the street: reading what the server says', () => {
  it('reads homes and leaves out what makes no sense', () => {
    const s = streetOf({ me: { style: 'castle', roof: 99, built: true }, total: 30, friends: [row('a', { style: 'spaceship', floor: 9, floors: 4 }), { id: 3 }, row('b', { style: 'own', storeys: 2, top: 1, name: '' })] });
    assert.deepEqual([s.me.style, s.me.roof, s.total, s.friends.length], ['castle', ROOFS.length - 1, 30, 2]);
    assert.deepEqual([s.friends[0]!.style, s.friends[0]!.floor], [null, 3]);
    assert.equal(s.friends[1]!.name, 'u_b');
    assert.deepEqual(streetOf(null).friends, []);
    assert.equal(streetOf({ friends: Array.from({ length: 12 }, (_, i) => row(String(i))) }).friends.length, STREET_FRIENDS);
  });
  it('asks once, keeps the answer while nothing changed, and does with the friends alone on an older database', async () => {
    const asked: string[] = [];
    const answers: unknown[] = [{ data: { hash: 'h', value: { friends: [row('a')], total: 1 } }, error: null }, { data: { same: true }, error: null }];
    const seen = new SeenAnswers();
    const client = { rpc: (name: string, args: unknown) => { asked.push(`${name} ${JSON.stringify(args)}`); return Promise.resolve(answers.shift()); } } as never;
    assert.deepEqual(await fetchStreet(client, seen), await fetchStreet(client, seen));
    assert.deepEqual(asked, ['home_street {"seen":null}', 'home_street {"seen":"h"}']);
    const old = { rpc: (name: string) => Promise.resolve(name === 'home_street' ? { data: null, error: { code: 'PGRST202' } } : { data: [{ user_id: 'x', username: 'ada', display_name: null, avatar_url: null, online: true }], error: null }) } as never;
    const s = await fetchStreet(old, new SeenAnswers());
    assert.deepEqual([s.friends[0]!.name, s.friends[0]!.style, s.friends[0]!.canKnock], ['ada', null, false]);
    await assert.rejects(fetchStreet({ rpc: () => Promise.resolve({ data: null, error: { message: 'no' } }) } as never, new SeenAnswers()), /no/);
  });
});

describe('the street: who is where and what can be done', () => {
  it('a place is told only when it is known, and being in a home is being at home', () => {
    assert.deepEqual([whereIs({ online: true }, undefined), whereIs({ online: true }, 'nightclub'), whereIs({ online: true }, 'home'), whereIs({ online: false }, undefined)], ['home', 'out', 'home', 'away']);
  });
  it('the one button', () => {
    assert.equal(actAt(friend('a'), 'out'), 'join');
    assert.equal(actAt(friend('a', { can_visit: true }), 'away'), 'enter');
    assert.equal(actAt(friend('a'), 'home'), 'knock');
    assert.equal(actAt(friend('a', { floor: 2, floors: 4 }), 'home'), 'ring');
    assert.equal(actAt(friend('a'), 'away'), 'profile');
    assert.equal(actAt(friend('a', { can_knock: false }), 'home'), 'profile');
  });
  it('houses stay where they are when the order changes', () => {
    const [a, b, c] = [friend('a'), friend('b'), friend('c')];
    assert.deepEqual(keepPlaces(['b', 'a'], [c, a, b]).map((f) => f.id), ['b', 'a', 'c']);
    assert.deepEqual(keepPlaces([], [c, a]).map((f) => f.id), ['c', 'a']);
  });
  it('mine first, empty ground at the end while there is room', () => {
    const kinds = (n: number, total: number) => placesOf({ ...streetOf({ friends: Array.from({ length: n }, (_, i) => row(String(i))) }), total }).map((p) => p.kind[0]).join('');
    assert.deepEqual([kinds(0, 0), kinds(2, 2), kinds(8, 20)], ['mff', 'mfff', 'mffffffff']);
    assert.equal(placesOf(streetOf(null)).filter((p) => p.kind === 'free').length, 2);
  });
});

describe('the street: pictures', () => {
  const made = readFileSync('src/features/map/street/pictures.ts', 'utf8');
  const names = [...made.matchAll(/ {2}(\w+): require\('..\/..\/..\/..\/(.+?)'\)/g)];
  it('every home the map knows has its picture and its light', () => {
    const known = new Set(names.map((m) => m[1]));
    const need = new Set(['free', 'free_day', 'town', 'panes', 'panes_awake', 'owl', 'sparrow', 'bird', 'butterfly', 'moon', 'glow', 'cloud_0', 'cloud_1', 'cloud_2']);
    const look = (more: Record<string, unknown>) => [false, true].forEach((day) => Object.values(pictureOf(friend('a', more), 'a', day)).forEach((n) => need.add(n)));
    for (const style of STYLE_IDS) for (let roof = 0; roof < ROOFS.length; roof++) look({ style, roof });
    for (const top of [0, 1, 2]) look({ style: 'own', top });
    look({ style: 'own', storeys: 2 });
    for (let floors = 1; floors <= MOST_FLOORS; floors++) look({ style: 'villa', floors, floor: 0 });
    look({});
    assert.deepEqual([...need].filter((n) => !known.has(n)), []);
    assert.deepEqual([...known].filter((n) => !need.has(n!)), []);
  });
  it('the files are there and nothing else is', () => {
    for (const m of names) assert.ok(existsSync(m[2]!), m[2]);
    assert.equal(readdirSync('assets/street').filter((f) => f.endsWith('.webp')).length, names.length);
  });
  it('somebody without a place on the map always has the same cottage', () => {
    assert.deepEqual(pictureOf(friend('zeynep'), 'zeynep'), pictureOf(friend('zeynep'), 'zeynep'));
    assert.match(pictureOf(friend('zeynep'), 'zeynep').house, /^cottage_\d$/);
  });
  it('the floors of a building lie one over the other inside its picture', () => {
    for (let floors = 1; floors <= MOST_FLOORS; floors++) {
      let below = 0;
      for (let f = 0; f < floors; f++) {
        const b = floorBand(floors, f);
        assert.ok(b.from >= below - 1e-9 && b.to > b.middle && b.middle > b.from && b.to < 1);
        below = b.to;
      }
    }
  });
});

describe('the street: its sky', () => {
  const hours = Array.from({ length: 24 }, (_, h) => h);
  it('the light theme is always day, the dark one always night', () => {
    for (const h of hours) assert.deepEqual([isDay(skyHour(false, h)), isDay(skyHour(true, h))], [true, false], String(h));
    assert.deepEqual([7, 13, 19].map((h) => skyHour(false, h)), ['morning', 'noon', 'golden']);
    assert.deepEqual([6, 13, 19, 23].map((h) => skyHour(true, h)), ['dusk', 'night', 'dusk', 'night']);
  });
  it('Catpa sleeps only late at night', () => {
    assert.deepEqual(hours.filter((h) => isLate(skyHour(true, h), h)), [0, 1, 2, 3, 4, 23]);
    assert.ok(hours.every((h) => !isLate(skyHour(false, h), h)));
  });
  it('by day another picture of the same house, and the open door instead of the light', () => {
    assert.deepEqual(pictureOf(friend('a', { style: 'castle', roof: 4 }), 'a', true), { house: 'castle_4_day', light: 'castle_in' });
    assert.deepEqual(pictureOf(friend('a', { style: 'castle', roof: 4 }), 'a'), { house: 'castle_4', light: 'castle_lit' });
  });
  it('smoke only where there is a chimney, and inside the picture', () => {
    for (const s of STYLE_IDS) {
      const c = chimneyOf(`${s}_0_day`);
      assert.equal(!!c, ['cottage', 'tower', 'lighthouse'].includes(s), s);
      if (c) assert.ok(c.x > 0.5 && c.x < 0.9 && c.y > 0.3 && c.y < 0.7);
    }
    assert.equal(chimneyOf('flats_3_day'), null);
  });
});

describe('the street: moving', () => {
  it('fits every phone and stops at a house', () => {
    for (const w of [320, 390, 430, 1024]) {
      const s = streetSize(w);
      assert.ok(s.step <= Math.max(w, 270) && s.side >= 0);
      assert.equal(placeAt(s.step * 2.4, s.step, 9), 2);
      assert.equal(placeAt(s.step * 40, s.step, 9), 8);
      assert.equal(placeAt(-50, s.step, 9), 0);
    }
  });
  it('stands, walks and runs', () => {
    assert.deepEqual([gait(0, 60).clip, gait(90, 60).clip, gait(900, 60).clip], ['Idle', 'Walk', 'Run']);
    assert.deepEqual([gait(-90, 60).side, gait(90, 60).side, gait(3, 60).side], [-1, 1, 0]);
  });
});
