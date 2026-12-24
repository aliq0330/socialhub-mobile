import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { NightfallClient, useNightfallNet } from '../net.ts';
import { sanitizeSettings } from '../settingsModel.ts';

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: { t: string; code?: string; rejoin?: string | null }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readonly url: string;
  constructor(url: string) { this.url = url; FakeSocket.all.push(this); }
  send(text: string) { this.sent.push(JSON.parse(text)); }
  close() { this.readyState = 3; this.onclose?.(); }
  say(m: object) { this.onmessage?.({ data: JSON.stringify(m) }); }
}
const welcome = (id: number) => ({ t: 'welcome', v: 1, id, rejoin: 'f'.repeat(32), verified: false });
const last = () => FakeSocket.all.at(-1)!;
const real = globalThis.WebSocket;

describe('NIGHTFALL: the way into a room of its own', () => {
  beforeEach(() => { FakeSocket.all = []; globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket; });
  afterEach(() => { globalThis.WebSocket = real; });
  const quick = () => {
    const c = new NightfallClient();
    c.connect('wss://x/ws', 'Ali', null, { kind: 'quick', size: 4, map: 'any' });
    last().onopen?.();
    last().say(welcome(0));
    assert.equal(last().sent.at(-1)!.t, 'quick');
    last().say({ t: 'go', code: 'ABCDE' });
    last().onopen?.();
    return c;
  };

  it('goes where the door sends it, sits down, and stays "connecting" meanwhile', () => {
    const c = quick();
    assert.deepEqual(FakeSocket.all.map((s) => s.url), ['wss://x/ws', 'wss://x/ws?room=ABCDE']);
    assert.equal(useNightfallNet.getState().status, 'connecting');
    last().say(welcome(0));
    assert.deepEqual(last().sent.at(-1), { t: 'join', code: 'ABCDE' });
    last().say(welcome(3));
    assert.equal(useNightfallNet.getState().myId, 3);
    c.close();
  });

  it('asks for another room when the last place was taken, but not for ever', () => {
    const c = quick();
    for (let i = 0; i < 10 && useNightfallNet.getState().status !== 'error'; i += 1) {
      last().say(welcome(0));
      last().say({ t: 'err', code: 'full' });
      if (last().url.endsWith('/ws')) { last().onopen?.(); last().say(welcome(0)); last().say({ t: 'go', code: 'FGHJK' }); last().onopen?.(); }
    }
    assert.equal(useNightfallNet.getState().status, 'error');
    assert.ok(FakeSocket.all.length > 3 && FakeSocket.all.length < 12);
    c.close();
  });

  it('starts over at the door when the room it sat in no longer knows it', () => {
    const c = quick();
    last().say(welcome(0));
    last().say(welcome(3));
    last().say(welcome(0));
    assert.equal(last().url, 'wss://x/ws');
    c.close();
  });

  it('takes the new address on phones that only had the old default saved', () => {
    assert.match(sanitizeSettings({ serverUrl: 'wss://nightfall-server-73fm.onrender.com/ws' }).serverUrl, /workers\.dev\/ws$/);
    assert.equal(sanitizeSettings({ serverUrl: 'wss://mine.example/ws' }).serverUrl, 'wss://mine.example/ws');
  });
});
