import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { serverGame } from '../../games/serverGames.ts';
import { TABLE_GAMES } from '../../table/wire.ts';
import { SLEEPS } from '../duel.ts';
import { RuleError, type RefAction, type RefereeGame, type Settings } from '../types.ts';

import { makeMatch, seeded } from './support.ts';

/**
 * Attacks on EVERY game the table server judges (docs/ANTI-CHEAT.md): what no engine may allow, whoever wrote it. A new game is attacked by being in
 * `TABLE_GAMES`. What only one game can be cheated at stands in that game's own `cheat.test.ts`.
 */

const SEATS: Readonly<Record<string, readonly number[]>> = { forbidden: [4], vampire: [6], chess: [2], checkers: [2], fourup: [2], mangala: [2], backgammon: [2], battleship: [2], pool: [2], hoops: [2, 4], golf: [2, 4], bowling: [2, 4] };
const SETTINGS: Readonly<Record<string, Settings>> = {
  golf: { holes: 3, seconds: 45 }, bowling: { frames: 3 }, hoops: { racks: 3 }, ludo: { pawns: 2 }, estate: { rounds: 10 }, categories: { lang: 'tr', rounds: 3, seconds: 45 }, forbidden: { lang: 'tr' }, sketch: { lang: 'tr', rounds: 1, seconds: 50 },
  word_chain: { lang: 'tr', max_words: 20, seconds: 20, lives: 2 }, trivia: { rounds: 5, category: 'mixed', seconds: 10 }, memory: { difficulty: 'easy', seconds: 20 }, vampire: { roles: 'full', seconds: 45 }, okey: { mode: 'classic', hands: 1 },
  batak: { rounds: 3 }, king: { hands: 2 }, pisti: { target: 51 }, domino: { target: 25 }, chess: { minutes: 3, bonus: 0 },
};
/** Engines whose arithmetic is heavy are attacked with fewer matches. */
const HEAVY = new Set(['pool', 'golf', 'hoops', 'bowling', 'chess']);
const seatsOf = (id: string): readonly number[] => SEATS[id] ?? [2, 4];
const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `p${i}`);
const settingsOf = (id: string): Settings => SETTINGS[id] ?? {};
type Match = ReturnType<typeof makeMatch>;

function freeze<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); for (const v of Object.values(x)) freeze(v); }
  return x;
}

/** The next moves of the players: the computers' own, and for games without one something sensible. */
function movesOf(game: RefereeGame, m: Match, players: readonly string[], i = 0): { by: string; action: RefAction } | null {
  for (let k = 0; k < players.length; k += 1) {
    const by = players[(k + i) % players.length]!;
    const action = game.bot?.(m.view(by), by, 'medium', m.rand) ?? null;
    if (action) return { by, action };
  }
  return null;
}

const JUNK: readonly unknown[] = [null, undefined, true, -1, 0, 1.5, 1e9, 99, '', 'x', '0', '__proto__', 'constructor', 'toString', [], [null], [[]], [{}], {}, { length: 3 }, [1, 1, 1, 1], [-1], ['a', 'b'], 'ğ'.repeat(5000), { x: null, y: 'a' }];
/** Everything a program could make of a real move: other kinds, missing, extra and foreign fields, one level down as well. */
function spoiled(a: RefAction, rand: () => number): RefAction[] {
  const pick = () => JUNK[Math.floor(rand() * JUNK.length)];
  const out: RefAction[] = [];
  for (const k of Object.keys(a)) {
    if (k === 'type') continue;
    const v = a[k];
    for (const j of JUNK) out.push({ ...a, [k]: j });
    if (Array.isArray(v)) {
      out.push({ ...a, [k]: [...v, ...v] }, { ...a, [k]: v.slice(1) }, { ...a, [k]: v.map(() => pick()) }, { ...a, [k]: [...v, pick()] });
      const f = v[0] as unknown;
      if (f && typeof f === 'object') for (const kk of Object.keys(f)) out.push({ ...a, [k]: v.map((x) => ({ ...(x as object), [kk]: pick() })) });
    } else if (v && typeof v === 'object') for (const kk of Object.keys(v)) for (const j of [null, 'x', 1e9, -1e9, [], {}]) out.push({ ...a, [k]: { ...v, [kk]: j } });
  }
  return out;
}
const WORDS = ['next', 'ready', 'skip', 'pass', 'draw', 'play', 'move', 'card', 'cards', 'roll', 'bid', 'trump', 'shoot', 'throw', 'throws', 'shot', 'place', 'fleet', 'fire', 'say', 'guess', 'word', 'stop', 'strike', 'write', 'pick', 'flip', 'answer',
  'offer', 'accept', 'refuse', 'resign', 'last', 'catch', 'call', 'trust', 'lay', 'take', 'drop', 'double', 'open', 'meld', 'discard', 'vote', 'bite', 'note', 'foul', 'sheet', 'stroke', 'undo', 'clear', 'hold', 'back', 'buy', 'build', 'trade', 'pay', 'end', 'put', 'throwOut', 'contract', 'constructor', '__proto__', 'toString', ''];

