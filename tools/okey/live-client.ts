import { botAction } from '../../src/features/games/games/okey/engine/bots.ts';
import { seededRng } from '../../src/features/games/games/okey/engine/tiles.ts';
import type { ServerMsg, StateMsg } from '../../src/features/games/games/okey/room/protocol.ts';

/**
 * One independent Okey client process for tools/okey/live-match.mjs: its own WebSocket, only the public protocol, and its own
 * decisions made from its own PlayerView (medium bot logic). Optional misbehaviour: drop the socket once and come back.
 * Usage: node live-client.ts <ws-url> <name> <json options>   options: { game, dropAfterMoves, offlineMs, quitAfterMoves, token, stake }
 */
const [url = '', name = 'P', optsText = '{}'] = process.argv.slice(2);
const opts = JSON.parse(optsText) as { game: unknown; dropAfterMoves?: number; offlineMs?: number; quitAfterMoves?: number; rooms?: string; /** Session token and chip table, for a server that has a bank. */ token?: string; stake?: number };
const rng = seededRng(Math.floor(Math.random() * 1e9));

const report = { name, seat: -1, moves: 0, errors: [] as string[], leaks: 0, drops: 0, sawBotOnMySeat: false, backToHuman: false, botSeatsSeen: [] as number[], humanAgainSeats: [] as number[], finalScores: null as number[] | null, hands: 0, sawOthersDiscards: 0, events: 0, closed: '' as string, version: 0, gameOver: false };
let ws: WebSocket;
let handled = -1;
let myMoves = 0;
let dropping = false;
let dropped = false;
let aid = 0;
let done = false;
let wantTable = false;

function send(m: unknown): void { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }

function connect(first: boolean): void {
  wantTable = first;
  ws = new WebSocket(url);
  ws.onopen = () => { send({ t: 'hello', v: 1, token: opts.token ?? null, name }); };
  ws.onmessage = (ev) => onMessage(JSON.parse(String(ev.data)) as ServerMsg);
  ws.onclose = () => { if (!done && !dropping) { report.closed = 'server closed the socket'; finish(); } };
  ws.onerror = () => undefined;
}

function onMessage(m: ServerMsg): void {
  if (m.t === 'err') { report.errors.push(m.code); return; }
  if (m.t === 'closed') { report.closed = m.reason; return; }
  // the server checks the sign-in first: only after its welcome does it hear anything else
  if (m.t === 'welcome' && wantTable && !m.resume) send({ t: 'quick', game: opts.game, ...(opts.stake ? { stake: opts.stake } : {}) });
  if (m.t !== 'state') return;
  const s: StateMsg = m;
  report.events += s.events.length;
  if (!s.view) return;
  const v = s.view;
  report.seat = v.seat;
  report.version = v.version;
  // a view must hold no other seat's tiles: counts only, no draw pile, no `hands` while a hand is running
  const text = JSON.stringify(s);
  if (/"pile":/.test(text) || (v.status === 'playing' && /"hands":\[\[/.test(JSON.stringify({ ...v, history: [], over: null })))) report.leaks += 1;
  for (const e of s.events) if (e.e === 'discard' && e.seat !== v.seat) report.sawOthersDiscards += 1;
  const mine = s.room.seats[v.seat];
  for (const seat of s.room.seats) {
    if (seat.seat === v.seat || !seat.occupied) continue;
    if (seat.controller === 'bot' && !seat.isBot && !report.botSeatsSeen.includes(seat.seat)) report.botSeatsSeen.push(seat.seat);
    if (seat.controller === 'human' && report.botSeatsSeen.includes(seat.seat) && !report.humanAgainSeats.includes(seat.seat)) report.humanAgainSeats.push(seat.seat);
  }
  if (mine && mine.controller === 'bot') report.sawBotOnMySeat = true;
  if (mine && mine.controller === 'human' && report.sawBotOnMySeat) report.backToHuman = true;
  report.hands = v.history.length;
  if (v.status === 'gameOver') { report.gameOver = true; report.finalScores = v.scores; finish(); return; }
  if (v.status !== 'playing' || v.turn !== v.seat || !mine || mine.controller !== 'human') return;
  if (v.version === handled) return;
  handled = v.version;
  if (opts.quitAfterMoves !== undefined && myMoves >= opts.quitAfterMoves) { done = true; report.closed = 'quit'; ws.close(); setTimeout(() => finish(true), 50); return; }
  if (opts.dropAfterMoves !== undefined && !dropped && myMoves >= opts.dropAfterMoves) {
    dropped = true; dropping = true; report.drops += 1;
    ws.close();
    setTimeout(() => { dropping = false; connect(false); }, opts.offlineMs ?? 1000);
    return;
  }
  const action = botAction(v, 'medium', rng);
  myMoves += 1; report.moves += 1;
  send({ t: 'move', aid: `${name}-${++aid}`, action });
}

function finish(quit = false): void {
  if (done && !quit) return;
  done = true;
  console.log(`REPORT ${JSON.stringify(report)}`);
  try { ws.close(); } catch { /* closed */ }
  setTimeout(() => process.exit(0), 100);
}

connect(true);
setTimeout(() => { report.closed = report.closed || 'client timeout'; finish(); }, 150_000);
