import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ANALYTICS_QUEUE, createAnalytics, type AnalyticsTransport } from '../client.ts';
import { createBatchQueue } from '../queue.ts';
import { EVENT_SCHEMA, isAllowedValue, sanitizeProps, screenName, type AnalyticsEvent } from '../schema.ts';

const MIGRATIONS = fileURLToPath(new URL('../../../../supabase/migrations/', import.meta.url));

describe('analytics schema', () => {
  it('is the same list the database accepts', () => {
    // every migration that writes the list, in their order: a later one replaces the row
    const rows = readdirSync(MIGRATIONS).sort().flatMap((f) => {
      const sql = readFileSync(MIGRATIONS + f, 'utf8');
      const from = sql.indexOf('insert into public.analytics_schema');
      if (from < 0) return [];
      const block = sql.slice(from, sql.indexOf('on conflict (name) do update set props', from));
      return [...block.matchAll(/\('([a-z_]+)',\s*array\[([^\]]*)\]/g)].map((m) => [m[1], [...m[2]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1])]);
    });
    assert.deepEqual(Object.fromEntries(rows), Object.fromEntries(Object.entries(EVENT_SCHEMA).map(([k, v]) => [k, [...v]])));
  });
  it('keeps only declared props with safe values', () => {
    assert.deepEqual(sanitizeProps('message_send', { kind: 'dm', media: true, content: 'hello', user_id: 'x' } as never), { kind: 'dm', media: true });
    assert.deepEqual(sanitizeProps('room_join', { venue: 'a sentence with spaces', outcome: 'ok' }), { outcome: 'ok' });
    assert.deepEqual(sanitizeProps('perf_sample', { fps: 29.98765, ms: Number.NaN, area: 'world' }), { fps: 29.99, area: 'world' });
    assert.ok(!isAllowedValue('x'.repeat(61)));
    assert.ok(!isAllowedValue({}));
  });
  it('turns routes into patterns without ids', () => {
    assert.equal(screenName(['(tabs)', 'chat', '[id]']), '/chat/[id]');
    assert.equal(screenName(['user', '3f2a9c1e-1111-4222-8333-444455556666']), '/user/[id]');
    assert.equal(screenName(['events', '42', 'edit']), '/events/[id]/edit');
    assert.equal(screenName([]), '/');
    assert.equal(screenName(['ğü şey']), '/[other]');
  });
});

describe('batch queue', () => {
  it('flushes by size or age and drops the oldest when full', () => {
    const q = createBatchQueue<number>({ max: 3, batch: 2, flushAt: 3, flushAfterMs: 1000 });
    q.push(1, 0);
    assert.equal(q.due(500), false);
    assert.equal(q.due(1000), true);
    q.push(2, 10);
    q.push(3, 20);
    q.push(4, 30);
    assert.equal(q.size(), 3);
    assert.equal(q.dropped(), 1);
    assert.deepEqual(q.take(40), [2, 3]);
    q.restore([2, 3], 50);
    assert.deepEqual(q.take(60), [2, 3]);
    assert.deepEqual(q.take(60), [4]);
    assert.equal(q.due(10_000), false);
  });
});

function setup(enabled = true) {
  let on = enabled;
  let id = 'install-1';
  const sent: { id: string; events: AnalyticsEvent[] }[] = [];
  const forgotten: string[] = [];
  let fail = false;
  let clock = 1_000_000;
  const transport: AnalyticsTransport = {
    async send(installId, events) {
      if (fail) return false;
      sent.push({ id: installId, events });
      return true;
    },
    async forget(installId) {
      forgotten.push(installId);
      return true;
    },
  };
  const a = createAnalytics({
    now: () => clock,
    isEnabled: () => on,
    installId: async () => id,
    rotateInstallId: async () => {
      const old = id;
      id = 'install-2';
      return old;
    },
  });
  return {
    a,
    transport,
    sent,
    forgotten,
    setOn: (v: boolean) => (on = v),
    setFail: (v: boolean) => (fail = v),
    advance: (ms: number) => (clock += ms),
  };
}

describe('analytics client', () => {
  it('queues without a transport and sends in batches once one exists', async () => {
    const t = setup();
    for (let i = 0; i < 5; i++) t.a.track('screen_view', { screen: '/home' });
    assert.equal(await t.a.tick(true), 0);
    assert.equal(t.a.pending(), 5);
    t.a.setTransport(t.transport);
    assert.equal(await t.a.tick(), 0, 'not due yet');
    t.advance(ANALYTICS_QUEUE.flushAfterMs);
    assert.equal(await t.a.tick(), 5);
    assert.equal(t.sent[0]!.id, 'install-1');
    assert.equal(t.sent[0]!.events[0]!.name, 'screen_view');
  });
  it('flushes on its own when enough events wait', async () => {
    const t = setup();
    t.a.setTransport(t.transport);
    for (let i = 0; i < ANALYTICS_QUEUE.flushAt; i++) t.a.track('app_open', { cold: false });
    await t.a.tick();
    assert.equal(t.sent.reduce((n, b) => n + b.events.length, 0), ANALYTICS_QUEUE.flushAt);
  });
  it('keeps a failed batch for the next try', async () => {
    const t = setup();
    t.a.setTransport(t.transport);
    t.a.track('offline', { duration_s: 12 });
    t.setFail(true);
    assert.equal(await t.a.tick(true), 0);
    assert.equal(t.a.pending(), 1);
    t.setFail(false);
    assert.equal(await t.a.tick(true), 1);
  });
  it('records nothing when switched off, and opting out forgets and rotates the install id', async () => {
    const t = setup(false);
    t.a.setTransport(t.transport);
    assert.equal(t.a.track('app_open', { cold: true }), false);
    assert.equal(t.a.pending(), 0);
    t.setOn(true);
    t.a.track('app_open', { cold: true });
    t.setOn(false);
    await t.a.optOut();
    assert.equal(t.a.pending(), 0);
    assert.deepEqual(t.forgotten, ['install-1']);
    t.setOn(true);
    t.a.track('app_open', { cold: true });
    await t.a.tick(true);
    assert.equal(t.sent.at(-1)!.id, 'install-2', 'a new id after opting back in');
  });
  it('refuses unknown event names', () => {
    const t = setup();
    assert.equal(t.a.track('made_up' as never), false);
  });
});
