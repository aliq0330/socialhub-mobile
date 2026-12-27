import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { SHUT_VENUES, VENUE_TYPE_IDS } from '../../venues/public.ts';
import { countdown, minutesLeft, phaseOf, readClock, SOON_MS } from '../engine/roomClock.ts';

const T = 1_800_000_000_000;
const row = (expires: number | null, closing: number | null = null, server = T) => ({ kind: 'private', number: null, expires_at: expires === null ? null : new Date(expires).toISOString(), closing_at: closing === null ? null : new Date(closing).toISOString(), now: new Date(server).toISOString() });

describe('the clock of a room', () => {
  it('goes from running to soon, the last match and the last minutes', () => {
    const c = readClock(row(T + 3_600_000), T)!;
    assert.equal(phaseOf(c, T), 'running');
    assert.equal(phaseOf(c, T + 3_600_000 - SOON_MS + 1), 'soon');
    assert.equal(phaseOf(c, T + 3_600_001), 'overtime');
    assert.equal(phaseOf(readClock(row(T, T + 180_000), T)!, T + 10), 'closing');
    assert.equal(phaseOf(readClock({ ...row(null), kind: 'open' }, T), T), 'none');
    assert.equal(phaseOf(null, T), 'none');
  });
  it('counts by the server even when the phone is wrong', () => {
    const phone = T - 7 * 60_000;
    const c = readClock(row(T + 600_000, null, T), phone)!;
    assert.equal(countdown(c.expiresAt! - phone), '10:00');
  });
  it('writes the time that is left', () => {
    assert.equal(countdown(-5), '0:00');
    assert.equal(countdown(61_000), '1:01');
    assert.equal(minutesLeft(T + 61_000, T), 2);
  });
});

describe('the venues that are shut', () => {
  it('are the same in the app and in the database', () => {
    const sql = readFileSync(new URL('../../../../supabase/migrations/20270215000000_open_rooms.sql', import.meta.url), 'utf8');
    const block = sql.slice(sql.indexOf('insert into public.venue_doors'));
    const doors = [...block.slice(0, block.indexOf('on conflict')).matchAll(/\('([a-z-]+)', (true|false),/g)].map((m) => [m[1], m[2] === 'true'] as const);
    assert.equal(doors.length, 15);
    assert.deepEqual(doors.filter(([, open]) => !open).map(([id]) => id).sort(), [...SHUT_VENUES].sort());
    for (const id of SHUT_VENUES) assert.ok(Object.values(VENUE_TYPE_IDS as Record<string, string>).includes(id), id);
  });
});
