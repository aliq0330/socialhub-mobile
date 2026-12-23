import assert from 'node:assert/strict';
import test from 'node:test';

import { playOut, seeded } from '../../../referee/playout.ts';
import { apply, legalMoves, startBoard, type Board, type Rules, type Side } from '../engine/board.ts';
import { checkersEngine, type State } from '../engine/engine.ts';

const at = (s: string): number => (Number(s[1]) - 1) * 8 + 'abcdefgh'.indexOf(s[0]!);
const board = (men: Record<string, string>): string[] => { const b = Array.from({ length: 64 }, () => '.'); for (const [q, c] of Object.entries(men)) b[at(q)] = c; return b; };

test('the start: sixteen men each on two rows, or twelve on the dark squares', () => {
  const t = startBoard('turkish');
  assert.equal(t.filter((c) => c === 'w').length, 16);
  assert.equal(t.slice(0, 8).join(''), '........');
  const d = startBoard('diagonal');
  assert.equal(d.filter((c) => c === 'b').length, 12);
  assert.equal(d[0], 'w');
  assert.equal(legalMoves(d, 'w', 'diagonal').length, 7);
  // Eight men of the front row go on; nobody can go sideways in a full row.
  assert.equal(legalMoves(t, 'w', 'turkish').length, 8);
});

function perft(b: Board, turn: Side, rules: Rules, depth: number): number {
  const moves = legalMoves(b, turn, rules);
  if (depth === 1) return moves.length;
  return moves.reduce((a, m) => a + perft(apply(b, m), turn === 'w' ? 'b' : 'w', rules, depth - 1), 0);
}
test('turkish rules: the number of positions', () => {
  // Depth 7 gives 10,782,382, the number the Dama engine `kish` published (docs.rs/crate/kish, PERFORMANCE.md); four seconds, so not in every run.
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => perft(startBoard('turkish'), 'w', 'turkish', d)), [8, 64, 708, 7538, 85090]);
});

/** The diagonal rules once more, written the slow way, as a second opinion. */
function plain(b: Board, turn: Side): Set<string> {
  const mine = turn === 'w' ? 'wW' : 'bB';
  const foes = turn === 'w' ? 'bB' : 'wW';
  const in8 = (r: number, f: number) => r >= 0 && r < 8 && f >= 0 && f < 8;
  const found: { n: number; text: string }[] = [];
  const jump = (from: number, r: number, f: number, king: boolean, path: number[], gone: number[]) => {
    for (const dr of [1, -1]) for (const df of [1, -1]) {
      for (let k = 1; k < 8 && in8(r + dr * k, f + df * k); k += 1) {
        const q = (r + dr * k) * 8 + f + df * k;
        if (b[q] === '.' || q === from) { if (king) continue; break; }
        if (!foes.includes(b[q]!) || gone.includes(q)) break;
        for (let j = k + 1; j < 8 && in8(r + dr * j, f + df * j); j += 1) {
          const to = (r + dr * j) * 8 + f + df * j;
          if (b[to] !== '.' && to !== from) break;
          found.push({ n: gone.length + 1, text: `${from}:${[...path, to].join()}` });
          jump(from, r + dr * j, f + df * j, king, [...path, to], [...gone, q]);
          if (!king) break;
        }
        break;
      }
    }
  };
  b.forEach((c, i) => { if (mine.includes(c)) jump(i, i >> 3, i & 7, c < 'a', [], []); });
  if (found.length > 0) { const most = Math.max(...found.map((x) => x.n)); return new Set(found.filter((x) => x.n === most).map((x) => x.text)); }
  const out = new Set<string>();
  b.forEach((c, i) => {
    if (!mine.includes(c)) return;
    for (const dr of c < 'a' ? [1, -1] : [turn === 'w' ? 1 : -1]) for (const df of [1, -1]) {
      for (let k = 1; k < (c < 'a' ? 8 : 2) && in8((i >> 3) + dr * k, (i & 7) + df * k); k += 1) {
        const q = ((i >> 3) + dr * k) * 8 + (i & 7) + df * k;
        if (b[q] !== '.') break;
        out.add(`${i}:${q}`);
      }
    }
  });
  return out;
}
test('diagonal rules: two ways of finding the moves agree, through whole random games', () => {
  const rand = seeded(7);
  for (let game = 0; game < 40; game += 1) {
    let b: Board = startBoard('diagonal');
    let turn: Side = 'w';
    for (let ply = 0; ply < 120; ply += 1) {
      const moves = legalMoves(b, turn, 'diagonal');
      assert.deepEqual(new Set(moves.map((m) => `${m.from}:${m.path.join()}`)), plain(b, turn), b.join(''));
      if (moves.length === 0) break;
      b = apply(b, moves[Math.floor(rand() * moves.length)]!);
      turn = turn === 'w' ? 'b' : 'w';
    }
  }
});

