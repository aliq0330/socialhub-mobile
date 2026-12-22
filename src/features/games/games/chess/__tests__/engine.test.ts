import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { apply, legalMoves, startPosition, type Position } from '../engine/board.ts';
import { chessEngine, type State, type View } from '../engine/engine.ts';
import { chooseMove } from '../engine/think.ts';

const sq = (n: string) => 'abcdefgh'.indexOf(n[0]!) + (Number(n[1]) - 1) * 8;
function fen(text: string): Position {
  const [rows, turn, castle, ep] = text.split(' ');
  const board = rows!.split('/').reverse().flatMap((r) => [...r].flatMap((c) => (/\d/.test(c) ? Array.from({ length: Number(c) }, () => '.') : [c])));
  return { board, turn: turn as 'w' | 'b', castle: castle === '-' ? '' : castle!, ep: ep === '-' ? -1 : sq(ep!), half: 0 };
}
const perft = (p: Position, d: number): number => { const l = legalMoves(p); return d === 1 ? l.length : l.reduce((a, m) => a + perft(apply(p, m), d - 1), 0); };

describe('chess rules (known numbers of positions)', () => {
  it('counts the start position', () => assert.deepEqual([1, 2, 3].map((d) => perft(startPosition(), d)), [20, 400, 8902]));
  it('counts castling, pins and en passant ("Kiwipete")', () => {
    assert.deepEqual([1, 2, 3].map((d) => perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), d)), [48, 2039, 97862]);
  });
  it('counts the rook ending with the en passant pin, and promotions', () => {
    assert.deepEqual([1, 2, 3, 4].map((d) => perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), d)), [14, 191, 2812, 43238]);
    assert.deepEqual([1, 2, 3].map((d) => perft(fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -'), d)), [6, 264, 9467]);
  });
});

const fresh = (settings = {}) => {
  const m = makeMatch(chessEngine, ['a', 'b'], settings, 3);
  const { white, black } = m.view<View>('a');
  return { m, white, black, go: (p: string, from: string, to: string, promo?: string) => m.act(p, { type: 'move', from: sq(from), to: sq(to), ...(promo ? { promo } : {}) }) };
};

describe('chess match', () => {
  it('refuses wrong turns and illegal moves, ends with mate', () => {
    const { m, white, black, go } = fresh();
    assert.equal(go(black, 'e7', 'e5'), 'not_your_turn');
    assert.equal(go(white, 'e2', 'e5'), 'illegal_move');
    assert.equal(m.act(white, { type: 'move', from: 99, to: 1 }), 'invalid_action');
    for (const [p, f, t] of [[white, 'f2', 'f3'], [black, 'e7', 'e5'], [white, 'g2', 'g4'], [black, 'd8', 'h4']] as const) assert.equal(go(p, f, t), null);
    assert.ok(m.done);
    const v = m.view<View>(null);
    assert.equal(v.ending, 'mate');
    assert.equal(v.winner, black);
    assert.equal(v.log.at(-1)!.text, 'Qh4#');
    assert.deepEqual(m.last.state.scores, { [white]: 0, [black]: 2 });
  });
  it('runs the clock of the side to move and gives the bonus back', () => {
    const { m, white, black, go } = fresh({ minutes: 3, bonus: 3 });
    m.wait(10_000);
    go(white, 'e2', 'e4');
    assert.equal(m.view<View>(null).clock[white], 180_000 - 10_000 + 3_000);
    m.expire();
    assert.equal(m.view<View>(null).ending, 'time');
    assert.equal(m.view<View>(null).winner, white);
    assert.equal(m.view<View>(null).clock[black], 0);
  });
  it('knows the draws: repetition, agreement, stalemate, bare kings, time against a bare king', () => {
    const a = fresh();
    for (let i = 0; i < 2; i += 1) { a.go(a.white, 'g1', 'f3'); a.go(a.black, 'g8', 'f6'); a.go(a.white, 'f3', 'g1'); a.go(a.black, 'f6', 'g8'); }
    assert.equal(a.m.view<View>(null).ending, 'repetition');
    const b = fresh();
    assert.equal(b.m.act(b.white, { type: 'offer' }), null);
    assert.equal(b.m.act(b.white, { type: 'offer' }), 'too_soon');
    assert.equal(b.m.act(b.black, { type: 'offer' }), null);
    assert.equal(b.m.view<View>(null).ending, 'agreed');
    assert.deepEqual(Object.values(b.m.last.state.scores), [1, 1]);
    const at = (text: string) => { const x = fresh(); x.m.put({ ...x.m.engine<State>(), pos: fen(text) }); return x; };
    const c = at('7k/8/5KQ1/8/8/8/8/8 w - -');
    assert.equal(c.go(c.white, 'g6', 'f7'), null);
    assert.equal(c.m.view<View>(null).ending, 'stalemate');
    const d = at('7k/8/8/8/8/8/1n6/K7 w - -');
    d.go(d.white, 'a1', 'b2');
    assert.equal(d.m.view<View>(null).ending, 'material');
    const e = at('7k/8/8/8/8/8/1Q6/K7 w - -');
    e.m.expire();
    assert.equal(e.m.view<View>(null).ending, 'material');
  });
  it('promotes, takes en passant and castles', () => {
    const x = fresh();
    x.m.put({ ...x.m.engine<State>(), pos: fen('4k3/P7/8/8/8/8/8/4K2R w K -') });
    assert.equal(x.go(x.white, 'a7', 'a8'), 'illegal_move');
    assert.equal(x.go(x.white, 'a7', 'a8', 'n'), null);
    assert.equal(x.m.view<View>(null).log[0]!.text, 'a8=N');
    x.go(x.black, 'e8', 'e7');
    x.go(x.white, 'e1', 'g1');
    assert.equal(x.m.view<View>(null).pos.board[sq('f1')], 'R');
    const y = fresh();
    y.m.put({ ...y.m.engine<State>(), pos: fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6') });
    y.go(y.white, 'e5', 'd6');
    assert.equal(y.m.view<View>(null).log[0]!.taken, sq('d5'));
    assert.equal(y.m.view<View>(null).pos.board[sq('d5')], '.');
  });
  it('leaving or resigning gives the game to the rival', () => {
    const x = fresh();
    x.m.act(x.black, { type: 'resign' });
    assert.equal(x.m.view<View>(null).winner, x.white);
    const y = fresh();
    y.m.leave(y.white);
    assert.equal(y.m.view<View>(null).winner, y.black);
  });
});

describe('chess computer', () => {
  it('takes a mate in one and does not hang on a phone budget', () => {
    const p = fen('6k1/5ppp/8/8/8/8/8/R5K1 w - -');
    assert.deepEqual(chooseMove(p, 'hard', () => 0.5), { from: sq('a1'), to: sq('a8') });
    const t = performance.now();
    chooseMove(fen('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ -'), 'hard', () => 0.5);
    assert.ok(performance.now() - t < 1500);
  });
  it('plays whole legal games, and the hard level beats the easy one', () => {
    let hard = 0;
    for (const seed of [1, 2]) {
      const m = makeMatch(chessEngine, ['a', 'b'], { minutes: 20 }, seed);
      playOut(chessEngine, m, ['a', 'b'], ['hard', 'easy'], 400);
      hard += m.view<View>(null).winner === 'a' ? 1 : 0;
    }
    assert.equal(hard, 2);
  });
});
