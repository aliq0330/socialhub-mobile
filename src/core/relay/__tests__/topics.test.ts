import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { TopicLine, type LineSocket } from '../topicLine.ts';
import { MAX_TOPIC_FRAME, parseTopic, readTopicFrame } from '../topics.ts';

const ROOM = 'cccccccc-0000-4000-8000-000000000003';
const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002';

describe('topics of the relay', () => {
  it('knows the names the database decides about, and nothing else', () => {
    assert.deepEqual(parseTopic(`game:${ROOM}:ghost`), { kind: 'ghost', room: ROOM });
    assert.deepEqual(parseTopic(`game:${ROOM}:draw:${ME}`), { kind: 'draw', room: ROOM, drawer: ME });
    assert.deepEqual(parseTopic(`game:${ROOM}:lobby`), { kind: 'lobby', room: ROOM });
    for (const bad of ['', 'game', `game:${ROOM}:lobby:${ME}`, `game:${ROOM}:draw`, `game:${ROOM}:draw:x`, `game:${ROOM}:ghost:${ME}`, `game:x:ghost`, `game:${ROOM}:draw:${ME}:x`, `room:${ROOM}`]) assert.equal(parseTopic(bad), null, bad);
  });

  it('takes a ghost only in the sender’s own name, and lines only from the drawer', () => {
    const ghost = parseTopic(`game:${ROOM}:ghost`)!;
    const draw = parseTopic(`game:${ROOM}:draw:${ME}`)!;
    const x = (v: unknown) => JSON.stringify(['x', v]);
    assert.deepEqual(readTopicFrame(x({ u: ME, q: [] }), ghost, ME), { kind: 'x' });
    assert.equal(readTopicFrame(x({ u: OTHER, q: [] }), ghost, ME), null);
    assert.deepEqual(readTopicFrame(x({ k: 'clear', turn: 1 }), draw, ME), { kind: 'x' });
    assert.equal(readTopicFrame(x({ k: 'clear', turn: 1 }), draw, OTHER), null);
    assert.deepEqual(readTopicFrame('["a","h.p.s"]', ghost, ME), { kind: 'a', token: 'h.p.s' });
    for (const bad of ['', '{}', '["x",1]', '["x",[]]', '["y",{}]', '["a","no token"]']) assert.equal(readTopicFrame(bad, draw, ME), null, bad);
    assert.equal(readTopicFrame(x({ u: ME, q: 'y'.repeat(MAX_TOPIC_FRAME.ghost) }), ghost, ME), null, 'too long');
  });

  it('takes a place in a lobby only from the one who stands there, and only a short one', () => {
    const lobby = parseTopic(`game:${ROOM}:lobby`)!;
    const x = (v: unknown) => JSON.stringify(['x', v]);
    assert.deepEqual(readTopicFrame(x({ u: ME, q: [1, 2, 0, 0, -1] }), lobby, ME), { kind: 'x' });
    assert.equal(readTopicFrame(x({ u: OTHER, q: [1, 2, 0, 0, -1] }), lobby, ME), null);
    assert.equal(readTopicFrame(x({ u: ME, q: 'y'.repeat(300) }), lobby, ME), null);
  });

  it('has room for the biggest sheet a drawing can be', () => {
    const strokes = Array.from({ length: 500 }, (_, i) => ({ id: 1000 + i, c: 15, w: 3, p: Array(60).fill(1000), f: 15 }));
    const text = JSON.stringify(['x', { turn: 1000, k: 'all', paper: 15, strokes }]);
    assert.ok(text.length < MAX_TOPIC_FRAME.draw, `${text.length}`);
  });
});

class FakeSocket implements LineSocket {
  readyState = 0;
  sent: string[] = [];
  onopen: LineSocket['onopen'] = null;
  onmessage: LineSocket['onmessage'] = null;
  onerror: LineSocket['onerror'] = null;
  onclose: LineSocket['onclose'] = null;
  send(d: string) { this.sent.push(d); }
  close() { this.readyState = 3; }
  accept() { this.readyState = 1; this.onopen?.({}); }
}

function setup(hold = 0, first: string | null = 'h.p.s') {
  let token = first;
  const sockets: FakeSocket[] = [];
  const got: unknown[] = [];
  const asked: { url: string; protocols: string[] }[] = [];
  let time = 0;
  const line = new TopicLine({
    url: 'wss://relay.example/', topic: `game:${ROOM}:ghost`, hold, onPacket: (p) => got.push(p),
    getAccessToken: async () => token, now: () => time, random: () => 0.5,
    createSocket: (url, protocols) => { asked.push({ url, protocols }); const s = new FakeSocket(); sockets.push(s); return s; },
  });
  /** Lets time pass, with the promises (the token) in between. */
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 250) { time += 250; mock.timers.tick(250); for (let i = 0; i < 5; i += 1) await Promise.resolve(); }
  };
  return { line, sockets, got, asked, pass, renew: (next: string) => { token = next; } };
}

