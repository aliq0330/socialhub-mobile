import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { triviaView } from '../../../engine/mappers.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { triviaEngine, type View } from '../engine/engine.ts';
import { QUESTIONS } from '../engine/questions.ts';
import { TRIVIA_CATEGORIES, TRIVIA_REVEAL_MS, triviaPoints } from '../rules.ts';

const start = (players = ['a', 'b', 'c'], settings = {}, seed = 3) => makeMatch(triviaEngine, players, { category: 'mixed', rounds: 5, seconds: 15, ...settings }, seed);
/** The place of the right answer, as the server knows it. */
const right = (m: ReturnType<typeof start>): number => {
  const v = m.view<View>(null);
  const q = QUESTIONS.find((x) => x[2] === v.question.tr)!;
  return v.choices.findIndex((c) => c.tr === q[4][q[1]]);
};

describe('bil bakalım', () => {
  it('has whole questions: four different choices, an answer among them, enough of every category', () => {
    for (const [category, answer, tr, en, a, b] of QUESTIONS) {
      assert.ok((TRIVIA_CATEGORIES as readonly string[]).includes(category));
      assert.ok(answer >= 0 && answer < 4 && tr && en && new Set(a).size === 4 && new Set(b).size === 4, tr);
    }
    assert.equal(new Set(QUESTIONS.map((q) => q[2])).size, QUESTIONS.length);
    for (const c of TRIVIA_CATEGORIES) assert.ok(QUESTIONS.filter((q) => q[0] === c).length >= 60, c);
    assert.ok(QUESTIONS.length >= 2000);
  });

  it('is never in the app: only the server bundles and the tests load the questions', () => {
    const root = new URL('../../../../../../', import.meta.url);
    const files = ['app', 'src'].flatMap((d) => (readdirSync(new URL(`${d}/`, root), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__')).map((f) => `${d}/${f}`));
    const importers = (what: RegExp) => files.filter((f) => what.test(readFileSync(new URL(f, root), 'utf8'))).map((f) => f.split('/').slice(-2).join('/')).sort();
    assert.deepEqual(importers(/from '[^']*\/questions(\.ts)?'/), ['engine/engine.ts']);
    assert.deepEqual(importers(/from '[^']*trivia\/engine\/engine(\.ts)?'/), ['games/serverGames.ts', 'games/tables.ts']);
    assert.deepEqual(importers(/from '[^']*(serverGames|\/tables)\.ts'/).filter((f) => !f.startsWith('stage/')), ['games/chatEngines.ts', 'referee/judge.ts']);
    assert.deepEqual(importers(/from '[^']*referee\/judge(\.ts)?'/), []);
  });

  it('asks one question of a kind, easy ones first, and not what a chat was asked lately', () => {
    const asked = (settings: object, seed: number) => (start(['a'], settings, seed).last.state.engine as { asked: number[] }).asked;
    const lately = new Set<number>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const q = asked({ avoid: [...lately].join(',') }, seed);
      assert.equal(q.length, 5);
      assert.ok(q.every((i) => !lately.has(i)));
      assert.equal(new Set(q.map((i) => `${QUESTIONS[i]![0]} ${QUESTIONS[i]![7]}`)).size, 5);
      assert.deepEqual(q.map((i) => QUESTIONS[i]![6]), q.map((i) => QUESTIONS[i]![6]).sort());
      for (const i of q) lately.add(i);
    }
    // when nothing else is left, it comes again
    const music = QUESTIONS.map((_, i) => i).filter((i) => QUESTIONS[i]![0] === 'music');
    assert.equal(asked({ category: 'music', avoid: music.join(',') }, 1).length, 5);
    assert.deepEqual(asked({}, 9), asked({}, 9), 'the same seed asks everybody the same');
  });

  it('counts the points by the time left, shows nothing before everybody has answered', () => {
    const m = start();
    const ok = right(m);
    m.wait(3000);
    assert.equal(m.act('a', { type: 'answer', choice: ok }), null);
    assert.equal(m.act('a', { type: 'answer', choice: ok }), 'already_answered');
    for (const choice of [4, -1, 1.5, '0', null]) assert.equal(m.act('b', { type: 'answer', choice }), 'invalid_action');
    const v = triviaView(m.view('b'));
    assert.deepEqual([v.answered, v.correct, v.answers, v.myChoice, m.last.phase, m.last.state.scores.a], [['a'], null, null, null, 'question', 0]);
    assert.deepEqual([triviaView(m.view('a')).myChoice, triviaView(m.view('a')).myPoints, triviaView(m.view('a')).correctCounts.a], [ok, null, 0]);
    m.act('b', { type: 'answer', choice: (ok + 1) % 4 });
    m.act('c', { type: 'answer', choice: ok });
    assert.equal(m.last.phase, 'reveal');
    assert.deepEqual(m.last.state.scores, { a: triviaPoints(true, 3000, 15), b: 0, c: 140 });
    const open = triviaView(m.view('b'));
    assert.deepEqual([open.correct, open.myPoints, open.correctCounts], [ok, 0, { a: 1, b: 0, c: 1 }]);
    m.wait(TRIVIA_REVEAL_MS + 1);
    m.tick();
    assert.deepEqual([m.last.phase, m.last.round, triviaView(m.view('a')).answered], ['question', 2, []]);
  });

  it('an answer after the bell is too late; who left is not waited for', () => {
    const m = start();
    m.act('a', { type: 'answer', choice: 0 });
    m.wait(15_001);
    assert.equal(m.act('b', { type: 'answer', choice: 0 }), 'too_late');
    m.expire();
    m.act('a', { type: 'answer', choice: 0 });
    m.act('b', { type: 'answer', choice: 0 });
    assert.equal(m.last.phase, 'question');
    m.leave('c');
    assert.equal(m.last.phase, 'reveal');
  });

  it('asks every question once, only of the chosen category, and mixes the choices', () => {
    const places = new Set<number>();
    for (const category of ['mixed', ...TRIVIA_CATEGORIES]) for (const seed of [1, 2]) {
      const m = start(['a', 'b'], { category, rounds: 15 }, seed);
      const total = Math.min(15, category === 'mixed' ? QUESTIONS.length : QUESTIONS.filter((q) => q[0] === category).length);
      const asked: string[] = [];
      while (!m.done) {
        const v = triviaView(m.view('a'));
        if (m.last.phase === 'question') { asked.push(v.question.tr); places.add(right(m)); assert.ok(category === 'mixed' || v.category === category); assert.equal(v.total, total); }
        m.expire();
      }
      assert.equal(new Set(asked).size, total);
    }
    assert.equal(places.size, 4);
  });

  it('computers play whole matches, better ones win more', () => {
    let hard = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      const m = start(['a', 'b'], { rounds: 15 }, seed);
      playOut(triviaEngine, m, ['a', 'b'], ['hard', 'easy']);
      if (m.last.state.scores.a! > m.last.state.scores.b!) hard += 1;
    }
    assert.ok(hard >= 16, String(hard));
  });
});
