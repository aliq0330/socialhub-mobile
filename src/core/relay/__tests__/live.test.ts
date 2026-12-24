import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { hintFrame, isOwnTyping, MAX_HINTS, readHints } from '../hints.ts';
import { relayLive, STAND_IN_AFTER_MS, type LiveHandlers, type LiveStatus, type OpenLive } from '../live.ts';
import type { LineSocket } from '../topicLine.ts';
import { isHintTopic, parseTopic, readTopicFrame } from '../topics.ts';

const ID = 'cccccccc-0000-4000-8000-000000000003';
const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002';

describe('hints of the database', () => {
  it('knows the topics the database fills', () => {
    assert.deepEqual(parseTopic(`chat:${ID}`), { kind: 'chat', conversation: ID });
    assert.deepEqual(parseTopic(`inbox:${ME}`), { kind: 'inbox', user: ME });
    assert.deepEqual(parseTopic(`game:${ID}`), { kind: 'game', room: ID });
    assert.deepEqual(parseTopic(`room:${ID}:chat`), { kind: 'venue', room: ID });
    assert.ok([`chat:${ID}`, `inbox:${ME}`, `game:${ID}`, `room:${ID}:chat`].every((t) => isHintTopic(parseTopic(t)!)));
    assert.ok([`game:${ID}:ghost`, `game:${ID}:draw:${ME}`].every((t) => !isHintTopic(parseTopic(t)!)));
    for (const bad of [`chat:${ID}:x`, `inbox:x`, `game:${ID}:chat`, `room:${ID}`, `room:${ID}:chat:${ME}`, `chat:${ID}:`]) assert.equal(parseTopic(bad), null, bad);
  });

  it('lets a phone say only that its own user is typing, and only in a conversation', () => {
    const chat = parseTopic(`chat:${ID}`)!;
    const x = (e: string, p: unknown) => JSON.stringify(['x', { e, p }]);
    assert.deepEqual(readTopicFrame(x('typing', { user_id: ME, typing: true }), chat, ME), { kind: 'x' });
    for (const bad of [
      x('typing', { user_id: OTHER, typing: true }), x('message_created', { user_id: ME, typing: true }), x('typing', { user_id: ME, typing: 'yes' }),
      x('typing', { user_id: ME, typing: true, more: 1 }), JSON.stringify(['x', { e: 'typing', p: { user_id: ME, typing: true }, more: 1 }]), x('typing', null),
    ]) assert.equal(readTopicFrame(bad, chat, ME), null, bad);
    for (const t of [`inbox:${ME}`, `game:${ID}`, `room:${ID}:chat`]) assert.equal(readTopicFrame(x('typing', { user_id: ME, typing: true }), parseTopic(t)!, ME), null, t);
    assert.deepEqual(readTopicFrame('["a","h.p.s"]', parseTopic(`inbox:${ME}`)!, ME), { kind: 'a', token: 'h.p.s' });
    assert.equal(isOwnTyping([], ME), false);
  });

  it('reads what the database posts, and nothing half right', () => {
    const h = { t: `chat:${ID}`, e: 'receipt', p: { user_id: ME } };
    assert.deepEqual(readHints(JSON.stringify([h, { ...h, x: [OTHER] }])), [h, { ...h, x: [OTHER] }]);
    assert.deepEqual(readHints('[]'), []);
    for (const bad of ['', '{}', '[1]', '[{"t":"a","e":"b"}]', JSON.stringify([{ ...h, p: [] }]), JSON.stringify([{ ...h, x: ['me'] }]), JSON.stringify(Array(MAX_HINTS + 1).fill(h))]) assert.equal(readHints(bad), null, bad.slice(0, 40));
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
  lose(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const stands: { h: LiveHandlers; sent: unknown[]; closed: boolean; topic: string }[] = [];
  const got: [string, unknown][] = [];
  const status: LiveStatus[] = [];
  let time = 0;
  const standIn: OpenLive = (topic, h) => {
    const s = { h, sent: [] as unknown[], closed: false, topic };
    stands.push(s);
    return { send: (e, p) => s.sent.push([e, p]), close: () => { s.closed = true; } };
  };
  const open = relayLive({
    url: 'wss://relay.example', standIn, getAccessToken: async () => 'h.p.s', now: () => time, random: () => 0.5,
    createSocket: () => { const s = new FakeSocket(); sockets.push(s); return s; },
  });
  const channel = open(`chat:${ID}`, { events: ['message_created', 'typing'], onEvent: (e, p) => got.push([e, p]), onStatus: (s) => status.push(s) });
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 250) { time += 250; mock.timers.tick(250); for (let i = 0; i < 5; i += 1) await Promise.resolve(); }
  };
  return { sockets, stands, got, status, channel, pass };
}

describe('relayLive', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
  afterEach(() => mock.timers.reset());

  it('uses the relay alone when it answers', async () => {
    const t = setup();
    await t.pass(250);
    t.sockets[0]!.accept();
    await t.pass(STAND_IN_AFTER_MS * 2);
    assert.equal(t.stands.length, 0);
    assert.deepEqual(t.status, ['connected']);
    t.sockets[0]!.onmessage?.({ data: hintFrame('message_created', { id: 1 }) });
    t.sockets[0]!.onmessage?.({ data: hintFrame('something_new', {}) });
    t.sockets[0]!.onmessage?.({ data: '["x",{}]' });
    assert.deepEqual(t.got, [['message_created', { id: 1 }]]);
    t.channel.send('typing', { user_id: ME, typing: true });
    assert.ok(t.sockets[0]!.sent.includes(hintFrame('typing', { user_id: ME, typing: true })), 'the shape the relay accepts');
    t.channel.close();
  });

  it('listens on the stand-in while the relay is away, and only on one of them', async () => {
    const t = setup();
    await t.pass(250);
    t.sockets[0]!.lose();
    await t.pass(STAND_IN_AFTER_MS);
    assert.equal(t.stands.length, 1);
    assert.equal(t.stands[0]!.topic, `chat:${ID}`);
    const s = t.stands[0]!;
    t.channel.send('typing', { typing: true });
    assert.deepEqual(s.sent, [], 'nobody is listening yet');
    s.h.onStatus('connected');
    s.h.onEvent('message_created', { id: 1 });
    t.channel.send('typing', { typing: true });
    assert.deepEqual([t.got.length, s.sent.length, t.status.at(-1)], [1, 1, 'connected']);

    await t.pass(15_000);
    t.sockets.at(-1)!.accept();
    assert.equal(s.closed, true);
    assert.equal(t.status.at(-1), 'connected', 'said again: load what was missed');
    s.h.onEvent('message_created', { id: 1 });
    s.h.onStatus('closed');
    assert.equal(t.got.length, 1, 'a late word of the stand-in is ignored');
    assert.equal(t.status.at(-1), 'connected');
    t.channel.close();
  });

  it('does not open the stand-in for a short break', async () => {
    const t = setup();
    await t.pass(250);
    t.sockets[0]!.accept();
    await t.pass(6000);
    t.sockets[0]!.lose();
    assert.equal(t.status.at(-1), 'reconnecting');
    await t.pass(750);
    t.sockets[1]!.accept();
    await t.pass(STAND_IN_AFTER_MS * 2);
    assert.equal(t.stands.length, 0);
    assert.deepEqual(t.status, ['connected', 'reconnecting', 'connected']);
    t.channel.close();
  });

  it('asks a relay that said no only once a minute', async () => {
    const t = setup();
    await t.pass(250);
    t.sockets[0]!.accept();
    t.sockets[0]!.lose(4403);
    await t.pass(40_000);
    assert.equal(t.sockets.length, 1);
    await t.pass(25_000);
    assert.equal(t.sockets.length, 2);
    t.channel.close();
  });

  it('is silent after close()', async () => {
    const t = setup();
    await t.pass(250);
    t.channel.close();
    t.sockets[0]!.accept();
    await t.pass(60_000);
    assert.deepEqual([t.sockets.length, t.stands.length, t.status.length], [1, 0, 0]);
  });
});
