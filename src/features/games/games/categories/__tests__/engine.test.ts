import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RefereeGame } from '../../../referee/types.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { bookWords, entries, inBook } from '../engine/book.ts';
import { COLUMNS, LETTERS, categoriesEngine, fits, needed, normal, type State, type View } from '../engine/engine.ts';

const game = categoriesEngine as RefereeGame;
const P = ['a', 'b', 'c'];

function round(words: Record<string, string[]>, settings = {}, players = P) {
  const m = makeMatch(game, players, settings, 2);
  m.put({ ...m.engine<State>(), letter: 'K' });
  for (const p of players) assert.equal(m.act(p, { type: 'sheet', words: words[p] }), null);
  return m;
}
const FULL = ['Kemal', 'Konya', 'Kedi', 'Kavak', 'Kalem'];

describe('isim şehir rules', () => {
  it('compares words the Turkish way', () => {
    assert.equal(normal('  IĞDIR ', 'tr'), 'ığdır');
    assert.ok(fits('İzmir', 'İ', 'tr') && !fits('Isparta', 'İ', 'tr') && fits('ısparta', 'I', 'tr'));
    assert.ok(!fits('K', 'K', 'tr'), 'one letter is no word');
  });

  it('keeps the words of the others secret while writing', () => {
    const m = round({ a: FULL, b: ['Kerem', '', '', '', ''], c: ['', '', '', '', ''] });
    const v = m.view<View>('b');
    assert.equal(v.sheets, null);
    assert.deepEqual(v.filled, { a: 5, b: 1, c: 0 });
    assert.ok(!JSON.stringify(m.last.state.views.b).includes('Konya') && !JSON.stringify(m.last.state.views._).includes('Konya'));
  });

  it('only a full sheet of fitting words stops the round, then everyone has a short grace', () => {
    const m = round({ a: FULL, b: ['', '', '', '', ''], c: ['', '', '', '', ''] });
    assert.equal(m.act('b', { type: 'stop', words: ['Kaya', 'Ankara', 'Kaz', 'Kiraz', 'Kutu'] }), 'sheet_not_full');
    assert.equal(m.act('a', { type: 'stop', words: FULL }), 'stop_soon', 'nobody closes the round in the first seconds');
    m.wait(20_000);
    assert.equal(m.act('a', { type: 'stop', words: FULL }), null);
    assert.equal(m.last.phase, 'grace');
    assert.equal(m.act('b', { type: 'sheet', words: ['Kaya', '', '', '', ''] }), null, 'the last words still arrive');
    m.expire();
    assert.equal(m.last.phase, 'review');
    assert.equal(m.view<View>('c').sheets!.b![0], 'Kaya');
    assert.equal(m.act('b', { type: 'sheet', words: FULL }), 'wrong_phase');
  });

  it('scores 20 alone in the column, 10 unique, 5 shared, 0 wrong letter', () => {
    const m = round({ a: ['Kemal', 'Konya', 'Kedi', '', 'Kalem'], b: ['kemal', 'Kars', '', '', 'Masa'], c: ['Kaya', 'Ankara', '', '', ''] });
    m.expire(); m.expire();
    const pts = m.view<View>('a').points!;
    assert.deepEqual(pts, { a: [5, 10, 20, 0, 20], b: [5, 10, 0, 0, 0], c: [10, 0, 0, 0, 0] });
    assert.deepEqual(m.view<View>('a').book!.a, [true, true, true, false, true]);
  });

  it('strikes a word only when more than half of the others refuse it; nobody judges themselves', () => {
    const m = round({ a: ['Kxyz', '', '', '', ''], b: ['', '', '', '', ''], c: ['', '', '', '', ''] });
    m.expire(); m.expire();
    assert.equal(needed(2), 2);
    assert.equal(m.act('a', { type: 'refuse', player: 'a', column: 0 }), 'invalid_action');
    m.act('b', { type: 'refuse', player: 'a', column: 0 });
    assert.equal(m.view<View>('a').points!.a![0], 20);
    m.act('c', { type: 'refuse', player: 'a', column: 0 });
    assert.equal(m.view<View>('a').points!.a![0], 0);
    m.act('c', { type: 'refuse', player: 'a', column: 0, on: false });
    for (const p of P) m.act(p, { type: 'ready' });
    assert.equal(m.last.phase, 'table');
    assert.equal(m.view<View>('a').total.a, 20);
  });

  it('refuses broken sheets and cleans the text', () => {
    const m = makeMatch(game, P, {}, 2);
    assert.equal(m.act('a', { type: 'sheet', words: ['x'] }), 'invalid_action');
    assert.equal(m.act('a', { type: 'sheet', words: ['<b>', '  çok   uzun '.repeat(9), 5, null, 'ok'] }), null);
    const mine = m.view<View>('a').mine;
    assert.equal(mine[0], '');
    assert.ok(mine[1]!.length <= 24 && !mine[1]!.includes('  '));
    assert.deepEqual(mine.slice(2), ['', '', 'ok']);
  });

  it('never repeats a letter, plays the chosen number of rounds, stops when nobody writes', () => {
    const m = makeMatch(game, P, { rounds: 7 }, 8);
    playOut(game, m, P, ['hard', 'medium', 'easy']);
    const v = m.view<View>(null);
    assert.equal(v.round, 7);
    assert.equal(new Set(v.used).size, 7);
    const quiet = makeMatch(game, P, { rounds: 7 }, 8);
    for (let i = 0; i < 30 && !quiet.done; i += 1) quiet.expire();
    assert.equal(quiet.view<View>(null).round, 2);
  });

  it('leaving: the others go on, the last one ends it', () => {
    const m = makeMatch(game, P, {}, 3);
    m.leave('a');
    assert.ok(!m.done);
    m.leave('b');
    assert.ok(m.done);
  });
});

describe('the word book', () => {
  it('has clean entries, every one under a playable letter, and enough of them for the computer', () => {
    for (const lang of ['tr', 'en'] as const) {
      let gaps = 0;
      for (const c of COLUMNS) {
        const list = entries(lang, c);
        assert.equal(new Set(list).size, list.length, `${lang}.${c}: ${list.filter((w, i) => list.indexOf(w) !== i).join(', ')} twice`);
        for (const w of list) {
          assert.match(w, /^[\p{L}\p{M}' -]+$/u, w);
          assert.ok(!/[\u0400-\u04FF]/.test(w), `${w}: Cyrillic letter`);
          assert.ok(LETTERS[lang].includes(w.charAt(0)), `${lang}.${c}: ${w}`);
          assert.ok(inBook(lang, c, normal(w, lang)));
        }
        for (const l of LETTERS[lang]) if (bookWords(lang, c, l).length === 0) gaps += 1;
      }
      assert.ok(gaps < COLUMNS.length * LETTERS[lang].length * 0.12, `${lang}: ${gaps} empty letter/column pairs`);
    }
  });
});