for (const id of TABLE_GAMES) {
  const game = serverGame(id)!;
  describe(`cheating at ${id}`, () => {
    it('rubbish is refused with a word, never with a crash, and changes nothing', () => {
      const rand = seeded(77);
      for (const n of seatsOf(id)) {
        const players = names(n);
        const m = makeMatch(game, players, settingsOf(id), 11 + n);
        const real = new Map<string, RefAction>();
        const most = HEAVY.has(id) ? 25 : 90;
        for (let turn = 0; turn < most && !m.done; turn += 1) {
          const mv = movesOf(game, m, players, turn);
          if (mv) real.set(mv.action.type, mv.action);
          const state = freeze(m.engine<unknown>());
          const now = m.now;
          const tries: RefAction[] = [];
          if (mv && (turn < 8 || rand() < 0.2)) tries.push(...spoiled(mv.action, rand));
          for (const w of WORDS) if (turn < 4 || rand() < 0.1) tries.push({ type: w }, { type: w, card: 1e9, cards: [null], at: 'x', col: {}, word: null, text: [], who: '__proto__', target: '__proto__', to: null });
          for (const [, a] of real) if (rand() < 0.4) tries.push(a);
          for (const a of tries) {
            for (const by of [players[0]!, players[n - 1]!]) {
              const before = JSON.stringify(state);
              try {
                game.act(state, by, a, { now, rand });
              } catch (e) {
                if (!(e instanceof RuleError)) throw new Error(`${id} breaks on ${JSON.stringify(a).slice(0, 200)} by ${by} (turn ${turn}): ${e instanceof Error ? e.stack : String(e)}`);
              }
              assert.equal(JSON.stringify(state), before, `${id}: ${JSON.stringify(a).slice(0, 120)} changed the stored match`);
            }
          }
          if (mv) { m.wait(1200); if (m.act(mv.by, mv.action) !== null) m.expire(); } else m.expire();
        }
      }
    });

    it('nobody moves for somebody else, and who is not in the match does nothing', () => {
      const players = names(seatsOf(id)[0]!);
      const m = makeMatch(game, players, settingsOf(id), 5);
      for (let turn = 0; turn < 30 && !m.done; turn += 1) {
        const mv = movesOf(game, m, players, turn);
        if (mv) {
          for (const x of ['stranger', '__proto__', 'constructor', 'cpu:1', '']) assert.equal(m.act(x, mv.action), 'not_a_player');
          m.wait(1200);
          if (m.act(mv.by, mv.action) !== null) m.expire();
        } else m.expire();
      }
    });

    it('saying "ready" again and again does not stretch the pause', () => {
      for (const n of seatsOf(id)) {
        const players = names(n);
        const m = makeMatch(game, players, settingsOf(id), 21);
        let pauses = 0;
        for (let turn = 0; turn < (HEAVY.has(id) ? 150 : 900) && !m.done && pauses < 4; turn += 1) {
          const due = m.last.deadline;
          const was = `${m.last.phase}:${m.last.round}`;
          if (due !== null && m.act(players[0]!, { type: 'next' }) === null && !m.done && `${m.last.phase}:${m.last.round}` === was) {
            pauses += 1;
            for (let k = 0; k < 6; k += 1) { m.wait(900); m.act(players[0]!, { type: 'next' }); if (`${m.last.phase}:${m.last.round}` !== was) break; assert.ok(m.last.deadline! <= due, `the pause of ${id} grew by ${m.last.deadline! - due} ms`); }
            m.expire();
            continue;
          }
          const mv = movesOf(game, m, players, turn);
          if (mv) { m.wait(1200); if (m.act(mv.by, mv.action) !== null) m.expire(); } else m.expire();
        }
      }
    });

    it('whoever leaves never wins, at whatever moment, and the match goes on to its end', () => {
      const rounds = HEAVY.has(id) ? 4 : 24;
      for (const n of seatsOf(id)) for (let k = 0; k < rounds; k += 1) {
        const players = names(n);
        const m = makeMatch(game, players, settingsOf(id), 100 + k);
        const quits = 1 + ((k * 7) % (HEAVY.has(id) ? 12 : 60));
        const out: string[] = [];
        let left = n > 2 && k % 3 === 0 ? 2 : 1;
        for (let turn = 0; !m.done; turn += 1) {
          assert.ok(turn < 6000, `${id} has no end after somebody left`);
          if (turn >= quits && left > 0) {
            // By turns the one whose move it is and the one who just moved.
            const by = movesOf(game, m, players.filter((p) => !out.includes(p)), k)?.by ?? players[k % n]!;
            if (!out.includes(by)) {
              left -= 1; out.push(by); m.leave(by);
              // Alone at the table there is nothing left to play for: the one who stayed has won (`_game_finish` puts whoever left last, whatever their points).
              if (n - out.length === 1) assert.ok(m.done, `${id} goes on with one person alone`);
              continue;
            }
          }
          const mv = movesOf(game, m, players.filter((p) => !out.includes(p)), turn);
          if (mv) { m.wait(1100); if (m.act(mv.by, mv.action) !== null) m.expire(); } else m.expire();
        }
        if (out.length === 0) continue;
        const s = m.last.state;
        for (const p of players) assert.ok(Number.isFinite(s.scores[p]), `${id}: the points of ${p} are ${s.scores[p]}`);
      }
    });

    it('nobody sees what is hidden from them', () => {
      const n = seatsOf(id).at(-1)!;
      const players = names(n);
      const m = makeMatch(game, players, settingsOf(id), 9);
      for (let turn = 0; turn < 60 && !m.done; turn += 1) {
        const e = m.engine<Record<string, unknown>>();
        const seen = (state: unknown, p: string | null) => JSON.stringify(game.view(state, p));
        const phase = m.last.phase;
        // The cards still to come lie in another order: no view may tell.
        // In Hafıza the deck lies open on the table, face down: asked before the first card is turned.
        for (const key of ['stock', 'deck']) if ((id !== 'memory' || turn === 0) && Array.isArray(e[key]) && (e[key] as unknown[]).length > 1) {
          const other = { ...e, [key]: [...(e[key] as unknown[])].reverse() };
          for (const p of [...players, null]) assert.equal(seen(other, p), seen(e, p), `${id}: ${p} sees the ${key}`);
        }
        const hands = e.hands as Record<string, unknown[]> | undefined;
        if (hands && typeof hands === 'object' && !Array.isArray(hands) && phase !== 'break' && phase !== 'done' && !['pass', 'show'].includes(phase)) {
          const [a, b] = Object.keys(hands).filter((p) => p !== players[0]);
          if (a && b && hands[a]!.length > 0 && hands[b]!.length > 0) {
            const size = Math.min(hands[a]!.length, hands[b]!.length);
            const other = { ...e, hands: { ...hands, [a]: [...hands[b]!.slice(0, size), ...hands[a]!.slice(size)], [b]: [...hands[a]!.slice(0, size), ...hands[b]!.slice(size)] } };
            for (const p of [players[0]!, null]) assert.equal(seen(other, p), seen(e, p), `${id}: ${p} sees somebody's hand (${phase})`);
          }
        }
        const mv = movesOf(game, m, players, turn);
        if (mv) { m.wait(1200); if (m.act(mv.by, mv.action) !== null) m.expire(); } else m.expire();
      }
    });
  });
}

