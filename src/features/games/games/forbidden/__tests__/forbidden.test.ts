import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { CARDS, PASSES, forbiddenEngine, rank, teamOf, type State, type View } from '../engine/engine.ts';
import { foul, hits } from '../engine/judge.ts';

const FOUR = ['a', 'b', 'c', 'd'];
const setup = (settings: Record<string, string | number> = {}) => {
  const m = makeMatch(forbiddenEngine, FOUR, settings);
  const v = () => m.view<View>(null);
  const speaker = v().speaker;
  const mate = FOUR.find((p) => p !== speaker && teamOf(v(), p) === teamOf(v(), speaker))!;
  const rivals = FOUR.filter((p) => teamOf(v(), p) !== teamOf(v(), speaker));
  return { m, v, speaker, mate, rivals, word: () => CARDS[v().lang][m.engine<State>().card]! };
};

describe('forbidden words: the judge', () => {
  const tr = (clue: string, word = 'elma', banned = ['meyve', 'ağaç', 'yemek', 'su', 'at']) => foul(clue, word, banned, 'tr');
  it('finds a forbidden word with its endings', () => {
    assert.equal(tr('Bir meyvedir'), 'meyve');
    assert.equal(tr('ağacın dalında'), 'ağaç');
    assert.equal(tr('AĞAÇTA olur'), 'ağaç');
    assert.equal(tr('suyun içinde'), 'su');
    assert.equal(tr('kitabı', 'x', ['kitap']), 'kitap');
    assert.equal(tr('yüzüyoruz', 'deniz', ['yüzmek']), 'yüzmek');
    assert.equal(tr('uçar gider', 'kuş', ['uçmak']), 'uçmak');
    assert.equal(foul('it was running', 'horse', ['run'], 'en'), 'run');
    assert.equal(foul('you drink it', 'tea', ['drink'], 'en'), 'drink');
    assert.equal(foul('taking it', 'photo', ['take'], 'en'), 'take');
  });
  it('lets words pass that only begin alike', () => {
    assert.equal(tr('susamlı bir şey'), null);
    assert.equal(tr('atlas'), null);
    assert.equal(tr('dalından koparılır, kompostosu yapılır'), null);
    assert.equal(foul('the category of cats', 'lion', ['car'], 'en'), null);
  });
  it('forbids the word itself, half of it and its letters', () => {
    assert.equal(tr('elmaya benzer'), 'elma');
    assert.equal(tr('e l m a'), 'elma');
    assert.equal(foul('masada kalem durur', 'kalemlik', [], 'tr'), 'kalemlik');
    assert.equal(foul('dondurmacı satar', 'dondurma', [], 'tr'), 'dondurma');
  });
  it('needs both words of a pair', () => { assert.equal(tr('doğum yeri', 'hediye', ['doğum günü']), null); assert.equal(tr('doğum gününde', 'hediye', ['doğum günü']), 'doğum günü'); });
  it('takes a guess with endings, without accents and with one slip', () => {
    for (const g of ['öğretmen', 'Ogretmen', 'öğretmenler', 'bence öğretmen', 'öğretmne', 'ogretmen!']) assert.ok(hits(g, 'öğretmen', 'tr'), g);
    for (const g of ['öğrenci', 'tahta', 'öğret']) assert.ok(!hits(g, 'öğretmen', 'tr'), g);
    assert.ok(hits('ice cream', 'ice cream', 'en') && hits('icecream', 'ice cream', 'en') && !hits('ice', 'ice cream', 'en'));
    assert.ok(!hits('kör', 'kar', 'tr') && !hits('kart', 'kar', 'tr'));
  });
});

describe('forbidden words: the cards', () => {
  for (const lang of ['tr', 'en'] as const) {
    it(`${lang}: enough cards, five forbidden words each, no word twice`, () => {
      const list = CARDS[lang];
      assert.ok(list.length >= 130, String(list.length));
      assert.equal(new Set(list.map((c) => c.word)).size, list.length);
      for (const c of list) { assert.equal(c.banned.length, 5, c.word); assert.equal(new Set(c.banned).size, 5, c.word); assert.equal(c.hints.length, 4, c.word); assert.ok(c.level === 1 || c.level === 2, c.word); assert.ok(!c.banned.includes(c.word)); for (const h of c.hints) assert.ok(h.length <= 90, h); }
      for (const l of [1, 2]) assert.ok(list.filter((c) => c.level === l).length >= 24, `level ${l}`);
    });
    it(`${lang}: the computer's clues break no rule and lead to the word`, () => {
      const bad = CARDS[lang].flatMap((c) => c.hints.flatMap((h) => { const f = foul(h, c.word, c.banned, lang); return f ? [`${c.word}: "${h}" (${f})`] : []; }));
      assert.deepEqual(bad, []);
      const lost = CARDS[lang].filter((c) => rank(c.hints, lang)[0] !== c).map((c) => c.word);
      assert.deepEqual(lost, []);
    });
  }
});

