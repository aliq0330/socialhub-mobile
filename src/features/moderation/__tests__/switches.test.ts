import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ALWAYS_ON, closedBy, closedGames, gameState } from '../domain/switches.ts';
import { mapSwitches } from '../services/mappers.ts';

const SQL = readFileSync(join('supabase', 'migrations', '20270305000000_feature_switches.sql'), 'utf8');

describe('the switches of the staff panel', () => {
  const s = mapSwitches({ disabled_features: ['venues', 3], games: { okey: 'staff', chess: 'off', ludo: 'on', x: 1 }, notes: { venues: 'Yarın', y: 2 } });

  it('reads the answer of the server; odd things are left out', () => {
    assert.deepEqual(s, { disabled: ['venues'], games: { okey: 'staff', chess: 'off' }, notes: { venues: 'Yarın' } });
    assert.deepEqual(mapSwitches(null), { disabled: [], games: {}, notes: {} });
  });

  it('counts what is not open to everybody', () => {
    assert.deepEqual(['okey', 'chess', 'ludo'].map((id) => gameState(s, id)), ['staff', 'off', 'on']);
    assert.equal(closedGames(s, ['okey', 'chess', 'ludo', 'pool']), 2);
  });

  it('tells which switch closes a module whose own is on', () => {
    const needs = (id: string) => (id === 'venues' ? ['world', 'map'] : []);
    assert.equal(closedBy(s, 'map', needs), 'venues');
    assert.equal(closedBy(s, 'venues', needs), null);
    assert.equal(closedBy(s, 'chat', needs), null);
  });

  it('the server keeps the same modules open', () => {
    assert.ok(SQL.includes(`if feature in (${ALWAYS_ON.map((x) => `'${x}'`).join(', ')}) then raise exception 'not_allowed'`));
  });

  it('nobody but the gate and the panel names a game as a module', () => {
    assert.ok(!readdirSync(join('src', 'features')).includes('okey'));
  });
});