describe('TopicLine', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
  afterEach(() => mock.timers.reset());

  it('opens with the token beside the address, sends and receives', async () => {
    const t = setup();
    await t.pass(250);
    assert.deepEqual(t.asked, [{ url: `wss://relay.example/topic/game:${ROOM}:ghost`, protocols: ['sh1', 'h.p.s'] }]);
    t.line.send({ a: 1 });
    t.sockets[0]!.accept();
    t.line.send({ a: 2 });
    assert.deepEqual(t.sockets[0]!.sent, ['["x",{"a":2}]'], 'an old car is worthless');
    t.sockets[0]!.onmessage?.({ data: '["x",{"b":1}]' });
    t.sockets[0]!.onmessage?.({ data: 'pong' });
    t.sockets[0]!.onmessage?.({ data: 'nonsense' });
    assert.deepEqual(t.got, [{ b: 1 }]);
    t.line.close();
  });

  it('keeps the first strokes until the line is open, but not old ones', async () => {
    const t = setup(2);
    await t.pass(250);
    for (const a of [1, 2, 3]) t.line.send({ a });
    t.sockets[0]!.accept();
    assert.deepEqual(t.sockets[0]!.sent, ['["x",{"a":2}]', '["x",{"a":3}]']);
    t.sockets[0]!.onclose?.({});
    t.line.send({ a: 4 });
    t.sockets[0]!.readyState = 3;
    await t.pass(750);
    await t.pass(6000);
    t.sockets.at(-1)!.accept();
    assert.deepEqual(t.sockets.at(-1)!.sent.filter((x) => x !== 'ping'), []);
    t.line.close();
  });

  it('comes back after a loss, ever more slowly, and at once after a good line', async () => {
    const t = setup();
    await t.pass(250);
    for (let i = 0; i < 4; i += 1) { t.sockets.at(-1)!.onclose?.({}); await t.pass(500 * 2 ** i); assert.equal(t.sockets.length, i + 2); }
    t.sockets.at(-1)!.accept();
    await t.pass(6000);
    t.sockets.at(-1)!.onerror?.({});
    const n = t.sockets.length;
    await t.pass(500);
    assert.equal(t.sockets.length, n + 1);
    t.line.close();
  });

  it('notices a line that never opens, one that went silent, and one that is closing', async () => {
    const t = setup();
    await t.pass(250);
    await t.pass(13_000);
    assert.equal(t.sockets.length, 2, 'never opened');
    t.sockets[1]!.accept();
    await t.pass(12_000);
    assert.ok(t.sockets[1]!.sent.includes('ping'));
    t.sockets[1]!.onmessage?.({ data: 'pong' });
    await t.pass(20_000);
    assert.equal(t.sockets.length, 2, 'a pong keeps it');
    await t.pass(8000);
    assert.equal(t.sockets.length, 3, 'silent');
    t.sockets[2]!.accept();
    t.sockets[2]!.readyState = 2;
    await t.pass(3000);
    assert.equal(t.sockets.length, 4, 'closing');
    t.line.close();
  });

  it('renews the token, waits for one, and does nothing after close()', async () => {
    const t = setup();
    await t.pass(250);
    t.sockets[0]!.accept();
    const minutes = async (n: number) => { for (let i = 0; i < n * 6; i += 1) { t.sockets[0]!.onmessage?.({ data: 'pong' }); await t.pass(10_000); } };
    const tokens = () => t.sockets[0]!.sent.filter((x) => x.startsWith('["a"'));
    await minutes(5);
    assert.deepEqual(tokens(), [], 'the relay has this one already');
    t.renew('h.p.t');
    await minutes(3);
    assert.deepEqual(tokens(), ['["a","h.p.t"]'], 'a new one is sent once');
    t.line.close();
    t.sockets[0]!.onclose?.({});
    t.sockets[0]!.onmessage?.({ data: '["x",{}]' });
    await t.pass(30_000);
    assert.equal(t.sockets.length, 1);
    assert.deepEqual(t.got, []);

    const none = setup(0, null);
    await none.pass(5000);
    assert.equal(none.sockets.length, 0);
    none.line.close();
  });
});
