/**
 * One independent NIGHTFALL test client: its own process, its own WebSocket to a real server, only the public protocol. It joins a
 * quick match, readies up, buys, walks the map, fights what the server shows it, plants and defuses. It also runs the same prediction
 * code as the app and reports how often the server corrected it.
 *
 *   node tools/nightfall/live-client.ts ws://localhost:8787/ws "Name" [size] [reconnectAfterSeconds]
 *
 * NF_ROOM and NF_TOKEN: the match of a game room (`ws://…/arena`), entered with a login like the app does; NF_LEAVE=<seconds> goes for good after that.
 *
 * Prints one line `RESULT {json}` at the end. Test tooling only: the game itself has no computer players.
 */
import { MAP_IDS, isMapId, mapById } from '../../src/features/games/games/nightfall/engine/map.ts';
import { lineOfSight } from '../../src/features/games/games/nightfall/engine/combat.ts';
import { BTN, DT, eyeHeight } from '../../src/features/games/games/nightfall/engine/movement.ts';
import { Predictor } from '../../src/features/games/games/nightfall/engine/netclient.ts';
import type { CmdWithTime, RosterEntry, ServerMsg, Snapshot } from '../../src/features/games/games/nightfall/engine/protocol.ts';
import { PF, PROTOCOL_VERSION, SLOT, encodeCmd, wireRound } from '../../src/features/games/games/nightfall/engine/protocol.ts';
import type { WeaponId } from '../../src/features/games/games/nightfall/engine/weapons.ts';
import { WEAPONS, isWeaponId, recoilOffset } from '../../src/features/games/games/nightfall/engine/weapons.ts';
import { buildNav, nearestNode, path } from './nav.ts';
import type { NavNode } from './nav.ts';

const DEBUG = process.env.NF_DEBUG === '1';
const [url = 'ws://localhost:8787/ws', name = 'Tester', sizeArg = '4', reconnectArg = '0'] = process.argv.slice(2);
const SIZE = Number(sizeArg);
const RECONNECT_AFTER = Number(reconnectArg);
const NF_ROOM = process.env.NF_ROOM;
const NF_TOKEN = process.env.NF_TOKEN ?? '';

/** The map asked for; the server's word (`match`) must be the same one. */
const want = isMapId(process.env.NF_MAP) ? process.env.NF_MAP : 'industrial';
const MAP = mapById(want);
const { nodes, boxes } = buildNav(MAP);

const stats = {
  name,
  id: 0,
  team: '' as string,
  snapshots: 0,
  snapshotGaps: [] as number[],
  maxGapMs: 0,
  events: {} as Record<string, number>,
  kills: 0,
  deaths: 0,
  shots: 0,
  hitsGiven: 0,
  damageTaken: 0,
  buys: 0,
  buyFails: 0,
  corrections: 0,
  maxCorrection: 0,
  maxPending: 0,
  reconnects: 0,
  reconnectOk: false,
  over: null as null | { win: string | null; sa: number; sd: number },
  errors: [] as string[],
  bytes: 0,
  rounds: 0,
  plants: 0,
  defuses: 0,
  explosions: 0,
  started: Date.now(),
  matchStart: 0,
  pingMs: 0,
};

let ws: WebSocket;
let rejoin: string | null = null;
let myId = 0;
/** The room the Cloudflare server sent me to. */
let room: string | null = null;
let roster: RosterEntry[] = [];
let snap: Snapshot | null = null;
let lastSnapAt = 0;
let seq = 0;
const pred = new Predictor();
let yaw = 0;
let pitch = 0;
let route: number[] = [];
let routeGoal = -1;
let routeAt = 0;
let lastProgress = { x: 0, z: 0, t: 0 };
let boughtRound = -1;
let loop: ReturnType<typeof setInterval> | null = null;
let ready = false;
let reconnecting = false;
let done = false;
let burst = 0;
let sentCmds = 0;
let clockStart = 0;

