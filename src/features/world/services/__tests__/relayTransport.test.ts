import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import type { TransportHandlers } from '../../engine/ports.ts';
import { frame } from '../../engine/relayProtocol.ts';
import { CloudflareRelayTransport, type RelaySocket } from '../cloudflare/relayTransport.ts';

const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
const ROOM = 'cccccccc-0000-4000-8000-000000000003';
const packet = { v: 1, u: ME, e: 1, s: 1, x: 0, z: 0, r: 0, m: 'i' as const };

class FakeSocket implements RelaySocket {
  readyState = 1;
  sent: string[] = [];
  closed = false;
  onopen: RelaySocket['onopen'] = null;
  onmessage: RelaySocket['onmessage'] = null;
  onerror: RelaySocket['onerror'] = null;
  onclose: RelaySocket['onclose'] = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  receive(data: string) {
    this.onmessage?.({ data });
  }
}

function setup(token: string | null = 'h.p.s') {
  const sockets: { ws: FakeSocket; url: string; protocols: string[] }[] = [];
  const log: string[] = [];
  const handlers: TransportHandlers = {
    onStatus: (s) => log.push(`status:${s}`),
    onPresence: (m) => log.push(`presence:${m.length}`),
    onMove: () => log.push('move'),
    onEmote: () => log.push('emote'),
    onControl: (e) => log.push(`control:${e.type}`),
  };
  let time = 0;
  const transport = new CloudflareRelayTransport({
    url: 'wss://relay.example/',
    getAccessToken: async () => token,
    now: () => time,
    createSocket: (url, protocols) => {
      const ws = new FakeSocket();
      sockets.push({ ws, url, protocols });
      return ws;
    },
  });
  const advance = (ms: number) => {
    for (let t = 0; t < ms; t += 1000) {
      time += 1000;
      mock.timers.tick(1000);
    }
  };
  return { transport, sockets, log, handlers, advance, open: () => transport.open(ROOM, { userId: ME, epoch: 7 }, handlers) };
}

describe('CloudflareRelayTransport', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
  afterEach(() => mock.timers.reset());

  it('offers the token as a protocol, never in the address', async () => {
    const t = setup();
    await t.open();
    assert.equal(t.sockets[0]!.url, `wss://relay.example/room/${ROOM}?e=7`);
    assert.deepEqual(t.sockets[0]!.protocols, ['sh1', 'h.p.s']);
    await t.transport.close();
  });

  it('is subscribed when the relay says who is here, then passes frames on', async () => {
    const t = setup();
    await t.open();
    const ws = t.sockets[0]!.ws;
    t.transport.sendMove(packet);
    assert.deepEqual(ws.sent, [], 'nothing is sent before the join');
    ws.receive(frame('p', [{ userId: ME, epoch: 7, joinedAt: 1 }]));
    ws.receive(frame('m', packet));
    ws.receive(frame('e', packet));
    ws.receive(frame('c', { type: 'room_closed' }));
    assert.deepEqual(t.log, ['status:subscribed', 'presence:1', 'move', 'emote', 'control:room_closed']);
    t.transport.sendMove(packet);
    assert.deepEqual(ws.sent, [frame('m', packet)]);
    t.transport.sendAway(packet);
    assert.equal(ws.sent[1], frame('w', packet));
    await t.transport.close();
  });

  it('reports a lost socket once and nothing after close()', async () => {
    const t = setup();
    await t.open();
    const first = t.sockets[0]!.ws;
    first.onerror?.({});
    first.onclose?.({});
    assert.deepEqual(t.log, ['status:error']);
    assert.ok(first.closed);

    await t.open();
    const second = t.sockets[1]!.ws;
    await t.transport.close();
    second.onclose?.({});
    second.receive(frame('p', []));
    assert.deepEqual(t.log, ['status:error']);
  });

  it('times out when the relay never answers, and when the line goes silent', async () => {
    const t = setup();
    await t.open();
    t.advance(11_000);
    assert.deepEqual(t.log, ['status:timed_out']);

    await t.open();
    const ws = t.sockets[1]!.ws;
    ws.receive(frame('p', []));
    t.advance(20_000);
    assert.ok(ws.sent.includes('ping'));
    ws.receive('pong');
    t.advance(20_000);
    assert.equal(t.log.at(-1), 'presence:0', 'a pong keeps the line alive');
    t.advance(20_000);
    assert.equal(t.log.at(-1), 'status:timed_out');
  });

  it('does not wait for a socket that is already closing', async () => {
    const t = setup();
    await t.open();
    const ws = t.sockets[0]!.ws;
    ws.receive(frame('p', []));
    ws.readyState = 2;
    t.advance(11_000);
    assert.equal(t.log.at(-1), 'status:closed');
  });

  it('gives up without a session, and a close while the token loads opens nothing', async () => {
    const none = setup(null);
    await none.open();
    assert.deepEqual(none.log, ['status:error']);
    assert.equal(none.sockets.length, 0);

    const t = setup();
    const opening = t.open();
    await t.transport.close();
    await opening;
    assert.equal(t.sockets.length, 0);
    assert.deepEqual(t.log, []);
  });
});
