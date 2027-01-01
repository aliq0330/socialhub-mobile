import { RACK_SLOTS } from '../../engine/assist.ts';
import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../../engine/config.ts';
import { MAX_CHAT_CHARS, MAX_MESSAGE_BYTES, parseClientMsg } from '../protocol.ts';

const p = (o: unknown): ReturnType<typeof parseClientMsg> => parseClientMsg(JSON.stringify(o));

test('protocol: garbage, wrong shapes and oversized frames are refused, never thrown on', () => {
  assert.equal(parseClientMsg('not json'), null);
  assert.equal(parseClientMsg('[]'), null);
  assert.equal(parseClientMsg('null'), null);
  assert.equal(p({ t: 'nope' }), null);
  assert.equal(p({}), null);
  assert.equal(parseClientMsg(JSON.stringify({ t: 'say', text: 'x'.repeat(MAX_MESSAGE_BYTES) })), null);
});

test('protocol: hello needs a version and a token or null; names are capped', () => {
  assert.deepEqual(p({ t: 'hello', v: 1, token: null, name: null }), { t: 'hello', v: 1, token: null, name: null });
  assert.equal(p({ t: 'hello', v: 'x', token: null, name: null }), null);
  assert.equal(p({ t: 'hello', v: 1, token: 5, name: null }), null);
  assert.equal(p({ t: 'hello', v: 1, token: null, name: 'x'.repeat(41) }), null);
});

test('protocol: table settings are validated (fold only in 101, hands 1..9, bot levels known)', () => {
  const ok = { t: 'create', settings: { game: makeConfig('e101', { fold: true, team: true }), visibility: 'public', botFill: 'hard' } };
  assert.ok(p(ok));
  assert.equal(p({ ...ok, settings: { ...ok.settings, game: { ...makeConfig('classic'), fold: true } } }), null, 'classic cannot fold');
  assert.equal(p({ ...ok, settings: { ...ok.settings, game: { ...makeConfig('e101'), hands: 0 } } }), null);
  assert.equal(p({ ...ok, settings: { ...ok.settings, game: { ...makeConfig('e101'), hands: 10 } } }), null);
  assert.equal(p({ ...ok, settings: { ...ok.settings, game: { ...makeConfig('e101'), mode: 'rummy' } } }), null);
  assert.equal(p({ ...ok, settings: { ...ok.settings, botFill: 'god' } }), null);
  assert.equal(p({ ...ok, settings: { ...ok.settings, visibility: 'friends' } }), null);
  assert.ok(p({ t: 'quick', game: makeConfig('classic') }));
  assert.equal(p({ t: 'quick', game: { mode: 'classic' } }), null);
});

test('protocol: join codes are five letters or digits, any case', () => {
  assert.deepEqual(p({ t: 'join', code: 'ab12c' }), { t: 'join', code: 'AB12C' });
  assert.equal(p({ t: 'join', code: 'ab12' }), null);
  assert.equal(p({ t: 'join', code: 'ab12cd' }), null);
  assert.equal(p({ t: 'join', code: 'ab-2c' }), null);
  assert.equal(p({ t: 'join', code: 12345 }), null);
});

test('protocol: moves carry an id and a well-formed action; tiles are 0..105', () => {
  assert.ok(p({ t: 'move', aid: 'a1', action: { t: 'draw', from: 'pile' } }));
  assert.ok(p({ t: 'move', aid: 'a1', action: { t: 'discard', tile: 105 } }));
  assert.equal(p({ t: 'move', aid: 'a1', action: { t: 'discard', tile: 106 } }), null);
  assert.equal(p({ t: 'move', aid: 'a1', action: { t: 'discard', tile: -1 } }), null);
  assert.equal(p({ t: 'move', aid: 'a1', action: { t: 'discard', tile: 1.5 } }), null);
  assert.equal(p({ t: 'move', aid: '', action: { t: 'draw', from: 'pile' } }), null);
  assert.equal(p({ t: 'move', action: { t: 'draw', from: 'pile' } }), null);
  assert.equal(p({ t: 'move', aid: 'a', action: { t: 'draw', from: 'hand' } }), null);
  assert.equal(p({ t: 'move', aid: 'a', action: { t: 'open', groups: [[1, 2, 'x']] } }), null);
  assert.equal(p({ t: 'move', aid: 'a', action: { t: 'steal', tile: 1 } }), null);
});

test('protocol: a rack message is exactly the places of a rack of tiles or empty', () => {
  const slots = new Array(RACK_SLOTS).fill(null);
  slots[0] = 3;
  assert.ok(p({ t: 'rack', slots }));
  assert.equal(p({ t: 'rack', slots: slots.slice(0, -1) }), null);
  assert.equal(p({ t: 'rack', slots: [...slots.slice(0, -1), 'x'] }), null);
  assert.equal(p({ t: 'rack', slots: [...slots.slice(0, -1), 200] }), null);
});

test('protocol: chat is trimmed, never empty, and limited in length; only known emotes and presence values pass', () => {
  assert.deepEqual(p({ t: 'say', text: '  selam  ' }), { t: 'say', text: 'selam' });
  assert.equal(p({ t: 'say', text: '   ' }), null);
  assert.equal(p({ t: 'say', text: 'a'.repeat(MAX_CHAT_CHARS + 1) }), null);
  assert.ok(p({ t: 'say', text: 'a'.repeat(MAX_CHAT_CHARS) }));
  assert.ok(p({ t: 'emote', id: 'clap' }));
  assert.equal(p({ t: 'emote', id: 'rocket' }), null);
  assert.ok(p({ t: 'presence', presence: 'away' }));
  assert.equal(p({ t: 'presence', presence: 'offline' }), null, 'a client can say away, never "offline"');
});

test('protocol: assistant kinds are a closed list; seats are 0..3; table filters are checked', () => {
  for (const kind of ['straight', 'pairs', 'auto', 'countStraight', 'countPairs']) assert.ok(p({ t: 'assist', kind }));
  assert.equal(p({ t: 'assist', kind: 'solve' }), null);
  assert.ok(p({ t: 'sit', seat: 3 }));
  assert.equal(p({ t: 'sit', seat: 4 }), null);
  assert.equal(p({ t: 'kick', seat: -1 }), null);
  assert.ok(p({ t: 'rooms', filter: { mode: 'e101', team: true, fold: false, assisted: true, players: 'bots', botLevel: 'easy', fill: 'almost' } }));
  assert.equal(p({ t: 'rooms', filter: { mode: 'poker' } }), null);
  assert.equal(p({ t: 'rooms', filter: { fill: 'full' } }), null);
});

test('takeBack (Geri Topla) is a valid move message without payload', () => {
  const m = p({ t: 'move', aid: 'x1', action: { t: 'takeBack' } });
  assert.deepEqual(m && m.t === 'move' ? m.action : null, { t: 'takeBack' });
});
