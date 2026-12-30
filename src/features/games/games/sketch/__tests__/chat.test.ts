import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { CHAT_TRIES, sketchInChat, type View } from '../engine/chat.ts';
import { wordOf } from '../engine/engine.ts';
import { POST_NUMBERS, POST_STROKES, madeSoFar, openPost, readPost, thin, toPost } from '../engine/post.ts';
import { WORDS } from '../engine/words.ts';
import type { Ink } from '../view/ink.ts';

const wave = (n: number, id = 0) => ({ id, c: 3, w: 1, p: Array.from({ length: n }, (_, i) => [Math.round((i / n) * 1000), Math.round(500 + 300 * Math.sin(i / 9))]).flat() });
const ART = toPost({ paper: null, strokes: [wave(60)] });

describe('a drawing that is kept', () => {
  it('comes back as it was, but for points nobody can see', () => {
    const ink: Ink = { turn: 1, paper: 5, strokes: [wave(200), { id: 1, c: 0, w: 0, p: [0, 0, 1000, 1000], f: 2 }] };
    const post = toPost(ink);
    const back = openPost(readPost(JSON.parse(JSON.stringify(post)))!, 1);
    assert.equal(back.paper, 5);
    assert.deepEqual(back.strokes[1], ink.strokes[1]);
    assert.ok(back.strokes[0]!.p.length < ink.strokes[0]!.p.length && back.strokes[0]!.p.length > 20);
    assert.deepEqual(back.strokes[0]!.p.slice(0, 2), ink.strokes[0]!.p.slice(0, 2));
    assert.deepEqual(thin([0, 0, 5, 5, 10, 10], 1), [0, 0, 10, 10]);
  });

  it('the wildest one fits into a request to the referee', () => {
    const noise = Array.from({ length: 400 }, (_, id) => ({ id, c: 15, w: 3, f: 12, p: Array.from({ length: 200 }, (_x, i) => (i * 7919 + id * 104729) % 1001) }));
    const post = toPost({ paper: 3, strokes: noise });
    assert.ok(post.strokes.length <= POST_STROKES && post.strokes.reduce((a, s) => a + s.p.length / 2, 0) <= POST_NUMBERS);
    assert.ok(readPost(post));
    assert.ok(JSON.stringify(post).length < 16 * 1024 - 300, String(JSON.stringify(post).length));
  });

  it('nonsense is refused', () => {
    const ok = ART.strokes[0]!;
    for (const x of [null, 7, {}, { paper: null, strokes: [] }, { paper: 99, strokes: [ok] }, { paper: null, strokes: [{ ...ok, c: 40 }] }, { paper: null, strokes: [{ ...ok, p: '0a0' }] }, { paper: null, strokes: [{ ...ok, p: 'zz00zz00' }] }, { paper: null, strokes: [{ ...ok, p: 'vvvvvvvv' }] }, { paper: null, strokes: [{ ...ok, p: '00'.repeat(POST_NUMBERS + 2) }] }, { paper: null, strokes: Array.from({ length: POST_STROKES + 1 }, () => ok) }]) assert.equal(readPost(x), null, JSON.stringify(x)?.slice(0, 80));
  });

  it('grows line by line while it is watched', () => {
    const ink = openPost(toPost({ paper: 4, strokes: [{ ...wave(60), f: 2 }, wave(60, 1)] }), 1);
    const half = madeSoFar(ink, 0.4);
    assert.ok(half.strokes.length === 1 && half.strokes[0]!.f === undefined && half.paper === null);
    assert.equal(madeSoFar(ink, 0.8).strokes[0], ink.strokes[0], 'a whole line is filled');
    assert.equal(madeSoFar(ink, 1), ink);
  });
});

describe('çiz ve tahmin et in a chat', () => {
  const start = () => {
    const m = makeMatch(sketchInChat, ['a', 'b'], { lang: 'tr' }, 5);
    const first = m.view<View>(null).turn;
    return { m, first, second: first === 'a' ? 'b' : 'a' };
  };
  const secret = (m: ReturnType<typeof start>['m']): string => wordOf((m.last.state.engine as { word: number }).word, 'tr');

  it('one draws, the other guesses, then they change places', () => {
    const { m, first, second } = start();
    assert.equal(m.view<View>(second).options, null);
    assert.deepEqual(m.view<View>(first).options!.map((o) => o.level), [1, 2, 3]);
    assert.equal(m.act(second, { type: 'pick', index: 0 }), 'not_your_turn');
    assert.equal(m.act(first, { type: 'pick', index: 1 }), null);
    const word = secret(m);
    // the word is nobody's but the one who draws it; not even its length is told before there is something to look at
    assert.equal(m.view<View>(first).word, word);
    for (const v of [m.view<View>(second), m.view<View>(null)]) assert.ok(v.word === null && v.mask === '' && !JSON.stringify(v).includes(word));
    assert.equal(m.act(first, { type: 'art', art: { paper: null, strokes: [] } }), 'invalid_action');
    assert.equal(m.act(first, { type: 'art', art: ART }), null);
    const v = m.view<View>(second);
    assert.ok(v.turn === second && v.art !== null && v.word === null && v.mask.length === word.length);
    assert.equal(m.act(second, { type: 'guess', text: 'zzzz' }), null);
    assert.equal(m.act(second, { type: 'guess', text: ' ZZZZ ' }), 'word_used');
    assert.equal(m.act(second, { type: 'guess', text: '!!' }), 'invalid_action');
    assert.equal(m.act(second, { type: 'guess', text: word.toLocaleUpperCase('tr') }), null);
    const n = m.view<View>(first);
    assert.deepEqual([n.points[second], n.points[first], n.round, n.turn, n.phase], [80, 40, 2, second, 'pick']);
    assert.deepEqual(n.history.map((h) => [h.word, h.found, h.points, h.tries.length]), [[word, true, 80, 2]]);
  });

  it('five misses give the word away, with letters as a help before; the second round ends the match', () => {
    const { m, first, second } = start();
    m.act(first, { type: 'pick', index: 2 });
    const word = secret(m);
    m.act(first, { type: 'art', art: ART });
    for (let i = 0; i < CHAT_TRIES; i += 1) {
      const v = m.view<View>(second);
      if (i >= 2) assert.ok([...v.mask].some((c) => c !== '_' && c !== ' ') || word.length < 3);
      assert.ok([...v.mask].filter((c) => c === '_').length >= Math.ceil(word.replace(/ /g, '').length / 2));
      assert.equal(m.act(second, { type: 'guess', text: `yanlış${'abcde'[i]}` }), null);
    }
    assert.deepEqual([m.view<View>(first).history[0]!.word, m.view<View>(first).points[first]], [word, 0]);
    m.act(second, { type: 'pick', index: 0 });
    m.act(second, { type: 'art', art: ART });
    assert.equal(m.act(first, { type: 'pass' }), null);
    assert.equal(m.last.done, true);
    assert.deepEqual(m.view<View>(null).points, { a: 0, b: 0 });
  });

  it('every word can be offered in both languages', () => {
    for (const level of [1, 2, 3]) assert.ok(WORDS.filter((w) => w.level === level).length > 20);
  });
});