test('one piece each is a draw', () => {
  const ctx = { now: 0, rand: () => 0.9 };
  const s = checkersEngine.init(['a', 'b'], {}, ctx).state;
  const end = checkersEngine.act({ ...s, board: board({ a1: 'W', c1: 'b', h8: 'b' }) }, 'a', { type: 'move', from: at('a1'), path: legalMoves(board({ a1: 'W', c1: 'b', h8: 'b' }), 'w', 'turkish')[0]!.path }, ctx);
  assert.equal(end.state.ending, 'kings');
  assert.equal(end.state.winner, null);
});

test('turkish: a man goes on or sideways, never back, and takes the same way', () => {
  const b = board({ d4: 'w', a8: 'b' });
  assert.deepEqual(legalMoves(b, 'w', 'turkish').map((m) => m.path[0]).sort((x, y) => x! - y!), [at('c4'), at('e4'), at('d5')]);
  const c = board({ d4: 'w', d5: 'b', d3: 'b' });
  assert.deepEqual(legalMoves(c, 'w', 'turkish').map((m) => [m.path, m.takes]), [[[at('d6')], [at('d5')]]]);
});

test('the capture with the most men has to be played', () => {
  const b = board({ d4: 'w', d5: 'b', c4: 'b', c7: 'b', h1: 'w' });
  // Over d5 to d6 only one man; nothing else reaches two.
  assert.equal(legalMoves(b, 'w', 'turkish').every((m) => m.takes.length === 1), true);
  b[at('c6')] = 'b';
  const two = legalMoves(b, 'w', 'turkish');
  assert.deepEqual(two.map((m) => m.path), [[at('d6'), at('b6')]]);
});

test('turkish: taken men leave at once and open the way, and a king never turns right round', () => {
  // d1 takes d3, lands on d4 (d5 is the next man), goes on over d5: straight on is allowed.
  const b = board({ d1: 'W', d3: 'b', d5: 'b', a8: 'b' });
  const moves = legalMoves(b, 'w', 'turkish');
  assert.equal(moves.every((m) => m.takes.length === 2), true);
  assert.equal(moves.some((m) => m.path[0] === at('d4')), true);
  // Behind it stands another man on d-file below: it may not turn back for it.
  const c = board({ d4: 'W', d6: 'b', d2: 'b' });
  assert.equal(Math.max(...legalMoves(c, 'w', 'turkish').map((m) => m.takes.length)), 1);
});

test('a man that ends on the last row becomes a king', () => {
  const b = board({ a7: 'w', h8: 'b' });
  const m = legalMoves(b, 'w', 'turkish').find((x) => x.path[0] === at('a8'))!;
  assert.equal(apply(b, m)[at('a8')], 'W');
});

test('whole matches end, under both rules, and nobody waits long for the computer', () => {
  for (const rules of ['turkish', 'diagonal']) {
    for (let seed = 1; seed <= 6; seed += 1) {
      const { last, slowest } = playOut(checkersEngine, ['a', 'b'], { rules, seconds: 30 }, seed, { levels: ['easy', 'medium'] });
      const s = last.state as State;
      assert.ok(s.ending, 'has an end');
      assert.ok(slowest < 900, `${slowest} ms`);
    }
  }
});

test('the hard computer beats the easy one', () => {
  let won = 0;
  for (let seed = 1; seed <= 4; seed += 1) if ((playOut(checkersEngine, ['e', 'h'], { rules: 'turkish' }, seed, { levels: ['easy', 'hard'] }).last.state as State).winner === 'h') won += 1;
  assert.ok(won >= 3, String(won));
});

test('sleeping: the computer moves for them three times, then they have lost', () => {
  const ctx = { now: 0, rand: () => 0.4 };
  let s = checkersEngine.init(['a', 'b'], {}, ctx);
  for (let i = 0; i < 6; i += 1) s = checkersEngine.timeout(s.state, ctx);
  assert.equal(s.done, false);
  s = checkersEngine.timeout(s.state, ctx);
  assert.equal(s.state.ending, 'asleep');
  assert.ok(s.state.winner);
});

test('nobody moves for the other one, and made-up moves are refused', () => {
  const ctx = { now: 0, rand: () => 0.9 };
  const s = checkersEngine.init(['a', 'b'], {}, ctx);
  assert.throws(() => checkersEngine.act(s.state, 'b', { type: 'move', from: 48, path: [40] }, ctx), /not_your_turn/);
  for (const bad of [{ type: 'move', from: 16, path: [32] }, { type: 'move', from: 16 }, { type: 'move', from: 'x', path: 'y' }, { type: 'move', from: 48, path: [40] }]) assert.throws(() => checkersEngine.act(s.state, 'a', bad, ctx), /illegal_move/);
  assert.equal(checkersEngine.act(s.state, 'a', { type: 'move', from: 16, path: [24] }, ctx).state.board[24], 'w');
});