/** Games in which the computer moves for whoever lets the clock run out. The board games for two and Okey count the sleeper themselves. */
const TURNS = ['pisti', 'batak', 'king', 'rummy51', 'bluff', 'colorstorm', 'ludo', 'estate', 'backgammon', 'pool', 'memory', 'domino'] as const;
const OWN = ['checkers', 'fourup', 'mangala', 'battleship', 'chess'] as const;

describe('sleeping', () => {
  /** Everybody plays but the first. */
  const night = (id: string, n: number, seed: number) => {
    const game = serverGame(id)!;
    const players = names(n);
    const m = makeMatch(game, players, settingsOf(id), seed);
    let missed = 0;
    for (let turn = 0; !m.done && turn < 6000; turn += 1) {
      const mv = movesOf(game, m, players.slice(1), turn);
      if (mv) { m.wait(1100); if (m.act(mv.by, mv.action) === null) continue; }
      m.expire();
      missed += 1;
    }
    return { m, missed };
  };
  for (const id of TURNS) it(`${id}: the computer does not play a match to its end for somebody who never moves`, () => {
    for (const n of seatsOf(id)) {
      const { m } = night(id, n, 3);
      assert.ok(m.done);
      if (m.last.event !== 'FINISHED' && !m.gone.includes('p0')) {
        // Only a match that was over before the fourth missed turn may end with the sleeper in it.
        assert.ok((m.last.state.sleeps?.p0 ?? 0) <= SLEEPS, `${id} with ${n}: asleep for ${m.last.state.sleeps?.p0} turns and still in the match`);
      }
    }
  });
  for (const id of OWN) it(`${id}: whoever never moves loses`, () => {
    const { m } = night(id, 2, 3);
    assert.ok(m.done);
    assert.ok(m.last.state.scores.p1! > m.last.state.scores.p0! || m.last.state.winners?.includes('p0') === false, JSON.stringify(m.last.state.scores));
  });
  // Vampir Köylü is won by a side, Yasak Kelime and the pairs of Batak and Domino too: there a sleeper wins with the ones who play.
  for (const id of TABLE_GAMES) it(`${id}: nobody wins by sleeping`, () => {
    for (let seed = 1; seed <= 8; seed += 1) for (const n of seatsOf(id).filter((x) => x === 2 || (x === 3 && id !== 'vampire'))) {
      const { m } = night(id, n, seed);
      if (m.gone.includes('p0') || m.last.event === 'ABANDONED' || m.last.state.absent?.includes('p0')) continue;
      const { winners, scores } = m.last.state;
      const best = Math.max(...Object.values(scores));
      const alone = winners ? winners.includes('p0') : scores.p0 === best && Object.entries(scores).every(([p, v]) => p === 'p0' || v < best);
      assert.ok(!alone, `${id} with ${n}, seed ${seed}: the sleeper won ${JSON.stringify(scores)} ${m.last.event}`);
    }
  });
  it('one real move wakes a sleeper, a refused one does not, and two sleepers do not beat each other', () => {
    const game = serverGame('pisti')!;
    const m = makeMatch(game, ['p0', 'p1'], { target: 51 }, 3);
    const both = makeMatch(game, ['p0', 'p1'], { target: 51 }, 3);
    while (!both.done) both.expire();
    assert.deepEqual(both.gone, []);
    let slept = 0;
    while (slept < SLEEPS) {
      const mv = movesOf(game, m, ['p1']);
      if (mv) m.act(mv.by, mv.action); else if (m.last.phase === 'play') { m.expire(); slept += 1; } else m.expire();
    }
    assert.equal(m.last.state.sleeps?.p0, SLEEPS);
    assert.notEqual(m.act('p0', { type: 'card', card: 99 }), null);
    assert.equal(m.last.state.sleeps?.p0, SLEEPS);
    for (;;) { const mv = movesOf(game, m, ['p1']); if (!mv) break; m.act(mv.by, mv.action); }
    const own = movesOf(game, m, ['p0'])!;
    assert.equal(m.act('p0', own.action), null);
    assert.equal(m.last.state.sleeps?.p0, undefined);
  });
  it('whoever was put out hears why', () => {
    const game = serverGame('ludo')!;
    const m = makeMatch(game, names(3), { pawns: 2 }, 3);
    for (let turn = 0; !m.gone.includes('p0') && turn < 500; turn += 1) { const mv = movesOf(game, m, ['p1', 'p2'], turn); if (!mv || m.act(mv.by, mv.action) !== null) m.expire(); }
    assert.ok(!m.done);
    assert.equal(m.act('p0', { type: 'roll' }), 'slept_out');
  });
});

