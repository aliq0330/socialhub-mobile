import assert from 'node:assert/strict';
import { it } from 'node:test';

import { mapRoomTalk, readRoomHint } from '../mappers.ts';
import { addLines, askAfter } from '../roomChat.ts';
import type { RoomMessage } from '../types.ts';

const line = (id: number): RoomMessage => ({ id, user: null, userId: 'u', body: String(id), createdAt: '', mine: false });

it('puts new lines under the old ones, each once, and keeps a hundred', () => {
  const have = [line(1), line(2)];
  assert.deepEqual(addLines([line(1), line(3)], [line(2), line(3)]).map((m) => m.id), [1, 2, 3]);
  assert.deepEqual([askAfter(have), askAfter([1, 2, 3, 4, 5].map(line))], [0, 2]);
  assert.deepEqual(addLines(have, [line(2), line(3)]).map((m) => m.id), [1, 2, 3]);
  assert.equal(addLines(have, []), have);
  assert.equal(addLines(Array.from({ length: 100 }, (_, i) => line(i + 1)), [line(101)]).length, 100);
});

it('knows what a hint on the line of a room is about, and takes everything unknown for the match', () => {
  assert.deepEqual(readRoomHint({ kind: 'chat' }), { kind: 'chat' });
  assert.deepEqual(readRoomHint({ kind: 'gift', row: 'r', from: 'a', to: 'b', gift: 'gift_rose', total: 8 }), { kind: 'gift', gift: { row: 'r', from: 'a', to: 'b', gift: 'gift_rose', total: 8 } });
  assert.deepEqual([readRoomHint({}), readRoomHint({ kind: 'lobby' })], [{ kind: 'match' }, { kind: 'match' }]);
  assert.deepEqual(mapRoomTalk({ judged: true, open: false, note: 'duty' }), { judged: true, open: false, note: 'duty' });
});
