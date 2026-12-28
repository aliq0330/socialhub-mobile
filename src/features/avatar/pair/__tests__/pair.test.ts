import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AVATAR_CLIPS } from '../../creator3d/engine/types.ts';
import { PAIR_KINDS, clipAt, missingPoints, pairDay, readPair, readPairFriends, readPairHome, standsOf } from '../engine/pair.ts';

const person = { id: 'u1', username: 'ali', display_name: 'Ali', avatar_url: null };

test('what the server says is read carefully', () => {
  assert.equal(readPair(null), null);
  assert.equal(readPair({ partner: null, kind: 'married' }), null);
  const p = readPair({ partner: person, kind: 'married', since: '2026-12-01T00:00:00Z' });
  assert.deepEqual(p, { partner: { id: 'u1', username: 'ali', name: 'Ali', avatarUrl: null }, kind: 'married', since: Date.parse('2026-12-01T00:00:00Z') });
  assert.equal(readPair({ partner: person, kind: 'enemies' })?.kind, 'friends');
  assert.equal(readPair({ partner: { ...person, display_name: null }, kind: 'friends' })?.partner.name, 'ali');
  assert.deepEqual(readPairHome(undefined), { pair: null, askedMe: [], asked: null });
  assert.equal(readPairHome({ asked_me: [{ id: 'q', person }, { id: 'x' }, 7] }).askedMe.length, 1);
});

test('points that are missing: none for a couple', () => {
  const { need, friends } = readPairFriends({ need: 200, friends: [{ person, kind: 'friends', points: 130 }, { person, kind: 'engaged', points: 0, taken: true }, {}] });
  assert.equal(friends.length, 2);
  assert.deepEqual(friends.map((f) => missingPoints(f, need)), [70, 0]);
  assert.equal(friends[1]!.taken, true);
});

test('the first day of a couple is day 1', () => {
  const since = Date.parse('2026-12-01T10:00:00Z');
  assert.equal(pairDay({ since }, since), 1);
  assert.equal(pairDay({ since }, since + 11.5 * 86_400_000), 12);
  assert.equal(pairDay({ since }, since - 60_000), 1);
  assert.equal(pairDay({ since: 0 }, since), 0);
});

test('two stand on the two sides, a man on the left of a woman whoever owns the page, with clips that exist', () => {
  const clips = AVATAR_CLIPS as readonly string[];
  for (const kind of PAIR_KINDS)
    for (const a of ['male', 'female'] as const)
      for (const b of ['male', 'female'] as const) {
        const [owner, other] = standsOf(kind, a, b);
        assert.ok(owner.x * other.x < 0, `${kind} ${a} ${b}`);
        if (a !== b) assert.ok((a === 'male' ? owner : other).x < 0);
        else assert.ok(owner.x < 0);
        for (const s of [owner, other]) assert.ok(clips.includes(s.clip) && (!s.sometimes || clips.includes(s.sometimes.clip)));
      }
  // each relation has its own picture
  assert.equal(new Set(PAIR_KINDS.map((k) => JSON.stringify(standsOf(k, 'male', 'female')))).size, PAIR_KINDS.length);
});

test('the kiss comes now and then and plays once through', () => {
  const s = standsOf('engaged', 'male', 'female')[1];
  const at = (t: number) => clipAt(s, t, 2);
  assert.deepEqual([0, 3, 4.9, 5.1, 16.9, 17.1, 19.1].map(at), ['Idle', 'Kiss', 'Kiss', 'Idle', 'Idle', 'Kiss', 'Idle']);
  assert.equal(clipAt(standsOf('friends', 'male', 'male')[0], 100, 9), 'Idle');
});