describe('forbidden words: the match', () => {
  it('makes two teams and shows the card only to the one who describes', () => {
    const { m, v, speaker, mate, rivals, word } = setup();
    assert.deepEqual([v().teams[0].length, v().teams[1].length, v().turns], [2, 2, 4]);
    assert.equal(m.view<View>(speaker).card!.word, word().word);
    for (const p of [mate, ...rivals, null]) { const text = JSON.stringify(m.view(p)); assert.equal(m.view<View>(p).card, null); assert.ok(!text.includes(`"${word().word}"`) && !text.includes('"order"')); }
  });
  it('a found word is a point for the team and brings the next card', () => {
    const { m, v, speaker, mate, rivals, word } = setup();
    assert.equal(m.act(mate, { type: 'go' }), 'not_your_turn');
    assert.equal(m.act(speaker, { type: 'go' }), null);
    const c = word();
    assert.equal(m.act(mate, { type: 'guess', text: c.word }), null);
    assert.equal(v().points[0] + v().points[1], 0, 'nothing was said yet');
    assert.equal(m.act(speaker, { type: 'clue', text: c.hints[0] }), null);
    assert.equal(m.act(rivals[0]!, { type: 'guess', text: c.word }), 'not_your_turn');
    assert.equal(m.act(speaker, { type: 'guess', text: c.word }), 'not_your_turn');
    assert.equal(m.act(mate, { type: 'guess', text: 'yanlış' }), null);
    assert.equal(m.act(mate, { type: 'guess', text: c.word }), null);
    assert.equal(v().points[teamOf(v(), speaker)], 1);
    assert.notEqual(word().word, c.word);
    assert.equal(m.last.state.scores[speaker], 1);
    assert.equal(m.last.state.scores[rivals[0]!], 0);
  });
  it('a forbidden word costs a point and the card, but never below zero', () => {
    const { m, v, speaker, mate, word } = setup();
    m.act(speaker, { type: 'go' });
    m.act(speaker, { type: 'clue', text: word().hints[0] });
    m.act(mate, { type: 'guess', text: word().word });
    for (const left of [0, 0]) { const c = word(); assert.equal(m.act(speaker, { type: 'clue', text: `yani ${c.banned[0]}` }), null); assert.equal(v().points[teamOf(v(), speaker)], left); assert.equal(v().played.at(-1)!.how, 'foul'); assert.notEqual(word().word, c.word); }
  });
  it('passes run out', () => {
    const { m, speaker } = setup();
    m.act(speaker, { type: 'go' });
    for (let i = 0; i < PASSES; i += 1) assert.equal(m.act(speaker, { type: 'pass' }), null);
    assert.equal(m.act(speaker, { type: 'pass' }), 'illegal_move');
  });
  it('the other team may steal the open word when the time is up', () => {
    const { m, v, speaker, mate, rivals, word } = setup();
    m.act(speaker, { type: 'go' });
    m.act(speaker, { type: 'clue', text: word().hints[0] });
    const w = word().word;
    m.expire();
    assert.equal(v().phase, 'steal');
    assert.equal(m.act(mate, { type: 'guess', text: w }), 'not_your_turn');
    assert.equal(m.act(rivals[1]!, { type: 'guess', text: w }), null);
    assert.equal(v().points[teamOf(v(), rivals[1]!)], 1);
    assert.equal(v().phase, 'recap');
    m.expire();
    assert.equal(teamOf(v(), v().speaker), teamOf(v(), rivals[0]!));
  });
  it('without a clue there is nothing to steal', () => { const { m, v, speaker } = setup(); m.act(speaker, { type: 'go' }); m.expire(); assert.equal(v().phase, 'recap'); });
  it('everybody describes once in a lap', () => {
    const { m, v } = setup();
    const seen: string[] = [];
    while (!m.done && seen.length < 9) { if (v().phase === 'ready') { seen.push(v().speaker); m.act(v().speaker, { type: 'go' }); m.act(v().speaker, { type: 'pass' }); } else m.expire(); }
    assert.deepEqual([...seen].sort(), FOUR);
  });
  it('ends when a team is too small, and a big team lends a player', () => {
    const { m, mate } = setup();
    m.leave(mate);
    assert.ok(m.done);
    const five = makeMatch(forbiddenEngine, [...FOUR, 'e'], {});
    const small = five.view<View>(null).teams[1];
    five.leave(small[0]!);
    assert.ok(!five.done);
    const t = five.view<View>(null).teams.map((x) => x.filter((p) => p !== small[0]).length);
    assert.deepEqual(t, [2, 2]);
  });
  it('a sleeping room ends', () => { const { m } = setup({ laps: 3 }); for (let i = 0; i < 40 && !m.done; i += 1) m.expire(); assert.ok(m.done); assert.ok(m.last.round < 7); });
  it('computers play whole matches in both languages and find words', () => {
    for (const lang of ['tr', 'en']) for (const [seed, players] of [FOUR, [...FOUR, 'e'], [...FOUR, 'e', 'f', 'g', 'h']].entries()) {
      // Without a clock the talk would never end: every turn gets forty moves.
      const m = makeMatch(forbiddenEngine, players, { lang }, seed + 3);
      let moves = 0;
      const limited = { ...forbiddenEngine, bot: ((v, me, l, r) => { if (moves > 40 && (v as View).phase !== 'ready') { moves += 1; if (moves > 40 + players.length * 2) moves = 0; return null; } moves += 1; return forbiddenEngine.bot!(v, me, l, r); }) as typeof forbiddenEngine.bot };
      playOut(limited, m, players, ['hard', 'medium']);
      assert.ok(m.done);
      assert.ok(m.view<View>(null).points[0] + m.view<View>(null).points[1] > 3, JSON.stringify(m.view<View>(null).points));
    }
  });
});
