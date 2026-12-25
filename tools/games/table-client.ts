import { serverGame } from '../../src/features/games/games/serverGames.ts';
import { TableLink } from '../../src/features/games/table/link.ts';
import type { RefAction } from '../../src/features/games/referee/types.ts';

/**
 * One independent player for tools/games/table-live.mjs: its own process, its own line, only what its own phone is told, the app's own TableLink, and
 * the computer's advice instead of a person. Usage: node table-client.ts '<json options>'
 */
interface Options {
  me: string; token: string; room: string; game: string; table: string; api: string;
  /** Loses the line after so many moves, for so long; `out` leaves the room for good; `old`: an app without the table line. */
  dropAfter?: number; offlineMs?: number; outAfter?: number; old?: boolean; stopAfter?: number; pause?: number;
}
const o = JSON.parse(process.argv[2] ?? '{}') as Options;
const engine = serverGame(o.game)!;
const report = { me: o.me, moves: 0, byReferee: 0, refused: [] as string[], cpuSeen: [] as string[], cpuGone: [] as string[], versions: 0, backwards: 0, leaks: 0, picturesAfterDrop: 0, status: '', results: null as unknown, ms: 0, lines: 0 };
const started = Date.now();
let link: TableLink | null = null;
let finished = false;
let last = -1;
let offline = false;
let dropped = false;
let busy = false;
let refereed = o.old === true;

const call = async (path: string, body: unknown) => {
  const r = await fetch(`${o.api}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${o.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as Record<string, never> };
};
const state = async () => (await call('/rest/v1/rpc/game_state', { room: o.room })).body as unknown as { room: { status: string }; session: { version: number; phase: string; deadline: string | null; view: unknown; active: string[] }; results: unknown[] };

async function end(): Promise<void> {
  if (finished) return;
  for (let i = 0; i < 40; i += 1) {
    const s = await state();
    if (s.room.status !== 'in_progress') {
      finished = true;
      report.results = s.results;
      report.status = s.room.status;
      report.ms = Date.now() - started;
      console.log(`REPORT ${JSON.stringify(report)}`);
      process.exit(0);
    }
    if (refereed) return;
    await new Promise((r) => setTimeout(r, 500));
  }
}
/** Hidden things must never be in a picture. */
const leaks = (view: unknown): boolean => { const v = view as { hands?: unknown; stock?: unknown; deck?: unknown; mine?: unknown }; return Array.isArray(v.stock) || Array.isArray(v.deck) || (typeof v.hands === 'object' && !Array.isArray(v.hands) && v.hands !== null); };

async function play(view: unknown): Promise<void> {
  if (busy || finished || offline) return;
  const a = engine.bot!(view, o.me, 'medium', Math.random) as RefAction | null;
  if (!a) return;
  busy = true;
  if (o.pause) await new Promise((r) => setTimeout(r, o.pause));
  const id = crypto.randomUUID();
  let error: string | null = null;
  if (link && !refereed) {
    const r = await link.act(id, a);
    if (r.by === 'table') error = r.error; else refereed = true;
  }
  if (refereed) {
    const r = await call('/functions/v1/game-referee', { room: o.room, action_id: id, action: a });
    error = r.status === 200 ? (r.body as unknown as { error: string | null }).error : `http_${r.status}`;
    report.byReferee += 1;
  }
  if (error === null) report.moves += 1; else report.refused.push(error);
  busy = false;
  if (o.stopAfter && report.moves >= o.stopAfter) { console.log(`REPORT ${JSON.stringify(report)}`); process.exit(0); }
  if (o.outAfter && report.moves >= o.outAfter) {
    await call('/rest/v1/rpc/game_leave_room', { room: o.room });
    link?.close();
    report.status = 'left';
    console.log(`REPORT ${JSON.stringify(report)}`);
    setTimeout(() => process.exit(0), 300);
    finished = true;
    return;
  }
  if (o.dropAfter && !dropped && report.moves >= o.dropAfter) {
    dropped = true;
    offline = true;
    link?.close();
    link = null;
    setTimeout(() => { offline = false; open(); }, o.offlineMs);
    return;
  }
  // Refused (too early): the next look comes by itself, a little later.
  if (error === null && !refereed && link?.picture) void play(link.picture.view);
}

function open(): void {
  report.lines += 1;
  link = new TableLink({
    url: o.table, room: o.room, token: async () => o.token,
    changed: () => {
      const l = link;
      if (!l) return;
      if (l.status === 'over') return void end();
      if (l.status === 'off') { refereed = true; return; }
      const p = l.picture;
      if (!p || l.status !== 'on') return;
      report.versions += 1;
      if (dropped) report.picturesAfterDrop += 1;
      if (p.version < last) report.backwards += 1;
      last = p.version;
      if (leaks(p.view)) report.leaks += 1;
      for (const c of p.cpu) if (!report.cpuSeen.includes(c)) report.cpuSeen.push(c);
      for (const c of report.cpuSeen) if (!p.cpu.includes(c) && p.active.includes(c) && !report.cpuGone.includes(c)) report.cpuGone.push(c);
      void play(p.view);
    },
  });
}
if (!o.old) open();
// What the app does when the referee function judges: looks at the room, ticks when time is up, moves when it is asked.
setInterval(() => {
  if (!refereed || finished || busy) return;
  void (async () => {
    let s = await state();
    if (s.room.status !== 'in_progress') return end();
    if (s.session.deadline && Date.parse(s.session.deadline) <= Date.now()) { await call('/functions/v1/game-referee', { room: o.room }); s = await state(); }
    if (s.room.status === 'in_progress' && s.session.phase !== 'setup') await play(s.session.view);
  })().catch(() => undefined);
}, 150);
// The app looks at the room when somebody leaves; here simply every two seconds.
setInterval(() => { if (link?.status === 'on') void state().then((s) => { if (link?.picture && link.picture.active.some((p) => !s.session.active.includes(p))) link.look(); }).catch(() => undefined); }, 2000);
// Games in which something can be done without being asked again (Renk Fırtınası).
setInterval(() => { if (!refereed && link?.status === 'on' && link.picture) void play(link.picture.view); }, 400);
setTimeout(() => { report.status = 'timeout'; console.log(`REPORT ${JSON.stringify(report)}`); process.exit(0); }, 400_000);
