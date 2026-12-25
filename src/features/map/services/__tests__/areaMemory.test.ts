import assert from 'node:assert/strict';
import { it } from 'node:test';

import { AreaMemory } from '../areaMemory.ts';
import { SupabaseLandService } from '../supabaseLandService.ts';

const row = (no: number, more = {}) => ({ no, style: 'own', owner_id: `u${no}`, mini: { w: no }, ...more });

it('puts what changed over what was there, and keeps the small model that was not sent again', () => {
  const m = new AreaMemory();
  assert.deepEqual(m.known('a'), {});
  m.take('a', { items: [{ k: '2:-', v: 'x.m2', row: row(2) }, { k: '1:-', v: 'x.m1', row: row(1) }], gone: [] });
  assert.deepEqual(m.known('a'), { '2:-': 'x.m2', '1:-': 'x.m1' });
  const next = m.take('a', { items: [{ k: '1:-', v: 'y.m1', mini_same: true, row: { no: 1, style: 'own', owner_id: 'u1', people: 3 } }], gone: ['2:-'] });
  assert.deepEqual(next, [{ no: 1, style: 'own', owner_id: 'u1', people: 3, mini: { w: 1 } }]);
  assert.deepEqual(m.take('a', { items: [], gone: [] }), next);
});

it('asks with what it has, and falls back to the whole area on an older database', async () => {
  const calls: Array<[string, unknown]> = [];
  const answers: Record<string, unknown> = { land_area_seen: { items: [{ k: '1:-', v: 'a.b', row: row(1) }], gone: [] } };
  const service = new SupabaseLandService({ rpc: async (name: string, args: unknown) => { calls.push([name, args]); return { data: answers[name] ?? null, error: name in answers ? null : { code: 'PGRST202' } }; } } as never);
  await service.area('n1');
  const again = await service.area('n1');
  assert.deepEqual(calls, [['land_area_seen', { area: 'n1', known: {} }], ['land_area_seen', { area: 'n1', known: { '1:-': 'a.b' } }]]);
  assert.ok(again.ok && again.value[0]?.mini);

  const old = new SupabaseLandService({ rpc: async (name: string) => (name === 'land_area' ? { data: [row(4)], error: null } : { data: null, error: { code: 'PGRST202' } }) } as never);
  const all = await old.area('n1');
  assert.deepEqual(all.ok && all.value.map((n) => n.no), [4]);
});
