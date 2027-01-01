import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { LOCAL_LINES, createLocalTalk } from '../local.ts';

const ME = { id: 'me', username: 'me', displayName: 'Sen', avatarUrl: null };

test('a line against the computer is there at once, is mine and carries the time of the phone', () => {
  const talk = createLocalTalk(() => Date.UTC(2027, 0, 1, 12));
  talk.say(ME, 'merhaba');
  talk.say(ME, 'hadi');
  const lines = talk.lines.getState();
  assert.deepEqual(lines.map((m) => [m.id, m.body, m.mine, m.userId, m.note]), [[1, 'merhaba', true, 'me', null], [2, 'hadi', true, 'me', null]]);
  assert.equal(lines[0]!.createdAt, '2027-01-01T12:00:00.000Z');
});

test('two practices know nothing of each other, and a long one forgets its oldest lines', () => {
  const a = createLocalTalk();
  const b = createLocalTalk();
  for (let i = 1; i <= LOCAL_LINES + 5; i += 1) a.say(ME, String(i));
  assert.equal(b.lines.getState().length, 0);
  assert.equal(a.lines.getState().length, LOCAL_LINES);
  assert.equal(a.lines.getState()[0]!.body, '6');
});

test('what is written against the computer has no way to the server or the disk', () => {
  const source = readFileSync(new URL('../local.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source.replace(/\/\*\*.*?\*\//gs, ''), /services|supabase|AsyncStorage|fetch\(|persist/);
  // every chat of a game reads and writes through the one hook that knows a practice
  for (const file of ['../MatchChat.tsx', '../../../components/RoomChat.tsx', '../../../games/okey/OkeyView.tsx']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(text, /useMatchChat\(/, file);
    assert.doesNotMatch(text, /gamesService\.say|useRoomChat\(/, file);
  }
});
