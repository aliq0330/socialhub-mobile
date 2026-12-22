import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TEMPLATES, type Template } from '../../engine/templates/index.ts';
import type { HomeDoc } from '../../engine/types.ts';
import { PhoneHomeService, type Shelf } from '../phoneHomeService.ts';
import { HomeSession, type SessionTimers } from '../session.ts';
import { homeErrorOf, homeFailure } from '../supabaseHomeService.ts';

const make = (id: Template['id']): HomeDoc => TEMPLATES.find((x) => x.id === id)!.make();

class Clock implements SessionTimers {
  t = 1_000;
  list: { id: number; at: number; fn: () => void }[] = [];
  n = 0;
  set(fn: () => void, ms: number) {
    this.list.push({ id: ++this.n, at: this.t + ms, fn });
    return this.n;
  }
  clear(id: unknown) {
    this.list = this.list.filter((x) => x.id !== id);
  }
  now() {
    return this.t;
  }
  async run(ms: number) {
    const end = this.t + ms;
    for (;;) {
      const next = this.list.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.t = next.at;
      this.clear(next.id);
      next.fn();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await new Promise((r) => setImmediate(r));
    }
    this.t = end;
  }
}
const shelf = (): Shelf & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: async (k) => map.get(k) ?? null, setItem: async (k, v) => void map.set(k, v), removeItem: async (k) => void map.delete(k) };
};
const who = { id: 'u1', name: 'Ada' };
const hour = (d: HomeDoc, h: number): HomeDoc => ({ ...d, env: { ...d.env, hour: h } });

async function begin(server = new PhoneHomeService(shelf(), who), own = shelf()) {
  const clock = new Clock();
  const s = new HomeSession(server, own, 'u1', clock);
  const opened = await s.open();
  return { clock, s, opened, server, own };
}

describe('a home open in the editor', () => {
  it('begins with a plan and saves it by itself after a pause', async () => {
    const { clock, s, opened, server } = await begin();
    assert.deepEqual(opened, { ok: true, value: false });
    s.start(make('minimal'));
    assert.equal(s.get().status, 'dirty');
    await clock.run(2_000);
    assert.equal(s.get().status, 'dirty');
    await clock.run(1_000);
    assert.equal(s.get().status, 'saved');
    const r = await server.mine();
    assert.ok(r.ok && r.value && r.value.version === 1);
    assert.equal(s.get().info?.name, 'Ada');
  });

  it('a drag is one undo step and one save, but a long one is saved in between', async () => {
    const { clock, s, server } = await begin();
    s.start(make('empty'));
    await clock.run(3_000);
    const first = s.doc!;
    for (let i = 0; i < 30; i++) {
      s.change(hour(first, 1 + i / 2), 'sun');
      await clock.run(1_000);
    }
    const r = await server.mine();
    assert.ok(r.ok && r.value!.version >= 2 && r.value!.version <= 3, 'saved during the drag');
    s.settle();
    s.undo();
    assert.equal(s.doc, first);
    s.redo();
    assert.equal(s.doc!.env.hour, 15.5);
  });

  it('finds the changes again after the app was closed in the middle', async () => {
    const a = await begin();
    a.s.start(make('empty'));
    await a.clock.run(3_000);
    a.s.change(hour(a.s.doc!, 21));
    await a.clock.run(600); // on the phone, not yet on the server; then the app is gone
    const b = await begin(a.server, a.own);
    assert.equal(b.s.get().recovered, true);
    assert.equal(b.s.doc!.env.hour, 21);
    b.s.undo();
    assert.notEqual(b.s.doc!.env.hour, 21);
    b.s.redo();
    await b.clock.run(3_000);
    assert.equal(b.s.get().status, 'saved');
    assert.equal(a.own.map.size, 0);
  });

  it('keeps trying without a connection and loses nothing', async () => {
    const { clock, s, server } = await begin();
    s.start(make('empty'));
    await clock.run(3_000);
    const real = server.save.bind(server);
    let calls = 0;
    server.save = async () => (calls++, homeFailure('network'));
    s.change(hour(s.doc!, 5));
    await clock.run(3_000);
    assert.equal(s.get().status, 'offline');
    await clock.run(30_000);
    assert.ok(calls >= 3);
    server.save = real;
    await clock.run(60_000);
    assert.equal(s.get().status, 'saved');
    const r = await server.mine();
    assert.ok(r.ok && r.value!.doc.env.hour === 5);
  });

  it('two phones: the second save is refused, and the person chooses', async () => {
    for (const which of ['mine', 'theirs'] as const) {
      const a = await begin();
      a.s.start(make('empty'));
      await a.clock.run(3_000);
      const b = await begin(a.server);
      a.s.change(hour(a.s.doc!, 6));
      b.s.change(hour(b.s.doc!, 22));
      await a.clock.run(3_000);
      await b.clock.run(3_000);
      assert.equal(b.s.get().status, 'conflict');
      const r = await a.server.mine();
      assert.ok(r.ok && r.value!.doc.env.hour === 6, 'nothing overwritten');
      assert.equal(await b.s.resolve(which), true);
      const after = await a.server.mine();
      assert.ok(after.ok);
      assert.equal(after.value!.doc.env.hour, which === 'mine' ? 22 : 6);
      assert.equal(b.s.get().status, 'saved');
    }
  });

  it('closing sends the last change', async () => {
    const { s, server } = await begin();
    s.start(make('empty'));
    await s.close();
    const r = await server.mine();
    assert.ok(r.ok && r.value);
  });

  it('a named state can be brought back', async () => {
    const { clock, s, server } = await begin();
    s.start(make('empty'));
    await s.save({ label: 'Boş arsa' });
    s.change(make('minimal'));
    await clock.run(3_000);
    const list = await server.versions();
    assert.ok(list.ok && list.value.some((v) => v.label === 'Boş arsa'));
    const old = await server.version(list.value.find((v) => v.label)!.id);
    assert.ok(old.ok && old.value.walls.length === 0);
  });
});

describe('answers of the server', () => {
  it('are told apart', () => {
    assert.equal(homeErrorOf({ message: 'conflict', code: 'P0001' }), 'conflict');
    assert.equal(homeErrorOf({ message: 'Could not find the function', code: 'PGRST202' }), 'missing');
    assert.equal(homeErrorOf({ message: 'account_suspended' }), 'account_restricted');
    assert.equal(homeErrorOf(new TypeError('Network request failed')), 'network');
    assert.equal(homeErrorOf({ message: 'weird' }), 'unknown');
  });
});