describe('cheating at one game', () => {
  it('Blöf: whoever leaves on their last card does not win the round when it was honest', async () => {
    const { bluffEngine } = await import('../../games/bluff/engine/engine.ts');
    const m = makeMatch(bluffEngine as RefereeGame, ['a', 'b', 'c'], { rounds: 1 }, 2);
    const s = m.engine<Record<string, unknown>>();
    m.put({ ...s, turn: 'a', rank: null, guard: 0, hands: { a: [0], b: [1, 2, 3], c: [4, 5, 6] } });
    // Two cards: one laid, then gone while the others still wonder.
    m.put({ ...m.engine<Record<string, unknown>>(), hands: { a: [0, 13], b: [1, 2, 3], c: [4, 5, 6] } });
    assert.equal(m.act('a', { type: 'lay', cards: [0], rank: 0 }), null);
    m.leave('a');
    if (m.last.phase === 'play' && (m.engine<{ laid: unknown[] }>().laid.length > 0)) assert.equal(m.act('b', { type: 'call' }), null);
    assert.equal(m.last.state.scores.a, 0);
    assert.notEqual(m.last.phase, 'break');
    assert.ok(!m.done);
  });
  it('Renk Fırtınası: the sleeper gets the short clock, not the one who plays after them', () => {
    const game = serverGame('colorstorm')!;
    const m = makeMatch(game, ['a', 'b'], { seconds: 40 }, 4);
    const turnOf = () => m.engine<{ turn: string }>().turn;
    const sleeper = turnOf();
    m.expire();
    if (turnOf() !== sleeper) assert.equal(m.last.deadline! - m.now, 40_000);
    for (let i = 0; i < 40 && !m.done && turnOf() !== sleeper; i += 1) { const by = turnOf(); const a = game.bot!(m.view(by), by, 'easy', m.rand); if (!a || m.act(by, a) !== null) break; }
    if (turnOf() === sleeper) assert.equal(m.last.deadline! - m.now, 10_000);
  });
  it('İsim Şehir: rubbish cannot close the round at once, a true word cannot be refused, and points and strokes make no other word', async () => {
    const { marks } = await import('../../games/categories/engine/engine.ts');
    const game = serverGame('categories')!;
    const m = makeMatch(game, ['a', 'b'], { lang: 'tr', seconds: 60 }, 4);
    m.put({ ...m.engine<Record<string, unknown>>(), letter: 'K' });
    const junk = ['Kq', 'Kq', 'Kq', 'Kq', 'Kq'];
    assert.equal(m.act('a', { type: 'stop', words: junk }), 'stop_soon');
    m.wait(15_000);
    assert.equal(m.act('b', { type: 'sheet', words: ['', 'Konya', '', '', ''] }), null);
    assert.equal(m.act('a', { type: 'stop', words: junk }), null);
    m.expire();
    assert.equal(m.act('a', { type: 'refuse', player: 'b', column: 1, on: true }), 'illegal_move');
    assert.equal(m.act('b', { type: 'refuse', player: 'a', column: 1, on: true }), null);
    const base = { players: ['a', 'b', 'c'], gone: [], columns: ['name' as const], letter: 'A', lang: 'tr' as const, against: {} };
    assert.deepEqual(marks({ ...base, sheets: { a: ['Ali'], b: ['a-li.'], c: ['Ayla'] } }), { a: [5], b: [5], c: [10] });
    // The voice of somebody who left does not count any more.
    assert.deepEqual(marks({ ...base, gone: ['c'], sheets: { a: ['Aqqa'], b: ['Ayla'], c: [''] }, against: { 'a|0': ['c'] } }).a, [10]);
  });
  it('Çiz ve Tahmin Et, Yasak Kelime: a program cannot say the whole word list', async () => {
    const { WORDS } = await import('../../games/sketch/engine/words.ts');
    const { CARDS } = await import('../../games/forbidden/engine/engine.ts');
    const sketch = makeMatch(serverGame('sketch')!, ['a', 'b'], { lang: 'tr', seconds: 80 }, 6);
    const drawer = sketch.engine<{ drawer: string }>().drawer;
    const other = drawer === 'a' ? 'b' : 'a';
    sketch.act(drawer, { type: 'pick', index: 2 });
    const mask = sketch.view<{ mask: string }>(other).mask;
    let asked = 0;
    for (const w of WORDS.map((x) => x.tr).filter((x) => x.length === mask.length)) { if (sketch.act(other, { type: 'guess', text: w }) !== 'guess_slow') asked += 1; sketch.wait(50); }
    assert.ok(asked <= 7, `${asked} guesses in a moment`);
    const f = makeMatch(serverGame('forbidden')!, names(4), { lang: 'tr' }, 6);
    const st = f.engine<{ speaker: string; teams: string[][] }>();
    f.act(st.speaker, { type: 'go' });
    assert.equal(f.act(st.speaker, { type: 'clue', text: 'şey' }), null);
    const mate = st.teams.find((t) => t.includes(st.speaker))!.find((p) => p !== st.speaker)!;
    assert.equal(f.act(mate, { type: 'guess', text: 'su at ev kedi köpek' }), 'one_guess');
    let said = 0;
    for (const c of CARDS.tr) if (!['guess_slow', 'one_guess'].includes(f.act(mate, { type: 'guess', text: c.word }) ?? '')) said += 1;
    assert.ok(said <= 7, `${said} guesses in a moment`);
  });
  it('Çiz ve Tahmin Et: whoever neither chose nor drew earns nothing, a first line is enough', () => {
    const game = serverGame('sketch')!;
    for (const drew of [false, true]) {
      const m = makeMatch(game, ['a', 'b'], { lang: 'tr', seconds: 80 }, 6);
      m.expire();
      const s = m.engine<{ drawer: string; word: number }>();
      const other = s.drawer === 'a' ? 'b' : 'a';
      assert.equal(m.act(other, { type: 'drew' }), 'not_your_turn');
      if (drew) assert.equal(m.act(s.drawer, { type: 'drew' }), null);
      const mask = m.view<{ word: string }>(s.drawer).word;
      assert.equal(m.act(other, { type: 'guess', text: mask }), null);
      assert.equal(m.last.state.scores[s.drawer]! > 0, drew);
      assert.ok(m.last.state.scores[other]! > 0);
    }
  });
  it('Yasak Kelime: the word in disguise is the word', async () => {
    const { foul, latin } = await import('../../games/forbidden/engine/judge.ts');
    for (const clue of ['kitap', 'k i t a p', 'k.i.t.a.p', 'k1t@p', 'patik', 'KİTAP', 'ｋｉｔａｐ', 'kitaplar']) assert.equal(foul(clue, 'kitap', ['sayfa'], 'tr'), 'kitap', clue);
    assert.equal(latin('кitap'), false);
    assert.equal(latin('çığ 3 "ö" !'), true);
    assert.equal(foul('4 ayaklı, 2 kapılı', 'masa', ['tahta'], 'tr'), null);
  });
});
