import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { leavingPlan, wasPaid, type LeavingInput } from '../leaving.ts';

const plan = (o: Partial<LeavingInput>) => leavingPlan({ me: 'me', isHost: true, kind: 'private', paid: false, present: ['me', 'ece', 'can'], helpers: [], watchers: 0, ...o });

describe('leaving a room one runs', () => {
  it('guests, and whoever is alone, are asked nothing', () => {
    assert.deepEqual(plan({ isHost: false }), { ask: false });
    assert.deepEqual(plan({ present: ['me'] }), { ask: false });
  });
  it('a helper who is here takes over; one who is not does not count', () => {
    assert.deepEqual(plan({ helpers: ['ece'] }), { ask: true, then: 'handover', next: 'ece', people: 2 });
    assert.deepEqual(plan({ helpers: ['ece', 'can'], watchers: 3 }), { ask: true, then: 'handover', next: 'helper', people: 5 });
    assert.deepEqual(plan({ helpers: ['gone'] }), { ask: true, then: 'waits', people: 2 });
  });
  it('a paid room, or one that belongs to nobody in particular, goes to whoever is here longest', () => {
    assert.deepEqual(plan({ paid: true }), { ask: true, then: 'handover', next: 'longest', people: 2 });
    assert.deepEqual(plan({ kind: 'free', present: ['ece'] }), { ask: true, then: 'handover', next: 'ece', people: 1 });
  });
  it('spectators run nothing', () => {
    assert.deepEqual(plan({ present: ['me'], watchers: 2 }), { ask: true, then: 'waits', people: 2 });
    assert.deepEqual(plan({ present: ['me'], watchers: 2, paid: true }), { ask: true, then: 'stays', people: 2 });
  });
  it('knows a paid room without being told', () => {
    const at = '2026-12-28T10:00:00Z';
    const h = (n: number) => Date.parse(at) + n * 3_600_000;
    assert.equal(wasPaid(undefined, { access: 'public', createdAt: at }, h(3)), false);
    assert.equal(wasPaid(undefined, { access: 'public', createdAt: at }, h(4)), true);
    assert.equal(wasPaid(undefined, { access: 'password', createdAt: at }, h(3)), true);
    assert.equal(wasPaid(false, { access: 'password', createdAt: at }, h(3)), false);
  });
});

// Until 2026-12-28 the view that sends whoever is not in the room to the join page was still there while one left: it brought them straight back in.
it('the room forgets me only after its view is gone', () => {
  const code = readFileSync(new URL('../../screens/WorldScreen.tsx', import.meta.url), 'utf8');
  const [host, view] = [code.slice(0, code.indexOf('function WorldView(')), code.slice(code.indexOf('function WorldView('))];
  assert.ok(host.includes('setJoined(null)'), 'forgotten by the screen around the view');
  assert.ok(!view.includes('setJoined(null)'), 'never by the view itself');
  assert.ok(host.indexOf('if (exit.way) return') > 0 && host.indexOf('if (exit.way) return') < host.indexOf('<WorldView'), 'whoever leaves sees no room any more');
});