function send(msg: object): void {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function connect(): void {
  ws = NF_ROOM ? new WebSocket(`${url}?room=${NF_ROOM}`, ['sh1', NF_TOKEN]) : new WebSocket(room ? `${url}?room=${room}` : url);
  ws.onopen = () => send({ t: 'hello', v: PROTOCOL_VERSION, name, token: null, rejoin, maps: MAP_IDS });
  ws.onmessage = (ev) => {
    const raw = String(ev.data);
    stats.bytes += raw.length;
    onMessage(JSON.parse(raw) as ServerMsg);
  };
  const mine = ws;
  ws.onclose = () => {
    if (mine === ws && !reconnecting && !done) finish('socket closed');
  };
  ws.onerror = () => stats.errors.push('socket error');
}

function myTeam(): string {
  return roster.find((r) => r.id === myId)?.team ?? '';
}

function onMessage(m: ServerMsg): void {
  switch (m.t) {
    case 'welcome':
      rejoin = m.rejoin;
      if (m.id === 0 && NF_ROOM) return;
      if (m.id === 0) send(room ? { t: 'join', code: room } : { t: 'quick', size: SIZE, map: want });
      else {
        if (reconnecting) {
          stats.reconnectOk = m.id === myId;
          reconnecting = false;
        }
        myId = m.id;
        stats.id = m.id;
      }
      return;
    case 'go':
      room = m.code;
      connect();
      return;
    case 'lobby':
      if ((m.room.phase === 'lobby' || m.room.phase === 'countdown') && !ready && !stats.over) {
        ready = true;
        send({ t: 'ready', on: true });
      }
      return;
    case 'match':
      myId = m.you;
      roster = m.roster;
      stats.team = myTeam();
      (stats as unknown as { mode?: string; roster: [string, string, boolean][] }).mode = m.mode;
      if (!stats.matchStart) stats.matchStart = Date.now();
      if (!loop) {
        // Commands are paced on a clock (exactly 30 per second on average), not on the timer, which drifts.
        clockStart = performance.now();
        sentCmds = 0;
        loop = setInterval(pump, 5);
      }
      return;
    case 'roster':
      roster = m.roster;
      stats.team = myTeam();
      return;
    case 'ping':
      send({ t: 'pong', s: m.s });
      return;
    case 'err':
      stats.errors.push(`err ${m.code}`);
      return;
    case 'over':
      stats.over = { win: m.win, sa: m.sa, sd: m.sd };
      setTimeout(() => finish('over'), 1500);
      return;
    case 's':
      onSnapshot(m);
      return;
    default:
      return;
  }
}

function weaponSpeed(s: Snapshot): number {
  const inv = s.me.inv;
  const id = s.me.slot === SLOT.PRIMARY ? inv[0] : s.me.slot === SLOT.SECONDARY ? inv[3] : s.me.slot === SLOT.KNIFE ? 'knife' : '';
  return isWeaponId(id) ? WEAPONS[id].speed : 1;
}

function frozen(s: Snapshot): boolean {
  return s.r.ph === 'buy' || s.r.ph === 'half' || s.me.act !== null;
}

function onSnapshot(s: Snapshot): void {
  const now = Date.now();
  if (lastSnapAt) {
    const gap = now - lastSnapAt;
    stats.maxGapMs = Math.max(stats.maxGapMs, gap);
    if (stats.snapshotGaps.length < 5000) stats.snapshotGaps.push(gap);
  }
  lastSnapAt = now;
  stats.snapshots++;
  const first = snap === null;
  const prevRound = snap?.r.n ?? 0;
  snap = s;
  if (first || s.r.n !== prevRound) {
    pred.reset(s.me.mv[0], s.me.mv[1], s.me.mv[2], yaw);
    route = [];
  }
  const before = pred.corrections;
  pred.reconcile(s.a, s.me, boxes, { weaponSpeed: weaponSpeed(s), frozen: frozen(s) });
  if (DEBUG && pred.corrections > before && pred.corrections % 20 === 1) {
    const m = s.me.mv;
    console.error(`[${name}] correction ${Math.hypot(pred.smooth.x, pred.smooth.y, pred.smooth.z).toFixed(3)} ph=${s.r.ph} pos=${m[0]},${m[1]},${m[2]} v=${m[3]},${m[4]},${m[5]} g=${m[6]} pend=${pred.pendingCount()} act=${JSON.stringify(s.me.act)} alive=${s.me.alive} slot=${s.me.slot}`);
  }
  const err = Math.hypot(pred.smooth.x, pred.smooth.y, pred.smooth.z);
  stats.maxCorrection = Math.max(stats.maxCorrection, err);
  stats.corrections = pred.corrections;
  pred.smooth.x = pred.smooth.y = pred.smooth.z = 0;
  stats.maxPending = Math.max(stats.maxPending, pred.pendingCount());
  for (const e of s.e) {
    stats.events[e.k] = (stats.events[e.k] ?? 0) + 1;
    if (e.k === 'kill' && e.a === myId) stats.kills++;
    if (e.k === 'kill' && e.v === myId) stats.deaths++;
    if (e.k === 'shot' && e.p === myId) stats.shots++;
    if (e.k === 'hit') stats.hitsGiven++;
    if (e.k === 'hurt') stats.damageTaken += e.d;
    if (e.k === 'buy') e.ok ? stats.buys++ : stats.buyFails++;
    if (e.k === 'round') stats.rounds++;
    if (e.k === 'plant') stats.plants++;
    if (e.k === 'defused') stats.defuses++;
    if (e.k === 'explode') stats.explosions++;
  }
  if (s.sb) {
    const me = s.sb.find((r) => r[0] === myId);
    if (me) stats.pingMs = me[5];
  }
  if (process.env.NF_LEAVE && stats.matchStart && now - stats.matchStart > Number(process.env.NF_LEAVE) * 1000) finish('left');
  if (RECONNECT_AFTER > 0 && stats.reconnects === 0 && stats.matchStart && now - stats.matchStart > RECONNECT_AFTER * 1000) {
    stats.reconnects++;
    reconnecting = true;
    ws.close();
    setTimeout(connect, 3000);
  }
}

function buy(s: Snapshot): void {
  if (boughtRound === s.r.n || !s.me.canBuy) return;
  boughtRound = s.r.n;
  const team = myTeam();
  let money = s.me.money;
  const want: string[] = [];
  const rifle = team === 'attackers' ? 'volk' : 'talon';
  const rifleCost = WEAPONS[rifle].price;
  if (!s.me.inv[0]) {
    if (money >= rifleCost + 1000) {
      want.push(rifle);
      money -= rifleCost;
    } else if (money >= 1500 + 650) {
      want.push('hornet');
      money -= 1500;
    }
  }
  if (s.me.ar < 100 && money >= 1000) {
    want.push('kevlar_helmet');
    money -= 1000;
  } else if (s.me.ar < 100 && money >= 650) {
    want.push('kevlar');
    money -= 650;
  }
  if (team === 'defenders' && !s.me.kit && money >= 400) {
    want.push('kit');
    money -= 400;
  }
  if (money >= 300 && !s.me.inv[6]) want.push('he');
  for (const item of want) send({ t: 'buy', item });
}

function goalFor(s: Snapshot): { x: number; y: number; z: number } {
  const team = myTeam();
  const siteA = MAP.sites[0] as { x0: number; z0: number; x1: number; z1: number };
  const siteB = MAP.sites[1] as { x0: number; z0: number; x1: number; z1: number };
  const site = myId % 2 === 0 ? siteA : siteB;
  const bomb = s.b;
  if (team === 'attackers') {
    if (bomb[0] === 1) return { x: bomb[1], y: bomb[2], z: bomb[3] };
    if (bomb[0] === 2) return { x: bomb[1] + 3, y: bomb[2], z: bomb[3] + 3 };
    const target = s.me.inv[8] ? siteA : site;
    return { x: (target.x0 + target.x1) / 2, y: 0, z: (target.z0 + target.z1) / 2 };
  }
  if (bomb[0] === 2) return { x: bomb[1], y: bomb[2], z: bomb[3] };
  return { x: (site.x0 + site.x1) / 2 + ((myId * 3) % 7) - 3, y: 0, z: site.z1 + 4 };
}

function steer(s: Snapshot, goal: { x: number; y: number; z: number }): { mx: number; mz: number; arrived: boolean } {
  const st = pred.state;
  const now = Date.now();
  const g = nearestNode(nodes, goal.x, goal.y, goal.z);
  if (g !== routeGoal || now - routeAt > 4000 || route.length === 0) {
    route = path(nodes, nearestNode(nodes, st.x, st.y, st.z), g);
    routeGoal = g;
    routeAt = now;
  }
  while (route.length > 1) {
    const n = nodes[route[0] as number] as NavNode;
    if (Math.hypot(n.x - st.x, n.z - st.z) < 0.9) route.shift();
    else break;
  }
  const target = nodes[route[Math.min(1, route.length - 1)] as number] ?? nodes[g];
  const arrived = Math.hypot(goal.x - st.x, goal.z - st.z) < 1.2;
  if (!target || arrived) return { mx: 0, mz: 0, arrived: true };
  yaw = Math.atan2(-(target.x - st.x), -(target.z - st.z));
  pitch = 0;
  if (Math.hypot(st.x - lastProgress.x, st.z - lastProgress.z) > 1) lastProgress = { x: st.x, z: st.z, t: now };
  else if (now - lastProgress.t > 2500) {
    // Stuck on this step of the path (a corner the straight line cannot pass): forget that edge and plan again.
    const a = route[0];
    const b = route[1];
    if (a !== undefined && b !== undefined) {
      const n = nodes[a] as NavNode;
      n.next = n.next.filter((j) => j !== b);
    }
    route = [];
    lastProgress.t = now;
  }
  return { mx: 0, mz: 1, arrived: false };
  void s;
}

function pump(): void {
  const due = Math.floor(((performance.now() - clockStart) / 1000) / DT);
  let n = 0;
  while (sentCmds < due && n < 3) {
    sentCmds++;
    n++;
    // The server has not caught up with us (late packets): wait instead of piling up commands.
    if (pred.pendingCount() > 8) continue;
    tick();
  }
  if (due - sentCmds > 30) sentCmds = due;
}

function tick(): void {
  const s = snap;
  if (!s || reconnecting || ws.readyState !== WebSocket.OPEN) return;
  let mx = 0;
  let mz = 0;
  let b = 0;
  let slot = -1;
  let target: { x: number; y: number; z: number; d: number } | null = null;
  const st = pred.state;
  if (s.me.alive && s.r.ph !== 'over') {
    if (s.r.ph === 'buy' || s.me.canBuy) buy(s);
    const team = myTeam();
    const eye = { x: st.x, y: st.y + eyeHeight(st), z: st.z };
    for (const p of s.p) {
      const r = roster.find((x) => x.id === p[0]);
      if (!r || r.team === team || !(p[7] & PF.ALIVE)) continue;
      const chest = { x: p[1], y: p[2] + 1.15 - p[6] * 0.4, z: p[3] };
      if (!lineOfSight(boxes, eye, chest)) continue;
      const d = Math.hypot(chest.x - eye.x, chest.z - eye.z);
      if (d > 45) continue;
      if (!target || d < target.d) target = { ...chest, d };
    }
    const inv = s.me.inv;
    const wantSlot = inv[0] ? SLOT.PRIMARY : SLOT.SECONDARY;
    if (s.me.slot !== wantSlot && s.me.slot !== SLOT.BOMB) slot = wantSlot;
    const bomb = s.b;
    const nearBomb = bomb[0] === 2 && Math.hypot(bomb[1] - st.x, bomb[3] - st.z) < 1.2;
    const site = MAP.sites.find((x) => st.x >= x.x0 + 1 && st.x <= x.x1 - 1 && st.z >= x.z0 + 1 && st.z <= x.z1 - 1);
    // The bomb carrier plants unless an enemy is close; on the way it shoots while it keeps walking.
    if (team === 'attackers' && inv[8] && site && s.r.ph === 'live' && (!target || target.d > 12)) {
      b |= BTN.USE;
    } else if (team === 'defenders' && nearBomb && s.r.ph === 'planted') {
      b |= BTN.USE;
    } else if (target && s.r.ph !== 'buy') {
      const held = (s.me.slot === SLOT.PRIMARY ? inv[0] : inv[3]) as WeaponId | '';
      // Pull against the spray pattern the way a player does with the visible kick.
      const [ry, rp] = held ? recoilOffset(WEAPONS[held], s.me.sh) : [0, 0];
      yaw = Math.atan2(-(target.x - eye.x), -(target.z - eye.z)) + ry;
      pitch = Math.atan2(target.y - eye.y, target.d) - rp;
      const auto = held !== '' && WEAPONS[held].auto;
      // Short bursts (rifles) or measured taps (pistols), then a pause for accuracy to come back.
      burst = (burst + 1) % (auto ? 14 : 8);
      if (auto ? burst < 5 : burst === 0) b |= BTN.FIRE;
      const mag = s.me.slot === SLOT.PRIMARY ? inv[1] : inv[4];
      if (mag === 0) b |= BTN.RELOAD;
      // Far fights: keep walking toward the objective while shooting, like a player pushing a lane.
      if (target.d > (inv[8] ? 6 : 16)) {
        const aimYaw = yaw;
        const aimPitch = pitch;
        const m = steer(s, goalFor(s));
        if (!m.arrived) {
          const wx = -Math.sin(yaw);
          const wz = -Math.cos(yaw);
          mz = wx * -Math.sin(aimYaw) + wz * -Math.cos(aimYaw);
          mx = wx * Math.cos(aimYaw) + wz * -Math.sin(aimYaw);
        }
        yaw = aimYaw;
        pitch = aimPitch;
      }
    } else {
      const m = steer(s, goalFor(s));
      mx = m.mx;
      mz = m.mz;
      if (!m.arrived && Math.random() < 0.01) b |= BTN.JUMP;
    }
  }
  seq++;
  if (DEBUG && seq % 90 === 0) {
    const g = goalFor(s);
    console.error(`[${name}] state bomb=${s.me.inv[8]} target=${target ? target.d.toFixed(1) : '-'} ph=${s.r.ph} at ${st.x.toFixed(1)},${st.y.toFixed(1)},${st.z.toFixed(1)} goal ${g.x.toFixed(1)},${g.z.toFixed(1)} route=${route.length} b=${b} act=${JSON.stringify(s.me.act)} alive=${s.me.alive}`);
  }
  const cmd: CmdWithTime = wireRound({ seq, mx, mz, yaw, pitch, b, slot, rt: s.k });
  if (s.me.alive) pred.apply(cmd, boxes, { weaponSpeed: weaponSpeed(s), frozen: frozen(s) });
  send({ t: 'in', c: [encodeCmd(cmd)] });
}

function finish(why: string): void {
  if (done) return;
  done = true;
  if (loop) clearInterval(loop);
  const gaps = [...stats.snapshotGaps].sort((a, b) => a - b);
  const out = {
    ...stats,
    roster: roster.map((r) => [r.name, r.team, r.bot === true]),
    why,
    snapshotGaps: undefined,
    gapP50: gaps[Math.floor(gaps.length * 0.5)] ?? 0,
    gapP99: gaps[Math.floor(gaps.length * 0.99)] ?? 0,
    seconds: Math.round((Date.now() - stats.started) / 1000),
  };
  console.log(`RESULT ${JSON.stringify(out)}`);
  try {
    ws.close();
  } catch {
    // already closed
  }
  setTimeout(() => process.exit(0), 200);
}

process.on('SIGTERM', () => finish('terminated'));
connect();
