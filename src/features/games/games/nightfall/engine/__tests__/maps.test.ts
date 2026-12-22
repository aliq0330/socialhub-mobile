import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { sanitizeSettings, defaultSettings } from '../../client/settingsModel.ts';
import { LIGHT_CELL, LIGHT_COLS, LIGHT_SLICES, mapFingerprint } from '../lightGrid.ts';
import { MAPS, MAP_IDS, collisionBoxes, inRect, mapById, siteAt } from '../map.ts';
import type { MapDef, MapId } from '../map.ts';
import { Matchmaker } from '../matchmaker.ts';
import { HEIGHT_STAND, blockedAt } from '../movement.ts';
import { getNav, nearestNode } from '../nav.ts';
import type { Nav } from '../nav.ts';
import { parseClientMsg } from '../protocol.ts';
import type { ServerMsg } from '../protocol.ts';
import { NightfallRoom } from '../room.ts';

const TEAMS = ['attackers', 'defenders'] as const;
const maker = () => new Matchmaker(5, () => () => undefined);
const guest = (i: number, maps?: readonly MapId[]) => ({ name: `Guest ${i}`, userId: null, verified: false, rejoin: i.toString(16).padStart(32, '0'), ...(maps ? { maps } : {}) });

/** Metres to walk from a node to every other one. */
function walk(nav: Nav, from: number): Float64Array {
  const far = new Float64Array(nav.nodes.length).fill(Infinity);
  far[from] = 0;
  const queue = [from];
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] as number;
    const a = nav.nodes[i]!;
    for (const j of a.next) {
      const b = nav.nodes[j]!;
      const d = (far[i] as number) + Math.hypot(a.x - b.x, a.z - b.z);
      if (d < (far[j] as number) - 0.01) {
        far[j] = d;
        queue.push(j);
      }
    }
  }
  return far;
}

const toSite = (map: MapDef, nav: Nav, far: Float64Array, id: string) => Math.min(...nav.nodes.map((n, i) => (siteAt(map, n.x, n.z, n.y) === id ? (far[i] as number) : Infinity)));

describe('NIGHTFALL maps', () => {
  for (const id of MAP_IDS) {
    const map = MAPS[id];
    const boxes = collisionBoxes(map);

    it(`${id}: spawns are free, in the buy zone, and enough for ten`, () => {
      assert.equal(map.id, id);
      for (const team of TEAMS) {
        assert.ok(map.spawns[team].length >= 5, `${team}: ${map.spawns[team].length} spawns`);
        for (const sp of map.spawns[team]) {
          assert.equal(blockedAt(boxes, sp.x, 0.01, sp.z, HEIGHT_STAND), false, `${team} spawn ${sp.x},${sp.z}`);
          assert.ok(inRect(map.buyZones[team], sp.x, sp.z), `${team} spawn ${sp.x},${sp.z} outside the buy zone`);
        }
      }
    });

    it(`${id}: both teams reach both sites, the defenders first`, () => {
      const nav = getNav(map);
      const [a, d] = TEAMS.map((team) => {
        const sp = map.spawns[team][0]!;
        return walk(nav, nearestNode(nav.nodes, sp.x, 0, sp.z));
      }) as [Float64Array, Float64Array];
      for (const site of map.sites) {
        const far = toSite(map, nav, a, site.id);
        const near = toSite(map, nav, d, site.id);
        assert.ok(far < 140 && near < far, `site ${site.id}: attackers ${far.toFixed(0)} m, defenders ${near.toFixed(0)} m`);
      }
    });

    it(`${id}: nobody can leave it`, () => {
      const b = map.bounds;
      for (const n of getNav(map).nodes) assert.ok(n.x > b.x0 && n.x < b.x1 && n.z > b.z0 && n.z < b.z1, `${n.x},${n.z}`);
    });

    it(`${id}: its light was baked from the map as it is now`, () => {
      const file = id === 'industrial' ? ['textures', 'light.json'] : ['maps', id, 'light.json'];
      const meta = JSON.parse(readFileSync(join(process.cwd(), 'assets', 'nightfall', ...file), 'utf8')) as { fingerprint: string; width: number; height: number };
      assert.equal(meta.fingerprint, mapFingerprint(map), 'the map changed: run tools/nightfall/bake_light.mts, then build_pictures.py ... light');
      assert.equal(meta.width, Math.ceil((map.bounds.x1 - map.bounds.x0) / LIGHT_CELL) * LIGHT_COLS);
      assert.equal(meta.height, Math.ceil((map.bounds.z1 - map.bounds.z0) / LIGHT_CELL) * Math.ceil(LIGHT_SLICES.length / LIGHT_COLS));
    });

    it(`${id}: has its picture for the menu`, () => {
      assert.ok(existsSync(join(process.cwd(), 'assets', 'nightfall', 'maps', `card_${id}.jpg`)));
    });
  }

  it('an unknown map is the first one', () => {
    assert.equal(mapById('moon').id, 'industrial');
    assert.equal(mapById(undefined).id, 'industrial');
  });
});

