import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { wordView } from '../../../engine/mappers.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { wordChainEngine } from '../engine/engine.ts';
import { WORDS } from '../engine/words.ts';
import { WORD_SURVIVOR_BONUS, isWellFormed, nextLetter, normalizeWord } from '../rules.ts';

const start = (players = ['a', 'b', 'c'], settings = {}, seed = 3) => makeMatch(wordChainEngine, players, { lang: 'tr', seconds: 25, lives: 2, max_words: 30, ...settings }, seed);
const see = (m: ReturnType<typeof start>) => wordView(m.view(null));
const say = (m: ReturnType<typeof start>, word: unknown, who = see(m).current!) => m.act(who, { type: 'word', word });
const good = (m: ReturnType<typeof start>) => { const v = see(m); return WORDS[v.lang].find((w) => w.startsWith(v.required) && !v.words.some((x) => x.w === w))!; };

describe('kelime zinciri', () => {
  it('has clean word lists', () => {
    for (const lang of ['tr', 'en'] as const) {
      assert.equal(new Set(WORDS[lang]).size, WORDS[lang].length);
      for (const w of WORDS[lang]) assert.ok(isWellFormed(lang, w) && normalizeWord(lang, w) === w, w);
    }
  });

  it('takes a word that fits, counts its letters, and passes on in the order of the round', () => {
    const m = start();
    const { order, words } = see(m);
    assert.deepEqual([words.length, words[0]!.by, see(m).current], [1, null, order[0]]);
    const w = good(m);
    const other = WORDS.tr.find((x) => !x.startsWith(see(m).required))!;
    assert.equal(say(m, w, order[1]), 'not_your_turn');
    for (const bad of [5, null, '', 'a', 'x1', 'a'.repeat(300), 'taxi']) assert.equal(say(m, bad), 'invalid_word', String(bad));
    assert.equal(say(m, other), 'wrong_letter');
    assert.equal(say(m, `${see(m).required}zzzz`), 'unknown_word');
    assert.equal(say(m, ` ${w.replaceAll('i', 'İ').replaceAll('ı', 'I')} `), null, 'capitals as they are written in Turkish');
    const v = see(m);
    assert.deepEqual([v.current, v.required, v.played, v.words.at(-1), m.last.state.scores[order[0]!]], [order[1], nextLetter('tr', w), 1, { w, by: order[0] }, [...w].length]);
    if (w.startsWith(v.required)) assert.equal(say(m, w), 'word_used');
  });

  it('a turn that runs out costs a life; the last one standing gets the bonus', () => {
    const m = start(['a', 'b'], { lives: 1 });
    const [x, y] = see(m).order;
    m.expire();
    assert.ok(m.done);
    assert.deepEqual([see(m).lives[x!], m.last.state.scores[x!], m.last.state.scores[y!]], [0, 0, WORD_SURVIVOR_BONUS]);
    const n = start(['a', 'b', 'c'], { lives: 1 });
    n.expire();
    assert.equal(n.done, false);
    assert.ok(see(n).lives[see(n).current!]! > 0);
  });

  it('who leaves is out; with two that is the end', () => {
    const m = start();
    const [x, y, z] = see(m).order;
    m.leave(x!);
    assert.equal(see(m).current, y);
    m.leave(z!);
    assert.ok(m.done);
    assert.equal(m.last.state.scores[y!], WORD_SURVIVOR_BONUS);
  });

  it('nobody plays: it ends by itself; after the last word too', () => {
    const m = start(['a', 'b'], { lives: 3 });
    let turns = 0;
    while (!m.done) { m.expire(); turns += 1; }
    assert.equal(turns, 4);
    const n = start(['a', 'b'], { max_words: 10 });
    playOut(wordChainEngine, n, ['a', 'b'], ['hard', 'hard']);
    assert.ok(see(n).played <= 10);
  });

  it('when no word is left for a letter, any word will do', () => {
    const m = start(['a', 'b'], { lang: 'en' });
    const s = m.engine<{ words: { w: string; by: null }[]; required: string }>();
    m.put({ ...s, required: 'x', words: WORDS.en.filter((w) => w.startsWith('x')).map((w) => ({ w, by: null })) });
    assert.equal(say(m, 'apple'), null);
  });
});
