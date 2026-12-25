import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { eyes, nearly, plain, sketchEngine, type State, type View } from '../engine/engine.ts';
import { WORDS } from '../engine/words.ts';

const S = { lang: 'tr', words: 'mixed', rounds: 1, seconds: 80 };
const start = (players = ['a', 'b', 'c'], settings = S, seed = 3) => makeMatch(sketchEngine, players, settings, seed);

describe('çiz ve tahmin et', () => {
  it('has clean words: no repeats, every one can be typed', () => {
    for (const lang of ['tr', 'en'] as const) {
      const all = WORDS.map((w) => plain(w[lang]));
      assert.equal(new Set(all).size, all.length, lang);
      assert.ok(all.every((w) => w.length >= 2 && w.length <= 24));
    }
    assert.ok(WORDS.length >= 300);
    for (const l of [1, 2, 3]) assert.ok(WORDS.filter((w) => w.level === l).length > 60);
  });
  it('compares guesses without accents and notices near misses', () => {
    assert.equal(plain(' ÇİÇEK '), plain('cicek'));
    assert.equal(plain('Rüzgâr'), 'ruzgar');
    assert.ok(nearly('kelbek', 'kelebek') && nearly('keledek', 'kelebek') && nearly('kelbeek', 'kelebek') && !nearly('kelebek', 'kelebek') && !nearly('masa', 'kasap'));
  });
  it('shows the word to the one who draws only, until it is over', () => {
    const m = start();
    const v = m.view<View>('a');
    const drawer = v.drawer;
    const [x, y] = ['a', 'b', 'c'].filter((p) => p !== drawer) as [string, string];
    assert.equal(m.view<View>(x).options, null);
    assert.equal(m.view<View>(drawer).options!.length, 3);
    assert.equal(m.act(x, { type: 'pick', index: 0 }), 'not_your_turn');
    assert.equal(m.act(drawer, { type: 'pick', index: 1 }), null);
    const word = m.view<View>(drawer).word!;
    for (const p of [x, y, null]) {
      const o = m.view<View>(p);
      assert.equal(o.word, null);
      assert.equal(o.mask, word.replace(/[^ ]/g, '_'));
      assert.ok(!JSON.stringify(o).includes(word));
    }
    assert.equal(m.act(drawer, { type: 'guess', text: word }), 'not_your_turn');
    // A near miss is told to that player alone.
    m.act(x, { type: 'guess', text: word.slice(0, -1) });
    assert.equal(m.view<View>(x).log.at(-1)!.kind, 'close');
    assert.equal(m.view<View>(y).log.at(-1)!.text, undefined);
    assert.equal(m.act(x, { type: 'guess', text: word.toUpperCase() }), null);
    assert.equal(m.view<View>(x).word, word);
    assert.equal(m.view<View>(y).word, null);
    assert.equal(m.act(x, { type: 'guess', text: word }), 'not_your_turn');
    m.act(y, { type: 'guess', text: word });
    const end = m.view<View>(null);
    assert.equal(end.phase, 'reveal');
    assert.equal(end.word, word);
    assert.ok(end.points[x]! >= end.points[y]! && end.points[y]! > 0 && end.points[drawer]! > 0);
  });
  it('opens letters as time goes by, never more than half', () => {
    const m = start();
    m.expire();
    const d = m.view<View>('a').drawer;
    const other = ['a', 'b', 'c'].find((p) => p !== d)!;
    m.expire();
    m.expire();
    const v = m.view<View>(other);
    const n = [...v.mask].filter((c) => c !== ' ').length;
    assert.equal([...v.mask].filter((c) => c !== '_' && c !== ' ').length, Math.min(2, Math.floor(n / 2)));
    assert.equal(v.phase, 'draw');
    m.expire();
    assert.equal(m.view<View>(other).phase, 'reveal');
  });
  it('goes on when the one who draws leaves, and ends when one is left', () => {
    const m = start();
    m.expire();
    const d = m.view<View>('a').drawer;
    m.leave(d);
    assert.equal(m.view<View>(null).phase, 'reveal');
    m.expire();
    const next = m.view<View>(null).drawer;
    assert.notEqual(next, d);
    m.leave(next);
    assert.ok(m.done);
  });
  it('everybody draws once per lap; computers that see the paper play to the end', (t) => {
    // What the recogniser on the phone gives: something of every drawing.
    eyes.look = () => WORDS.filter((w) => w.art).map((w) => ({ art: w.art!, p: 0.1 }));
    t.after(() => { eyes.look = null; });
    for (const lang of ['tr', 'en']) for (const words of ['easy', 'mixed', 'hard']) {
      const ids = ['a', 'bot-1', 'bot-2', 'bot-3'];
      const m = makeMatch(sketchEngine, ids, { lang, words, rounds: 2, seconds: 60 }, 11);
      let guard = 0;
      while (!m.done && guard < 60) {
        const v = m.view<View>(null);
        if (v.phase === 'pick') assert.equal(m.act(v.drawer, sketchEngine.bot!(m.view(v.drawer), v.drawer, 'medium', m.rand)!), null);
        else if (v.phase === 'draw') { for (const p of ids) { const a = sketchEngine.bot!(m.view(p), p, 'medium', m.rand); if (a && m.view<View>(null).phase === 'draw') assert.equal(m.act(p, a), null); } while (m.view<View>(null).phase === 'draw') m.expire(); } else m.expire();
        guard += 1;
      }
      const s = m.engine<State>();
      assert.ok(m.done);
      assert.deepEqual(ids.map((p) => s.history.filter((h) => h.by === p).length), [2, 2, 2, 2]);
    }
  });
  it('without eyes (table server) the computer waits for letters and then only guesses what fits', () => {
    const m = start();
    while (m.view<View>(null).phase !== 'draw') m.expire();
    const v = m.view<View>(null);
    const p = ['a', 'b', 'c'].find((x) => x !== v.drawer)!;
    assert.equal(sketchEngine.bot!(m.view(p), p, 'medium', m.rand), null);
    const word = m.view<View>(v.drawer).word!;
    const open = { ...m.view<View>(p), mask: `${word.slice(0, -1)}${word.endsWith(' ') ? ' ' : '_'}` };
    const a = sketchEngine.bot!(open, p, 'medium', m.rand) as { type: string; text: string };
    assert.equal(a.type, 'guess');
    assert.equal(a.text.slice(0, -1), word.slice(0, -1));
  });
  it('a sleeping room ends by itself', () => {
    const m = start();
    let n = 0;
    while (!m.done && n < 60) { m.expire(); n += 1; }
    assert.ok(m.done);
  });
});
