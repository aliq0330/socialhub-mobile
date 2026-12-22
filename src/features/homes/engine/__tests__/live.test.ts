import assert from 'node:assert/strict';
import { it } from 'node:test';

import { PIECES } from '../catalog.ts';
import { gatesOf, musicAt, openNow, withinReach, withState } from '../live.ts';
import { isDoor } from '../openings.ts';
import { TEMPLATES } from '../templates/index.ts';

const villa = TEMPLATES.find((t) => t.id === 'villa')!.make();

it('doors open for whoever is near, on that floor only', () => {
  const gates = gatesOf(villa);
  const door = gates.find((g) => g.near && g.l === 0)!;
  assert.ok(!openNow(gates, {}, []).size);
  assert.ok(openNow(gates, {}, [{ l: 0, x: door.x + 0.5, z: door.z }]).has(door.id));
  assert.ok(!openNow(gates, {}, [{ l: 1, x: door.x, z: door.z }]).has(door.id));
  assert.ok(openNow(gates, { [door.id]: true }, []).has(door.id));
  const country = gatesOf(TEMPLATES.find((t) => t.id === 'country')!.make());
  assert.ok(country.some((g) => !g.near), 'windows wait for a hand');
  assert.ok(villa.openings.filter(isDoor).length > 3);
});

it('a lamp is within reach, switched, and the plan stays as it was', () => {
  const lamp = villa.items.find((i) => PIECES[i.k]!.act === 'light' && PIECES[i.k]!.place === 'floor' && i.l === 0)!;
  const r = withinReach(villa, {}, 0, lamp.x + 0.3, lamp.z)!;
  assert.equal(r.on, true);
  const off = withState(villa, { [lamp.id]: false });
  assert.equal(off.items.find((i) => i.id === lamp.id)!.on, false);
  assert.equal(lamp.on, undefined);
  assert.equal(withState(villa, {}), villa);
});

it('music fades with distance and stops with its switch', () => {
  const home = { ...villa, items: [{ id: 'm', k: 'speaker-floor', l: 0, x: 0, y: 0, z: 0, r: 0, s: 1 }] };
  assert.equal(musicAt(home, {}, 0, 0, 0), 0);
  assert.equal(musicAt(home, { m: true }, 0, 1, 0), 1);
  assert.ok(musicAt(home, { m: true }, 0, 10, 0) < 0.7);
  assert.ok(musicAt(home, { m: true }, 1, 1, 0) < 1);
  assert.equal(musicAt(home, { m: true }, 0, 30, 0), 0);
});

it('the television listens to the sofa, and the lamp overhead comes last', () => {
  const thing = (id: string, k: string, x: number) => ({ id, k, l: 0, x, y: 0, z: 0, r: 0, s: 1 });
  const home = { ...villa, openings: [], items: [thing('tv', 'tv-65', 4), thing('up', 'pendant-dome', 0.5)] };
  assert.equal(withinReach(home, {}, 0, 0, 0)!.id, 'up');
  assert.equal(withinReach(home, {}, 0, 0, 0, true)!.id, 'tv');
  assert.equal(withinReach(home, {}, 1, 0, 0, true), null);
  assert.equal(withinReach({ ...home, items: [...home.items, thing('side', 'lamp-table', 0.8)] }, {}, 0, 0, 0)!.id, 'side');
});