describe('NIGHTFALL choosing a map', () => {
  it('an app from before the maps gets the first map', () => {
    assert.deepEqual(parseClientMsg('{"t":"quick","size":4}'), { t: 'quick', size: 4, map: 'industrial' });
    const hello = parseClientMsg(`{"t":"hello","v":1,"name":"Ada","token":null,"rejoin":"${'0'.repeat(32)}"}`);
    assert.ok(hello && hello.t === 'hello');
    assert.deepEqual(hello.maps, ['industrial']);
    assert.equal(maker().quick(4, 'any', ['industrial'])?.mapId, 'industrial');
  });

  it('nonsense is no map', () => {
    const odd = parseClientMsg('{"t":"quick","size":4,"map":"__proto__"}');
    assert.ok(odd === null || (odd.t === 'quick' && odd.map === 'industrial'));
    assert.equal(parseClientMsg('{"t":"map","map":"constructor"}'), null);
  });

  it('a quick match joins a room of the asked map, and never one the app does not have', () => {
    const m = maker();
    const bazaar = m.quick(4, 'bazaar')!;
    assert.equal(bazaar.mapId, 'bazaar');
    bazaar.join(guest(1, MAP_IDS));
    assert.equal(m.quick(4, 'bazaar'), bazaar);
    assert.equal(m.quick(4, 'any'), bazaar, 'any map: the room where somebody waits');
    assert.notEqual(m.quick(4, 'glacier'), bazaar);
    assert.equal(m.quick(4, 'any', ['industrial'])?.mapId, 'industrial');
  });

  it('"any" gives every map a turn', () => {
    const m = maker();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(m.create(4, true, 'any')!.mapId);
    assert.deepEqual([...seen].sort(), [...MAP_IDS].sort());
  });

  it('only the one who opened a private room changes the map, and only in the lobby', () => {
    const sent: { to: number; m: ServerMsg }[] = [];
    const room = new NightfallRoom({ code: 'MAPS1', priv: true, size: 2, seed: 3 }, (to, m) => void sent.push({ to, m }));
    const a = room.join(guest(1, MAP_IDS)) as number;
    const b = room.join(guest(2, MAP_IDS)) as number;
    room.handle(b, { t: 'map', map: 'glacier' });
    assert.equal(room.mapId, 'industrial');
    room.handle(a, { t: 'map', map: 'glacier' });
    assert.equal(room.mapId, 'glacier');
    assert.equal(room.lobbyState().map, 'glacier');
    for (const id of [a, b]) room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < 60 * 10 && room.phase !== 'match'; i++) room.step();
    assert.equal(room.phase, 'match');
    room.handle(a, { t: 'map', map: 'bazaar' });
    assert.equal(room.mapId, 'glacier');
    const start = sent.find((s) => s.to === b && s.m.t === 'match')?.m;
    assert.ok(start?.t === 'match' && start.map === 'glacier');
    const zone = MAPS.glacier.buyZones;
    for (const p of room.players.values()) assert.ok(inRect(zone[p.team], p.mv.x, p.mv.z), 'players stand in their own buy zone of the new map');
  });

  it('a room with somebody on an old app keeps to the maps that app has', () => {
    const room = new NightfallRoom({ code: 'MAPS2', priv: true, size: 2, seed: 3 }, () => undefined);
    const a = room.join(guest(1, MAP_IDS)) as number;
    room.join(guest(2, ['industrial']));
    room.handle(a, { t: 'map', map: 'bazaar' });
    assert.equal(room.mapId, 'industrial');
  });

  it('public rooms keep their map', () => {
    const room = new NightfallRoom({ code: 'MAPS3', priv: false, size: 2, seed: 3 }, () => undefined);
    const a = room.join(guest(1, MAP_IDS)) as number;
    room.handle(a, { t: 'map', map: 'bazaar' });
    assert.equal(room.mapId, 'industrial');
  });

  it('the phone remembers the choice and drops a broken one', () => {
    assert.equal(defaultSettings().gameplay.map, 'any');
    assert.equal(sanitizeSettings({ gameplay: { map: 'glacier' } }).gameplay.map, 'glacier');
    assert.equal(sanitizeSettings({ gameplay: { map: 'moon' } }).gameplay.map, 'any');
  });
});
