import { referee, type CommittedStep, type StoredMatch } from '../../referee/core.ts';
import { seeded } from '../../referee/__tests__/support.ts';
import { TABLE_ENGINES, tableEngine, tableWeight } from '../../games/tables.ts';
import { TableHub, type PutMode, type SavedMatch, type TableBank, type TableLine } from '../hub.ts';
import type { FromTable, TablePicture } from '../wire.ts';

export { TABLE_ENGINES };
export const ROOM = '11111111-1111-4111-8111-111111111111';
export const id = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;

/** A pretend database with one match, and a clock that only moves when told. */
export function makeTable(game: string, players: string[], settings: Record<string, string | number> = {}, seed = 1) {
  const engine = tableEngine(game)!;
  const rand = seeded(seed);
  const t = { now: 1_800_000_000_000 };
  const db = {
    judge: null as null | 'table' | 'free' | 'referee', live: true, version: 1, puts: [] as { mode: PutMode; step: CommittedStep; present: string[]; version: number }[], opens: 0, whos: 0, down: false,
    members: Object.fromEntries(players.map((p) => [p, 'player'])) as Record<string, string>,
    row: { players, active: [...players], phase: 'setup', round: 0, deadline: t.now, state: { settings } } as StoredMatch,
  };
  const bank: TableBank = {
    open: async () => {
      db.opens += 1;
      if (db.down) throw new Error('down');
      if (!db.live || db.judge === 'referee') return null;
      db.judge = 'table';
      return { match: { session: 's', room: ROOM, game, version: db.version, members: { ...db.members }, ...(JSON.parse(JSON.stringify(db.row)) as StoredMatch) } };
    },
    who: async () => { db.whos += 1; if (db.down) throw new Error('down'); return { live: db.live && db.judge === 'table', active: [...db.row.active], members: { ...db.members } }; },
    put: async (_s, mode, version, step, present) => {
      if (db.down) throw new Error('down');
      if (!db.live || db.judge !== 'table') return false;
      const copy = JSON.parse(JSON.stringify(step)) as CommittedStep;
      db.puts.push({ mode, step: copy, present, version });
      db.judge = mode === 'free' ? 'free' : 'referee';
      if (mode === 'end') db.live = false;
      const { views: _, ...state } = copy.state;
      db.row = { ...db.row, phase: copy.phase, round: copy.round, deadline: copy.deadline, state };
      db.version = version + 1;
      return true;
    },
  };
  const saved = new Map<string, SavedMatch | null>();
  const errors: unknown[] = [];
  const make = () => new TableHub({ games: tableEngine, weight: tableWeight, bank, now: () => t.now, rand, save: (k, m) => saved.set(k, m && (JSON.parse(JSON.stringify(m)) as SavedMatch)), log: (w, e) => { if (!db.down) errors.push([w, e]); }, most: 3 });
  const box = { hub: make() };
  const settle = () => new Promise<void>((r) => setImmediate(r));

  async function sit(user: string) {
    const got: FromTable[] = [];
    const p = { user, got, closed: null as number | null, line: null as unknown as TableLine, get pic() { return got.filter((x): x is TablePicture => x.t === 'pic').at(-1)!; }, get last() { return got.at(-1); } };
    p.line = await box.hub.join({ send: (x) => { if (x !== 'pong') got.push(JSON.parse(x) as FromTable); }, close: (c) => { p.closed = c; } }, user, ROOM, 't1');
    return p;
  }
  /** Lets time pass in steps, doing what is due at each. */
  async function pass(ms: number, step = 100): Promise<void> {
    const end = t.now + ms;
    while (t.now < end) {
      t.now = Math.min(end, Math.max(t.now + step, 0));
      const due = box.hub.next();
      if (due !== null && due <= t.now) box.hub.tick();
      await settle();
    }
  }
  let n = 0;
  const act = (p: Awaited<ReturnType<typeof sit>>, action: unknown, actionId = id((n += 1))) => {
    box.hub.message(p.line, JSON.stringify({ t: 'act', id: actionId, a: action }));
    return (p.got.filter((x) => x.t === 'ack').at(-1) as { id: string; e: string | null } | undefined) ?? null;
  };
  return { engine, rand, t, db, box, make, saved, errors, sit, pass, act, settle, judge: (move: Parameters<typeof referee>[2]) => referee(engine, db.row, move, { now: t.now, rand }) };
}
