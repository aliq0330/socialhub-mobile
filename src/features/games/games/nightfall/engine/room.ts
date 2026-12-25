import { inTeams, type Talk } from '../../../../voice/public.ts';
import type { BotBrain, BotEnemy, BotMate, BotSense, BotSound, BotWorld, DummyMode } from './bots.ts';
import { BOT_NAMES, createBrain, createDummy, thinkBot } from './bots.ts';
import type { Box, MapDef, SiteId, SpawnPoint, Team } from './map.ts';
import type { MapId } from './map.ts';
import { MAPS, MAP_IDS, collisionBoxes, inRect, siteAt } from './map.ts';
import type { Rng, V3 } from './math.ts';
import { createRng, q2, q3 } from './math.ts';
import type { Nav } from './nav.ts';
import { getNav } from './nav.ts';
import type { Cmd, MoveState } from './movement.ts';
import { BTN, DT, SPEED_RUN, TICK_HZ, eyeHeight, groundSpeed, newMoveState, quantizeMove, stepMove } from './movement.ts';
import type { GrenadeState, HitGroup } from './combat.ts';
import { GROUP_MULT, applyArmor, blastDamage, bombDamage, lineOfSight, playerHitBoxes, rayBox, rayWorld, spreadDir, stepGrenade } from './combat.ts';
import type { BuyItem, WeaponDef, WeaponId } from './weapons.ts';
import { EQUIPMENT, GRENADES, GRENADE_ROLL_SPEED, GRENADE_SPEED, KNIFE_HEAVY, WEAPONS, canTeamBuy, inaccuracy, rangedDamage, recoilOffset } from './weapons.ts';
import { RULES, SCORE, addMoney, lossReward, winReward } from './economy.ts';
import type {
  BombWire,
  BotLevel,
  ClientMsg,
  CmdWithTime,
  GameEvent,
  GrenadeWire,
  ItemWire,
  LobbyState,
  MeState,
  RoomMode,
  RoomPhase,
  RosterEntry,
  RoundEndReason,
  RoundPhase,
  RoundWire,
  ScoreWire,
  ServerMsg,
  Slot,
  SmokeWire,
  WirePlayer,
} from './protocol.ts';
import { HELD, PF, SLOT } from './protocol.ts';
import type { ArenaResult } from '../../../kit/arena/types.ts';
import { groupOf, matchResult, roundsOf, type Group, type SeatScore } from './seats.ts';

/**
 * One NIGHTFALL room: the lobby (teams, ready, countdown) and the authoritative match simulation. It does no I/O: the server feeds it
 * parsed client messages and calls `step()` 30 times a second; everything for the clients goes out through `out`. The same class runs
 * in the Node server (server/nightfall) and in the tests (which drive real rooms with many independent players).
 */
export interface RoomOptions {
  code: string;
  priv: boolean;
  /** Players per team (1..10). */
  size: number;
  seed: number;
  mapId?: MapId;
  /** normal: people only; bots: computer players fill the teams; training: one person on the shooting range; room: the people of a game room (`people`). */
  mode?: RoomMode;
  /** Difficulty of the computer players. */
  level?: BotLevel;
  /** Mode `room`: who belongs to the match, in the order of the seats; the computer plays every other place, and theirs while they are away. */
  people?: readonly { id: string; name: string }[];
  /** Mode `room`: everybody on one side against computers. */
  together?: boolean;
  /** Rounds to win (7). */
  wins?: number;
}

/** A person's place in a game room: it outlives their line, their player and the change of sides. */
interface Seat {
  id: string;
  name: string;
  group: Group;
  player: number;
  kept: Pick<RoomPlayer, 'kills' | 'deaths' | 'assists' | 'score' | 'mvps' | 'damage' | 'money'> | null;
}

export type Outbox = (playerId: number, msg: ServerMsg) => void;

export interface JoinInfo {
  name: string;
  userId: string | null;
  verified: boolean;
  rejoin: string;
  /** Maps this phone has (absent: all). */
  maps?: readonly MapId[];
}

interface Gun {
  id: WeaponId;
  mag: number;
  reserve: number;
}

interface Hist {
  tick: number;
  x: number;
  y: number;
  z: number;
  crouch: number;
  alive: boolean;
}

interface Action {
  k: 'plant' | 'defuse';
  start: number;
  dur: number;
}

export interface RoomPlayer {
  id: number;
  name: string;
  userId: string | null;
  verified: boolean;
  rejoin: string;
  maps: readonly MapId[];
  team: Team;
  ready: boolean;
  connected: boolean;
  /** Room time when the socket closed, -1 while connected. */
  goneAt: number;
  inMatch: boolean;
  mv: MoveState;
  alive: boolean;
  hp: number;
  armor: number;
  helmet: boolean;
  kit: boolean;
  money: number;
  primary: Gun | null;
  secondary: Gun | null;
  he: number;
  smoke: number;
  bomb: boolean;
  slot: Slot;
  lastGunSlot: Slot;
  /** The player's own command clock (seconds): weapon timers run on it, it advances one DT per applied command. */
  clock: number;
  drawUntil: number;
  reloadUntil: number;
  nextFire: number;
  shots: number;
  lastShot: number;
  bloom: number;
  buttons: number;
  queue: CmdWithTime[];
  lastSeq: number;
  tokens: number;
  rt: number;
  action: Action | null;
  hist: Hist[];
  firedAt: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  mvps: number;
  damage: number;
  roundKills: number;
  roundDamage: Map<number, number>;
  ping: number;
  events: GameEvent[];
  malformed: number;
  /** The brain of a computer player (null for people). */
  bot: BotBrain | null;
  botSeq: number;
  /** Room time of the last death (training respawn). */
  diedAt: number;
  /** The match info still has to be sent (the seat is not wired to a socket yet when `join` runs). */
  pendingInfo: boolean;
}

interface Item {
  id: number;
  kind: WeaponId;
  gun: Gun;
  x: number;
  y: number;
  z: number;
}

interface BombState {
  state: 'carried' | 'dropped' | 'planted' | 'defused' | 'exploded' | 'none';
  carrier: number;
  x: number;
  y: number;
  z: number;
  site: SiteId | null;
  explodeAt: number;
  planter: number;
}

interface Smoke {
  x: number;
  y: number;
  z: number;
  until: number;
  r: number;
}

const HISTORY = 12;
const LAG_COMP_TICKS = 9;
const MAX_QUEUE = 12;
const MAX_TOKENS = 8;
const PER_TICK = 4;
const ASSIST_DAMAGE = 40;
/** Mode `room`: so long the start waits for the others, a place is kept from the computer, and an empty match goes on. */
const ROOM_WAIT_S = 25;
const ROOM_GRACE_S = 20;
const ROOM_ALONE_S = 40;
const PICKUP_R = 1.0;
const OTHER: Record<Team, Team> = { attackers: 'defenders', defenders: 'attackers' };

function freshPlayer(id: number, info: JoinInfo, team: Team): RoomPlayer {
  return {
    id,
    name: info.name,
    userId: info.userId,
    verified: info.verified,
    rejoin: info.rejoin,
    maps: info.maps ?? MAP_IDS,
    team,
    ready: false,
    connected: true,
    goneAt: -1,
    inMatch: false,
    mv: newMoveState(0, 0, 0, 0),
    alive: false,
    hp: 0,
    armor: 0,
    helmet: false,
    kit: false,
    money: RULES.startMoney,
    primary: null,
    secondary: null,
    he: 0,
    smoke: 0,
    bomb: false,
    slot: SLOT.SECONDARY,
    lastGunSlot: SLOT.SECONDARY,
    clock: 0,
    drawUntil: 0,
    reloadUntil: -1,
    nextFire: 0,
    shots: 0,
    lastShot: -10,
    bloom: 0,
    buttons: 0,
    queue: [],
    lastSeq: -1,
    tokens: 2,
    rt: 0,
    action: null,
    hist: [],
    firedAt: -100,
    kills: 0,
    deaths: 0,
    assists: 0,
    score: 0,
    mvps: 0,
    damage: 0,
    roundKills: 0,
    roundDamage: new Map(),
    ping: 0,
    events: [],
    malformed: 0,
    bot: null,
    botSeq: 0,
    diedAt: -1,
    pendingInfo: false,
  };
}

/** Hash for the per-round plan seed (all bots of a team draw the same number in a round). */
function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return h >>> 0;
}

const rangeCache = new Map<string, { x: number; z: number; d: number }[]>();

/** Walkable ground the player's spawn can see, 8 to 46 m away, nearest first: where the shooting-range targets may stand. */
function rangeSpots(map: MapDef, nav: Nav, boxes: readonly Box[]): { x: number; z: number; d: number }[] {
  const have = rangeCache.get(map.id);
  if (have) return have;
  const sp = map.spawns.attackers[0] as SpawnPoint;
  const eye = { x: sp.x, y: 1.6, z: sp.z };
  const out: { x: number; z: number; d: number }[] = [];
  for (const n of nav.nodes) {
    if (n.y > 0.6) continue;
    const d = Math.hypot(n.x - sp.x, n.z - sp.z);
    if (d < 8 || d > 46) continue;
    if (!lineOfSight(boxes, eye, { x: n.x, y: n.y + 1.1, z: n.z })) continue;
    out.push({ x: n.x, z: n.z, d });
  }
  out.sort((a, b) => a.d - b.d);
  rangeCache.set(map.id, out);
  return out;
}

const fullGun = (id: WeaponId): Gun => ({ id, mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve });

export class NightfallRoom {
  readonly code: string;
  readonly priv: boolean;
  readonly size: number;
  readonly mode: RoomMode;
  /** Difficulty of the computer players of this room (bot rooms; the lobby can change it). */
  level: BotLevel;
  private readonly seedBase: number;
  private botWorld: BotWorld | null = null;
  /** The first person of a private room can change it in the lobby. */
  mapId: MapId;
  map: MapDef;
  boxes: Box[];
  private readonly out: Outbox;
  private readonly rng: Rng;
  readonly players = new Map<number, RoomPlayer>();
  private nextId = 1;
  phase: RoomPhase = 'lobby';
  private countdownEnd = 0;
  tick = 0;
  time = 0;
  /** Seconds since the room was last non-empty (the matchmaker closes empty rooms). */
  emptyFor = 0;
  private lobbyDirty = true;

  // Match state.
  roundNo = 0;
  roundPhase: RoundPhase = 'buy';
  private phaseEnd = 0;
  private liveStart = 0;
  score: Record<Team, number> = { attackers: 0, defenders: 0 };
  private lossStreak: Record<Team, number> = { attackers: 0, defenders: 0 };
  private roundWinner: Team | null = null;
  private roundWhy: RoundEndReason | null = null;
  private bomb: BombState = { state: 'none', carrier: -1, x: 0, y: 0, z: 0, site: null, explodeAt: 0, planter: -1 };
  private grenades: GrenadeState[] = [];
  private smokes: Smoke[] = [];
  private items: Item[] = [];
  private brokenGlass = new Set<number>();
  private nextObj = 1;
  private globalEvents: GameEvent[] = [];
  private teamEvents: Record<Team, GameEvent[]> = { attackers: [], defenders: [] };
  private overEnd = 0;
  private emptyTeamSince: Record<Team, number> = { attackers: -1, defenders: -1 };
  private visible = new Map<number, Set<number>>();
  private spotted = new Set<number>();
  matchesPlayed = 0;
  /** Mode `room`: the match for the referee, once it is over. */
  result: ArenaResult | null = null;
  private readonly seats: Seat[];
  private readonly winRounds: number;
  private readonly maxRounds: number;
  /** The second half: the first group defends. */
  private swapped = false;
  private aloneSince = 0;

  constructor(opts: RoomOptions, out: Outbox) {
    this.code = opts.code;
    this.priv = opts.priv;
    this.mode = opts.mode ?? 'normal';
    this.level = opts.level ?? 'medium';
    this.seedBase = opts.seed;
    // The shooting range always has the same eight targets.
    this.size = this.mode === 'training' ? 8 : Math.max(1, Math.min(10, Math.round(opts.size)));
    this.mapId = opts.mapId ?? 'industrial';
    this.map = MAPS[this.mapId];
    this.boxes = collisionBoxes(this.map);
    // Computer players have no socket: nothing is ever sent to them.
    this.out = (id, msg) => {
      if (this.players.get(id)?.bot) return;
      out(id, msg);
    };
    this.rng = createRng(opts.seed);
    this.winRounds = opts.wins ?? RULES.winRounds;
    this.maxRounds = opts.wins ? roundsOf(opts.wins) : RULES.maxRounds;
    this.seats = (this.mode === 'room' ? opts.people ?? [] : []).map((p, i) => ({ id: p.id, name: p.name, group: groupOf(i, opts.together ?? false), player: 0, kept: null }));
  }

  // ------------------------------------------------------------------ membership

  private sideOf(group: Group): Team {
    return (group === 0) !== this.swapped ? 'attackers' : 'defenders';
  }

  private seatOf(playerId: number): Seat | undefined {
    return this.seats.find((s) => s.player === playerId);
  }

  /** The running player of a person of this room, if they are in it. */
  findByUser(userId: string): RoomPlayer | null {
    return this.players.get(this.seats.find((s) => s.id === userId)?.player ?? 0) ?? null;
  }

  /** People in the room (computer players are not counted). */
  get playerCount(): number {
    return this.humanCount();
  }

  humanCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.bot) n++;
    return n;
  }

  connectedCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.connected && !p.bot) n++;
    return n;
  }

  teamCount(team: Team, connectedOnly = false): number {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && (!connectedOnly || p.connected)) n++;
    return n;
  }

  private humansIn(team: Team): number {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && !p.bot) n++;
    return n;
  }

  /** Can a new player get a place now (lobby, countdown, or a match with a free slot)? */
  hasRoom(): boolean {
    if (this.phase === 'over') return false;
    if (this.mode === 'room') return true; // `join` only takes the people of the room
    // The shooting range is for one person; in a bot room a person takes the seat of a computer player.
    if (this.mode === 'training') return this.humanCount() === 0;
    if (this.mode === 'bots') return this.humanCount() < this.size * 2;
    return this.players.size < this.size * 2;
  }

  join(info: JoinInfo): number | null {
    if (!this.hasRoom()) return null;
    const seat = this.mode === 'room' ? this.seats.find((s) => s.id === info.userId) : undefined;
    if (this.mode === 'room' && (!seat || this.players.has(seat.player))) return null;
    const team: Team = seat
      ? this.sideOf(seat.group)
      : this.mode === 'normal'
        ? this.teamCount('attackers') <= this.teamCount('defenders')
          ? 'attackers'
          : 'defenders'
        : this.humansIn('attackers') <= this.humansIn('defenders')
          ? 'attackers'
          : 'defenders';
    // A person who joins a running bot match takes the place of a computer player of their team.
    if ((this.mode === 'bots' || seat) && this.phase === 'match') this.removeBot(team);
    const id = this.nextId++;
    const p = freshPlayer(id, info, team);
    if (seat) { seat.player = id; if (seat.kept) Object.assign(p, seat.kept); }
    this.players.set(id, p);
    this.lobbyDirty = true;
    if (this.mode === 'training') {
      this.startTraining(p);
      return id;
    }
    if (this.phase === 'match') {
      // Joins a running match: waits for the next round, starts with the opening money. The match info goes out on the next tick: the
      // server connects the seat to the socket only after `join` returns, so a message sent here would be lost.
      p.inMatch = true;
      p.clock = this.time;
      p.pendingInfo = true;
      this.globalEvents.push({ k: 'join', p: id });
    }
    return id;
  }

  // ------------------------------------------------------------------ computer players

  /** Adds a computer player (or a shooting-range target with its own brain) to a team. */
  addBot(team: Team, level: BotLevel = this.level, brain?: BotBrain, name?: string): RoomPlayer {
    const id = this.nextId++;
    const used = new Set<string>();
    for (const q of this.players.values()) used.add(q.name);
    const nm = name ?? BOT_NAMES.find((n) => !used.has(n)) ?? `Bot${id}`;
    const p = freshPlayer(id, { name: nm, userId: null, verified: false, rejoin: '' }, team);
    p.bot = brain ?? createBrain(level, (this.seedBase ^ Math.imul(id, 0x9e3779b1)) >>> 0, id);
    p.ready = true;
    this.players.set(id, p);
    if (this.phase === 'match') {
      p.inMatch = true;
      p.clock = this.time;
      p.money = RULES.startMoney;
      this.globalEvents.push({ k: 'join', p: id });
      this.broadcastRoster();
    }
    return p;
  }

  /** A computer player of `team` leaves (preferably one that is out of the round). */
  private removeBot(team: Team): void {
    let pick: RoomPlayer | null = null;
    for (const p of this.players.values()) {
      if (!p.bot || p.team !== team) continue;
      if (!pick || (!p.alive && pick.alive)) pick = p;
    }
    if (pick) this.leave(pick.id);
  }

  /** Bot rooms and game rooms: both teams are filled up to the team size with computer players. */
  private fillBots(): void {
    if (this.mode !== 'bots' && this.mode !== 'room') return;
    for (const t of ['attackers', 'defenders'] as Team[]) while (this.teamCount(t) < this.size) this.addBot(t);
  }

  private world(): BotWorld {
    if (!this.botWorld) this.botWorld = { map: this.map, nav: getNav(this.map), boxes: this.boxes };
    return this.botWorld;
  }

  findByRejoin(token: string): RoomPlayer | null {
    for (const p of this.players.values()) if (p.rejoin === token) return p;
    return null;
  }

  /** A socket came back with its rejoin token. */
  reconnect(id: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    p.connected = true;
    p.goneAt = -1;
    p.queue = [];
    p.tokens = 2;
    // A phone that started again counts its commands from one.
    if (this.mode === 'room') p.lastSeq = -1;
    this.lobbyDirty = true;
    if (this.phase === 'match' || this.phase === 'over') {
      this.sendMatchInfo(p);
      this.broadcastRoster();
    }
    return true;
  }

  disconnect(id: number): void {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    p.goneAt = this.time;
    p.ready = false;
    p.queue = [];
    p.buttons = 0;
    this.cancelAction(p);
    this.lobbyDirty = true;
    if (this.phase === 'lobby' || this.phase === 'countdown') {
      // In the lobby a closed socket is gone after a short wait (see step).
    } else if (p.bomb && p.alive) {
      this.dropBomb(p);
    }
  }

  leave(id: number): void {
    const p = this.players.get(id);
    if (!p) return;
    if (this.phase === 'match' && p.alive) {
      if (p.bomb) this.dropBomb(p);
      this.dropGun(p);
      p.alive = false;
    }
    const seat = this.seatOf(id);
    if (seat && this.phase !== 'lobby') seat.kept = { kills: p.kills, deaths: p.deaths, assists: p.assists, score: p.score, mvps: p.mvps, damage: p.damage, money: p.money };
    this.players.delete(id);
    this.visible.delete(id);
    this.lobbyDirty = true;
    if (this.phase === 'match') {
      this.globalEvents.push({ k: 'leave', p: id });
      this.broadcastRoster();
    }
    // The computer sits down at once (and waits for the next round), so that a round without anybody else in the team can end.
    if (this.mode === 'room' && this.phase === 'match' && !p.bot) this.fillBots();
  }

  // ------------------------------------------------------------------ messages

  handle(id: number, msg: ClientMsg): void {
    const p = this.players.get(id);
    if (!p) return;
    switch (msg.t) {
      case 'team':
        if (this.mode === 'room' || this.phase !== 'lobby' && this.phase !== 'countdown') return;
        this.switchTeam(p, msg.team);
        return;
      case 'ready':
        if (this.phase !== 'lobby' && this.phase !== 'countdown') return;
        p.ready = msg.on;
        this.lobbyDirty = true;
        return;
      case 'in':
        if (this.phase !== 'match' && this.phase !== 'over') return;
        for (const c of msg.c) {
          if (c.seq <= p.lastSeq) continue;
          const last = p.queue.at(-1)?.seq ?? p.lastSeq;
          if (c.seq <= last) continue;
          p.queue.push(c);
        }
        // A client that floods commands (speed hack) loses the oldest ones.
        if (p.queue.length > MAX_QUEUE) p.queue.splice(0, p.queue.length - MAX_QUEUE);
        return;
      case 'buy':
        if (this.phase === 'match') this.buy(p, msg.item);
        return;
      case 'drop':
        if (this.phase === 'match') this.dropCurrent(p);
        return;
      case 'level':
        if (this.mode !== 'bots' || (this.phase !== 'lobby' && this.phase !== 'countdown')) return;
        this.level = msg.level;
        this.lobbyDirty = true;
        return;
      case 'map':
        this.setMap(p, msg.map);
        return;
      case 'pong':
        p.ping = Math.max(0, Math.min(2000, Math.round(this.time * 1000 - msg.s)));
        return;
      default:
        return;
    }
  }

  private switchTeam(p: RoomPlayer, want: Team | 'auto'): void {
    const team: Team = want === 'auto' ? (this.teamCount('attackers') <= this.teamCount('defenders') ? 'attackers' : 'defenders') : want;
    if (team === p.team) return;
    if (this.teamCount(team) >= this.size) return;
    p.team = team;
    p.ready = false;
    this.lobbyDirty = true;
  }

  /** Only the first person of a private room, only in the lobby, only a map every phone here has. */
  private setMap(p: RoomPlayer, id: MapId): void {
    if (!this.priv || this.mode === 'training' || this.mode === 'room' || this.phase !== 'lobby' || id === this.mapId) return;
    const people = [...this.players.values()].filter((q) => !q.bot);
    if (people[0] !== p || people.some((q) => !q.maps.includes(id))) return;
    this.mapId = id;
    this.map = MAPS[id];
    this.boxes = collisionBoxes(this.map);
    this.botWorld = null;
    this.lobbyDirty = true;
  }

  lobbyState(): LobbyState {
    return {
      mode: this.mode,
      ...(this.mode === 'bots' ? { level: this.level } : {}),
      map: this.mapId,
      code: this.code,
      priv: this.priv,
      size: this.size,
      phase: this.phase,
      countdown: this.phase === 'countdown' ? Math.max(0, Math.ceil(this.countdownEnd - this.time)) : 0,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, ready: p.ready, connected: p.connected, verified: p.verified, ...(this.mode === 'room' ? { seat: this.seats.findIndex((s) => s.player === p.id) } : {}) })),
    };
  }

  private sendLobby(): void {
    const room = this.lobbyState();
    for (const p of this.players.values()) if (p.connected) this.out(p.id, { t: 'lobby', room });
  }

  roster(): RosterEntry[] {
    return [...this.players.values()]
      .filter((p) => p.inMatch)
      .map((p) => ({ id: p.id, name: p.name, team: p.team, verified: p.verified, ...(p.bot ? { bot: true } : {}) }));
  }

  private sendMatchInfo(p: RoomPlayer): void {
    this.out(p.id, {
      t: 'match',
      map: this.map.id,
      you: p.id,
      size: this.size,
      maxRounds: this.maxRounds,
      winRounds: this.winRounds,
      tick: this.tick,
      roster: this.roster(),
      mode: this.mode,
    });
  }

  private broadcastRoster(): void {
    const roster = this.roster();
    for (const p of this.players.values()) if (p.connected) this.out(p.id, { t: 'roster', roster });
  }

  // ------------------------------------------------------------------ main loop

  step(): void {
    this.tick++;
    this.time = this.tick * DT;
    if (this.humanCount() === 0) this.emptyFor += DT;
    else this.emptyFor = 0;
    this.flushPendingInfo();

    // Players whose socket is gone for too long lose their place.
    const grace = this.mode === 'room' ? ROOM_GRACE_S : this.phase === 'match' ? RULES.reconnectGrace : 15;
    for (const p of [...this.players.values()]) if (!p.connected && p.goneAt >= 0 && this.time - p.goneAt > grace) this.leave(p.id);

    if (this.mode === 'room') this.stepRoom();
    if (this.phase === 'lobby' || this.phase === 'countdown') this.stepLobby();
    else if (this.phase === 'match' || this.phase === 'over') this.stepMatch();
    if (this.lobbyDirty && this.phase !== 'match') {
      this.lobbyDirty = false;
      this.sendLobby();
    }
  }

  /** Players who joined a running match get its info once their seat is wired to the socket (see `join`). */
  private flushPendingInfo(): void {
    let any = false;
    for (const p of this.players.values()) {
      if (!p.pendingInfo || !p.connected) continue;
      p.pendingInfo = false;
      any = true;
      this.sendMatchInfo(p);
    }
    if (any) this.broadcastRoster();
  }

  /** A game room without anybody ends: the referee must not wait for a match nobody plays. */
  private stepRoom(): void {
    if (this.phase === 'over') return;
    if (this.connectedCount() > 0) this.aloneSince = this.time;
    else if (this.time - this.aloneSince > ROOM_ALONE_S) this.finishMatch(this.score.attackers === this.score.defenders ? null : this.score.attackers > this.score.defenders ? 'attackers' : 'defenders', 'walkover');
  }

  private stepLobby(): void {
    if (this.mode === 'room') {
      // Everybody has pressed "ready" in the room already: it starts when all are here, or without the late ones.
      const here = this.connectedCount();
      if (here > 0 && (here === this.seats.length || this.time > ROOM_WAIT_S)) this.startMatch();
      return;
    }
    // The lobby holds people only (computer players are added when the match starts).
    const ps = [...this.players.values()];
    const ok =
      this.mode === 'bots'
        ? ps.length >= 1 && ps.every((p) => p.ready && p.connected)
        : ps.length >= 2 && ps.every((p) => p.ready && p.connected) && this.teamCount('attackers') >= 1 && this.teamCount('defenders') >= 1;
    if (this.phase === 'lobby' && ok) {
      this.phase = 'countdown';
      this.countdownEnd = this.time + RULES.countdown;
      this.lobbyDirty = true;
    } else if (this.phase === 'countdown') {
      if (!ok) {
        this.phase = 'lobby';
        this.lobbyDirty = true;
      } else if (this.time >= this.countdownEnd) {
        this.startMatch();
      } else if (this.tick % TICK_HZ === 0) this.lobbyDirty = true;
    }
  }

  // ------------------------------------------------------------------ match flow

  private startMatch(): void {
    this.matchesPlayed++;
    // Balance: never more than one player difference.
    const list = [...this.players.values()];
    while (this.mode !== 'room') {
      const a = list.filter((p) => p.team === 'attackers');
      const d = list.filter((p) => p.team === 'defenders');
      const la = a.at(-1);
      const ld = d.at(-1);
      if (a.length - d.length > 1 && la) la.team = 'defenders';
      else if (d.length - a.length > 1 && ld) ld.team = 'attackers';
      else break;
    }
    this.fillBots();
    this.phase = 'match';
    this.score = { attackers: 0, defenders: 0 };
    this.lossStreak = { attackers: 0, defenders: 0 };
    this.roundNo = 0;
    this.emptyTeamSince = { attackers: -1, defenders: -1 };
    for (const p of this.players.values()) {
      p.inMatch = true;
      p.money = RULES.startMoney;
      p.kills = p.deaths = p.assists = p.score = p.mvps = p.damage = 0;
      p.alive = false;
      p.primary = null;
      p.secondary = null;
      p.armor = 0;
      p.helmet = false;
      p.kit = false;
      p.he = p.smoke = 0;
      p.clock = this.time;
      p.lastSeq = -1;
      p.queue = [];
    }
    for (const p of this.players.values()) if (p.connected) this.sendMatchInfo(p);
    this.startRound();
  }

  private startRound(): void {
    this.fillBots();
    this.roundNo++;
    this.roundPhase = 'buy';
    this.phaseEnd = this.time + RULES.buyPhase;
    this.liveStart = this.phaseEnd;
    this.roundWinner = null;
    this.roundWhy = null;
    this.items = [];
    this.grenades = [];
    this.smokes = [];
    this.brokenGlass.clear();
    this.bomb = { state: 'none', carrier: -1, x: 0, y: 0, z: 0, site: null, explodeAt: 0, planter: -1 };
    const spawnIdx: Record<Team, number> = { attackers: 0, defenders: 0 };
    const attackers: RoomPlayer[] = [];
    for (const p of this.players.values()) {
      if (!p.inMatch) continue;
      p.roundKills = 0;
      p.roundDamage.clear();
      p.action = null;
      p.bomb = false;
      if (!p.connected) {
        p.alive = false;
        continue;
      }
      if (!p.alive) {
        // Died last round (or new): pistol and knife only.
        p.primary = null;
        p.secondary = fullGun('viper');
        p.armor = 0;
        p.helmet = false;
        p.kit = false;
        p.he = 0;
        p.smoke = 0;
      }
      if (!p.secondary && !p.primary) p.secondary = fullGun('viper');
      const spawns = this.map.spawns[p.team];
      const sp = spawns[spawnIdx[p.team]++ % spawns.length] as SpawnPoint;
      p.mv = newMoveState(sp.x, 0, sp.z, sp.yaw);
      p.alive = true;
      p.hp = 100;
      p.slot = p.primary ? SLOT.PRIMARY : SLOT.SECONDARY;
      p.lastGunSlot = p.slot;
      p.drawUntil = p.clock;
      p.reloadUntil = -1;
      p.shots = 0;
      p.bloom = 0;
      p.queue = [];
      p.hist = [];
      if (p.team === 'attackers') attackers.push(p);
    }
    if (attackers.length) {
      const carrier = attackers[Math.floor(this.rng.next() * attackers.length)] as RoomPlayer;
      carrier.bomb = true;
      this.bomb = { state: 'carried', carrier: carrier.id, x: carrier.mv.x, y: 0, z: carrier.mv.z, site: null, explodeAt: 0, planter: -1 };
    }
  }

  private endRound(win: Team, why: RoundEndReason): void {
    if (this.roundPhase !== 'live' && this.roundPhase !== 'planted' && this.roundPhase !== 'buy') return;
    this.roundWinner = win;
    this.roundWhy = why;
    this.roundPhase = 'end';
    this.phaseEnd = this.time + RULES.endPhase;
    this.score[win]++;
    const lose = OTHER[win];
    const planted = this.bomb.state === 'planted' || this.bomb.state === 'exploded' || this.bomb.state === 'defused';
    for (const p of this.players.values()) {
      if (!p.inMatch) continue;
      if (p.team === win) p.money = addMoney(p.money, winReward(why));
      else {
        p.money = addMoney(p.money, lossReward(this.lossStreak[lose]));
        if (p.team === 'attackers' && planted) p.money = addMoney(p.money, RULES.plantTeamBonus);
      }
    }
    this.lossStreak[lose] = Math.min(4, this.lossStreak[lose] + 1);
    this.lossStreak[win] = Math.max(0, this.lossStreak[win] - 1);
    // MVP: the objective player, else most kills on the winning team.
    let mvp = -1;
    if (why === 'bomb') mvp = this.bomb.planter;
    else if (why === 'defuse') mvp = this.lastDefuser;
    if (mvp < 0) {
      let best = -1;
      for (const p of this.players.values())
        if (p.inMatch && p.team === win && (p.roundKills > best || (p.roundKills === best && p.alive))) {
          best = p.roundKills;
          mvp = p.id;
        }
    }
    const mp = this.players.get(mvp);
    if (mp) mp.mvps++;
    this.globalEvents.push({ k: 'round', win, why, mvp });
  }

  private lastDefuser = -1;

  private matchWinner(): Team | null | 'none' {
    const played = this.score.attackers + this.score.defenders;
    if (this.score.attackers >= this.winRounds) return 'attackers';
    if (this.score.defenders >= this.winRounds) return 'defenders';
    if (played >= this.maxRounds) return null;
    return 'none';
  }

  private finishMatch(win: Team | null, how: ArenaResult['how'] = 'played'): void {
    if (this.mode === 'room') this.result = this.roomResult(how);
    this.roundPhase = 'over';
    this.phase = 'over';
    this.overEnd = this.time + RULES.overPhase;
    let mvp = -1;
    let best = -1;
    for (const p of this.players.values())
      if (p.inMatch && p.score > best) {
        best = p.score;
        mvp = p.id;
      }
    for (const p of this.players.values()) if (p.connected) this.out(p.id, { t: 'over', win, sa: this.score.attackers, sd: this.score.defenders, mvp });
  }

  /** Voice chat: a team plans among itself; after the match everybody talks to everybody. */
  talk(): Talk | null {
    return this.phase === 'over' ? null : inTeams(this.seats.map((s) => s.id), (_, i) => this.seats[i]!.group);
  }

  /** The people by their seats (also who is gone), then the computers of both groups. */
  private roomResult(how: ArenaResult['how']): ArenaResult {
    const row = (group: Group, p: Seat['kept'] | RoomPlayer | null | undefined): SeatScore => ({ group, score: p?.score ?? 0, kills: p?.kills ?? 0, deaths: p?.deaths ?? 0, assists: p?.assists ?? 0 });
    const people = this.seats.map((s) => row(s.group, this.players.get(s.player) ?? s.kept));
    const bots = [...this.players.values()].filter((p) => p.bot).map((p) => row(p.team === this.sideOf(0) ? 0 : 1, p));
    return matchResult([...people, ...bots].slice(0, this.size * 2), [this.score[this.sideOf(0)], this.score[this.sideOf(1)]], how);
  }

  private backToLobby(): void {
    this.phase = 'lobby';
    for (const p of [...this.players.values()]) {
      if (p.bot) {
        this.players.delete(p.id);
        this.visible.delete(p.id);
        continue;
      }
      if (!p.connected) {
        this.players.delete(p.id);
        continue;
      }
      p.ready = false;
      p.inMatch = false;
      p.alive = false;
    }
    this.lobbyDirty = true;
  }

  private swapSides(): void {
    this.swapped = !this.swapped;
    for (const p of this.players.values()) {
      p.team = OTHER[p.team];
      p.money = RULES.startMoney;
      p.alive = false;
      p.primary = null;
      p.secondary = null;
      p.armor = 0;
      p.helmet = false;
      p.kit = false;
      p.he = p.smoke = 0;
    }
    this.score = { attackers: this.score.defenders, defenders: this.score.attackers };
    this.lossStreak = { attackers: 0, defenders: 0 };
    this.globalEvents.push({ k: 'half' });
    this.broadcastRoster();
  }

  private stepMatch(): void {
    if (this.phase === 'over') {
      // Players can still walk around and see the result; then back to the lobby for a rematch.
      for (const p of this.players.values()) this.applyCommands(p);
      if (this.time < this.overEnd) this.sendSnapshots();
      else if (this.mode !== 'room') this.backToLobby(); // the next match of a game room is another one
      return;
    }
    // Round timers.
    if (this.roundPhase === 'buy' && this.time >= this.phaseEnd) {
      this.roundPhase = 'live';
      this.phaseEnd = this.time + RULES.roundTime;
      this.liveStart = this.time;
    } else if (this.roundPhase === 'live' && this.time >= this.phaseEnd) {
      this.endRound('defenders', 'time');
    } else if (this.roundPhase === 'end' && this.time >= this.phaseEnd) {
      const w = this.matchWinner();
      if (w !== 'none') {
        this.finishMatch(w);
        this.sendSnapshots();
        return;
      }
      if (this.score.attackers + this.score.defenders === this.maxRounds / 2) {
        this.roundPhase = 'half';
        this.phaseEnd = this.time + RULES.halfPhase;
        this.swapSides();
      } else this.startRound();
    } else if (this.roundPhase === 'half' && this.time >= this.phaseEnd) {
      this.startRound();
    }

    if (this.mode === 'training') this.stepTraining();
    this.thinkBots();
    for (const p of this.players.values()) this.applyCommands(p);
    this.updateActions();
    this.updateGrenades();
    this.updateBomb();
    this.updatePickups();
    this.recordHistory();
    this.checkRoundEnd();
    this.checkForfeit();
    this.sendSnapshots();
  }

  private checkRoundEnd(): void {
    if (this.mode === 'training') return;
    if (this.roundPhase !== 'live' && this.roundPhase !== 'planted') return;
    const alive = (t: Team) => [...this.players.values()].some((p) => p.inMatch && p.team === t && p.alive);
    const hasA = this.teamCount('attackers') > 0;
    const hasD = this.teamCount('defenders') > 0;
    if (!hasA || !hasD) return;
    if (!alive('defenders')) this.endRound('attackers', 'elim');
    else if (!alive('attackers') && this.roundPhase === 'live') this.endRound('defenders', 'elim');
  }

  private checkForfeit(): void {
    if (this.mode === 'training' || this.mode === 'room') return;
    for (const t of ['attackers', 'defenders'] as Team[]) {
      const n = this.teamCount(t, true);
      if (n > 0) this.emptyTeamSince[t] = -1;
      else if (this.emptyTeamSince[t] < 0) this.emptyTeamSince[t] = this.time;
      else if (this.time - this.emptyTeamSince[t] > RULES.forfeitAfter) {
        if (this.teamCount(OTHER[t], true) === 0) {
          this.backToLobby();
          return;
        }
        this.finishMatch(OTHER[t]);
        return;
      }
    }
  }

  // ------------------------------------------------------------------ computer players and the shooting range

  /** Every living computer player thinks once per tick and sends one input command, like a phone does. */
  private thinkBots(): void {
    const world = this.world();
    for (const p of this.players.values()) {
      const brain = p.bot;
      if (!brain || !p.inMatch || !p.alive) continue;
      const out = thinkBot(brain, this.senseFor(p), world);
      for (const item of out.buys) this.buy(p, item);
      const c = out.cmd;
      p.queue.push({ seq: ++p.botSeq, mx: c.mx, mz: c.mz, yaw: c.yaw, pitch: c.pitch, b: c.b, slot: c.slot, rt: this.tick });
    }
  }

  /** What a bot may know (see bots.ts): itself, living enemies (positions only usable after its own sight test), sounds, its team, the bomb. */
  private senseFor(p: RoomPlayer): BotSense {
    const m = p.mv;
    const enemies: BotEnemy[] = [];
    const heard: BotSound[] = [];
    const mates: BotMate[] = [];
    for (const q of this.players.values()) {
      if (q === p || !q.inMatch || !q.alive) continue;
      const d = Math.hypot(q.mv.x - m.x, q.mv.z - m.z);
      if (q.team === p.team) {
        mates.push({ id: q.id, x: q.mv.x, z: q.mv.z, acting: q.action !== null, bomb: q.bomb });
        continue;
      }
      enemies.push({ id: q.id, x: q.mv.x, y: q.mv.y, z: q.mv.z, crouch: q.mv.crouch, vx: q.mv.vx, vz: q.mv.vz, d });
      if (this.time - q.firedAt < 0.3 && d < 90) heard.push({ x: q.mv.x, z: q.mv.z, d, kind: 'shot' });
      else if (groundSpeed(q.mv) > SPEED_RUN * 0.8 && q.mv.crouch < 0.5 && d < 25 && q.mv.onGround) heard.push({ x: q.mv.x, z: q.mv.z, d, kind: 'step' });
    }
    let mateIndex = 0;
    for (const q of this.players.values()) if (q.bot && q.team === p.team && q.id < p.id) mateIndex++;
    const gun = (g: Gun | null) => (g ? { id: g.id, mag: g.mag, reserve: g.reserve } : null);
    const b = this.bomb;
    return {
      time: this.time,
      tick: this.tick,
      id: p.id,
      team: p.team,
      planSeed: mix32(this.seedBase + this.roundNo * 7919 + (p.team === 'attackers' ? 1 : 2) * 104729),
      mateIndex,
      me: {
        x: m.x,
        y: m.y,
        z: m.z,
        ey: m.y + eyeHeight(m),
        vx: m.vx,
        vz: m.vz,
        yaw: m.yaw,
        pitch: m.pitch,
        crouch: m.crouch,
        hp: p.hp,
        armor: p.armor,
        helmet: p.helmet,
        kit: p.kit,
        bomb: p.bomb,
        money: p.money,
        slot: p.slot,
        primary: gun(p.primary),
        secondary: gun(p.secondary),
        shots: Math.floor(p.shots),
        reloading: p.reloadUntil >= 0,
        acting: p.action ? p.action.k : null,
        canBuy: this.canBuy(p),
      },
      round: {
        no: this.roundNo,
        phase: this.roundPhase,
        left: Math.max(0, Math.min(999, this.phaseEnd - this.time)),
        bomb: b.state,
        bombX: b.x,
        bombY: b.y,
        bombZ: b.z,
        site: b.site,
        explodeIn: b.state === 'planted' ? Math.max(0, b.explodeAt - this.time) : 0,
      },
      enemies,
      los: (id: number) => {
        const q = this.players.get(id);
        return !!q && q.alive && this.botCanSee(p, q);
      },
      heard,
      mates,
      intel: this.teamIntel(p),
    };
  }

  /** Team radio: where a bot teammate saw an enemy most recently (a person's sightings are not shared). */
  private teamIntel(p: RoomPlayer): { x: number; z: number; t: number } | null {
    let best: { x: number; z: number; t: number } | null = null;
    for (const q of this.players.values()) {
      if (q === p || !q.bot || q.team !== p.team || !q.alive) continue;
      for (const z of q.bot.seen.values()) if (this.time - z.last < 12 && (!best || z.last > best.t)) best = { x: z.x, z: z.z, t: z.last };
    }
    return best;
  }

  /** A bot's own sight test: chest or head, no wall and no smoke in between. */
  private botCanSee(p: RoomPlayer, q: RoomPlayer): boolean {
    const eye = this.eye(p);
    const chest = { x: q.mv.x, y: q.mv.y + 1.1 - q.mv.crouch * 0.4, z: q.mv.z };
    if (lineOfSight(this.boxes, eye, chest) && !this.smokeBlocks(eye, chest)) return true;
    const head = { x: q.mv.x, y: q.mv.y + eyeHeight(q.mv), z: q.mv.z };
    return lineOfSight(this.boxes, eye, head) && !this.smokeBlocks(eye, head);
  }

  private spawn(p: RoomPlayer, x: number, z: number, yaw: number): void {
    p.mv = newMoveState(x, 0, z, yaw);
    p.alive = true;
    p.hp = 100;
    p.slot = p.primary ? SLOT.PRIMARY : SLOT.SECONDARY;
    p.lastGunSlot = p.slot;
    p.drawUntil = p.clock;
    p.reloadUntil = -1;
    p.shots = 0;
    p.bloom = 0;
    p.action = null;
    p.queue = [];
    p.hist = [];
  }

  /** The shooting range: one person, eight targets that never shoot back, no rounds, free everything, instant respawn. */
  private startTraining(human: RoomPlayer): void {
    const spots = rangeSpots(this.map, getNav(this.map), this.boxes);
    const modes: DummyMode[] = ['stand', 'stand', 'crouch', 'strafe', 'stand', 'strafe', 'patrol', 'strafe'];
    const bands = [9, 14, 19, 24, 29, 34, 39, 44];
    const chosen: { x: number; z: number }[] = [];
    bands.forEach((band, i) => {
      const near = spots.filter((c) => Math.abs(c.d - band) < 2.5 && chosen.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 6));
      if (!near.length) return;
      const post = near[Math.floor(this.rng.next() * near.length)] as { x: number; z: number };
      chosen.push(post);
      let mode = modes[i] as DummyMode;
      let post2: { x: number; z: number } | null = null;
      if (mode === 'patrol') {
        const walk = spots.filter((c) => Math.hypot(c.x - post.x, c.z - post.z) > 5 && Math.hypot(c.x - post.x, c.z - post.z) < 10);
        post2 = walk.length ? (walk[Math.floor(this.rng.next() * walk.length)] as { x: number; z: number }) : null;
        if (!post2) mode = 'stand';
      }
      const seed = (this.seedBase ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0;
      this.addBot('defenders', 'easy', createDummy(mode, seed, post, post2), `T${i + 1}`);
    });
    human.team = 'attackers';
    this.matchesPlayed++;
    this.roundNo = 1;
    this.roundPhase = 'live';
    this.phaseEnd = 1e9;
    this.liveStart = this.time;
    this.bomb = { state: 'none', carrier: -1, x: 0, y: 0, z: 0, site: null, explodeAt: 0, planter: -1 };
    this.phase = 'match';
    const sp = this.map.spawns.attackers[0] as SpawnPoint;
    for (const p of this.players.values()) {
      p.inMatch = true;
      p.clock = this.time;
      p.money = RULES.maxMoney;
      p.primary = null;
      p.secondary = fullGun('viper');
      if (p.bot?.dummy) this.spawn(p, p.bot.dummy.post.x, p.bot.dummy.post.z, 0);
      else this.spawn(p, sp.x, sp.z, sp.yaw);
    }
    human.pendingInfo = true;
  }

  /** Training: endless ammo and money, and everybody comes back a moment after dying. */
  private stepTraining(): void {
    for (const p of this.players.values()) {
      if (!p.inMatch) continue;
      if (p.alive) {
        p.money = RULES.maxMoney;
        for (const g of [p.primary, p.secondary]) if (g) g.reserve = WEAPONS[g.id].reserve;
      } else if (p.diedAt >= 0 && this.time - p.diedAt >= (p.bot ? 3 : 2.2)) {
        p.diedAt = -1;
        if (p.armor > 0) p.armor = 100;
        if (!p.primary && !p.secondary) p.secondary = fullGun('viper');
        const sp = this.map.spawns.attackers[0] as SpawnPoint;
        if (p.bot?.dummy) this.spawn(p, p.bot.dummy.post.x, p.bot.dummy.post.z, p.mv.yaw);
        else this.spawn(p, sp.x, sp.z, sp.yaw);
      }
    }
  }

  // ------------------------------------------------------------------ per-player simulation

  private applyCommands(p: RoomPlayer): void {
    p.tokens = Math.min(MAX_TOKENS, p.tokens + 1);
    let n = 0;
    while (p.queue.length && p.tokens >= 1 && n < PER_TICK) {
      const c = p.queue.shift() as CmdWithTime;
      p.tokens--;
      n++;
      p.lastSeq = c.seq;
      p.rt = c.rt;
      this.applyCommand(p, c);
    }
    if (n === 0 && p.alive && !p.mv.onGround) {
      // No input arrived (lag): keep gravity going so nobody hangs in the air.
      this.applyCommand(p, { seq: p.lastSeq, mx: 0, mz: 0, yaw: p.mv.yaw, pitch: p.mv.pitch, b: p.buttons & (BTN.CROUCH | BTN.USE), slot: -1, rt: p.rt }, true);
    }
  }

  private frozen(p: RoomPlayer): boolean {
    return this.roundPhase === 'buy' || this.roundPhase === 'half' || p.action !== null;
  }

  private weaponSpeed(p: RoomPlayer): number {
    const id = this.heldWeapon(p);
    return id ? WEAPONS[id].speed : 1;
  }

  heldWeapon(p: RoomPlayer): WeaponId | null {
    if (p.slot === SLOT.PRIMARY) return p.primary ? p.primary.id : null;
    if (p.slot === SLOT.SECONDARY) return p.secondary ? p.secondary.id : null;
    if (p.slot === SLOT.KNIFE) return 'knife';
    return null;
  }

  private gunInHand(p: RoomPlayer): Gun | null {
    if (p.slot === SLOT.PRIMARY) return p.primary;
    if (p.slot === SLOT.SECONDARY) return p.secondary;
    return null;
  }

  private hasSlot(p: RoomPlayer, s: number): boolean {
    switch (s) {
      case SLOT.PRIMARY:
        return p.primary !== null;
      case SLOT.SECONDARY:
        return p.secondary !== null;
      case SLOT.KNIFE:
        return true;
      case SLOT.HE:
        return p.he > 0;
      case SLOT.SMOKE:
        return p.smoke > 0;
      case SLOT.BOMB:
        return p.bomb;
      default:
        return false;
    }
  }

  private selectSlot(p: RoomPlayer, s: Slot): void {
    if (s === p.slot || !this.hasSlot(p, s)) return;
    if (p.slot <= SLOT.KNIFE) p.lastGunSlot = p.slot;
    p.slot = s;
    p.reloadUntil = -1;
    const id = this.heldWeapon(p);
    p.drawUntil = p.clock + (id ? WEAPONS[id].draw : 0.5);
    p.shots = 0;
  }

  private bestSlot(p: RoomPlayer): Slot {
    if (this.hasSlot(p, p.lastGunSlot) && p.lastGunSlot <= SLOT.KNIFE) return p.lastGunSlot;
    if (p.primary) return SLOT.PRIMARY;
    if (p.secondary) return SLOT.SECONDARY;
    return SLOT.KNIFE;
  }

  private applyCommand(p: RoomPlayer, c: CmdWithTime, synthetic = false): void {
    if (!synthetic) p.clock += DT;
    const prev = p.buttons;
    p.buttons = c.b;
    if (!p.alive) {
      // Dead: keep the view direction for spectating, nothing else.
      p.mv.yaw = c.yaw;
      p.mv.pitch = c.pitch;
      return;
    }
    if (c.slot >= 0 && !p.action) this.selectSlot(p, c.slot as Slot);
    const frozen = this.frozen(p);
    const cmd: Cmd = c;
    stepMove(p.mv, cmd, this.boxes, { weaponSpeed: this.weaponSpeed(p), frozen });
    // Keep exactly the numbers the snapshot sends (millimetres): the client's replay then starts from the same state, and a player
    // sliding along a wall is not judged differently on each side because of rounding.
    quantizeMove(p.mv);
    if (p.mv.y < -12) {
      // Fell out of the world (should not happen; the map is closed): back to spawn instead of dying.
      const sp = this.map.spawns[p.team][0] as SpawnPoint;
      p.mv = newMoveState(sp.x, 0, sp.z, sp.yaw);
    }
    if (synthetic) return;

    // Recovery.
    const def = this.heldDef(p);
    if (def) p.bloom = Math.max(0, p.bloom - def.recover * DT);
    // The spray pattern unwinds when the trigger rests (a few shots' worth per interval), like the view kick on screen.
    if (def && p.shots > 0 && p.clock - p.lastShot > def.interval * 1.15) p.shots = Math.max(0, p.shots - DT / Math.max(0.04, def.interval * 0.75));

    this.updateReload(p);
    const pressed = (b: number) => (c.b & b) !== 0 && (prev & b) === 0;
    const held = (b: number) => (c.b & b) !== 0;

    // Plant / defuse.
    if (held(BTN.USE)) this.tryAction(p);
    else this.cancelAction(p);
    if (p.action) return;

    if (this.roundPhase === 'buy' || this.roundPhase === 'half') return;

    if (pressed(BTN.RELOAD)) this.startReload(p);

    if (p.slot === SLOT.HE || p.slot === SLOT.SMOKE) {
      if (pressed(BTN.FIRE) || pressed(BTN.ALT)) this.throwGrenade(p, c, held(BTN.ALT));
      return;
    }
    if (p.slot === SLOT.BOMB) return;
    if (!def) return;
    if (p.clock < p.drawUntil || p.clock < p.nextFire) return;

    if (def.cls === 'melee') {
      if (held(BTN.ALT)) this.knife(p, c, true);
      else if (held(BTN.FIRE)) this.knife(p, c, false);
      return;
    }
    const gun = this.gunInHand(p);
    if (!gun) return;
    const wantFire = def.auto ? held(BTN.FIRE) : pressed(BTN.FIRE);
    if (!wantFire) return;
    if (gun.mag <= 0) {
      this.startReload(p);
      return;
    }
    if (p.reloadUntil >= 0) {
      // Shotguns can stop loading shells to fire.
      if (def.shellReload && gun.mag > 0) p.reloadUntil = -1;
      else return;
    }
    this.fire(p, c, def, gun);
  }

  private heldDef(p: RoomPlayer): WeaponDef | null {
    const id = this.heldWeapon(p);
    return id ? WEAPONS[id] : null;
  }

  private startReload(p: RoomPlayer): void {
    const gun = this.gunInHand(p);
    if (!gun || p.reloadUntil >= 0) return;
    const def = WEAPONS[gun.id];
    if (gun.mag >= def.mag || gun.reserve <= 0) return;
    p.reloadUntil = p.clock + def.reload;
    p.shots = 0;
    this.globalEvents.push({ k: 'reload', p: p.id, w: gun.id });
  }

  private updateReload(p: RoomPlayer): void {
    if (p.reloadUntil < 0 || p.clock < p.reloadUntil) return;
    const gun = this.gunInHand(p);
    if (!gun) {
      p.reloadUntil = -1;
      return;
    }
    const def = WEAPONS[gun.id];
    if (def.shellReload) {
      if (gun.reserve > 0 && gun.mag < def.mag) {
        gun.mag++;
        gun.reserve--;
      }
      p.reloadUntil = gun.mag < def.mag && gun.reserve > 0 ? p.clock + def.reload : -1;
      return;
    }
    const need = def.mag - gun.mag;
    const take = Math.min(need, gun.reserve);
    gun.mag += take;
    gun.reserve -= take;
    p.reloadUntil = -1;
  }

  private eye(p: RoomPlayer): V3 {
    return { x: p.mv.x, y: p.mv.y + eyeHeight(p.mv), z: p.mv.z };
  }

  /** Where `q` was at server tick `rt` (lag compensation), from the history ring. */
  private histAt(q: RoomPlayer, rt: number): Hist | null {
    const h = q.hist;
    const last = h.at(-1);
    if (!last) return null;
    if (rt >= last.tick) return last;
    for (let i = h.length - 1; i > 0; i--) {
      const b = h[i] as Hist;
      const a = h[i - 1] as Hist;
      if (rt >= a.tick && rt <= b.tick) {
        const t = (rt - a.tick) / Math.max(1, b.tick - a.tick);
        if (!a.alive || !b.alive) return t < 0.5 ? a : b;
        return { tick: rt, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, crouch: a.crouch + (b.crouch - a.crouch) * t, alive: true };
      }
    }
    return h[0] ?? null;
  }

  private compensatedTick(p: RoomPlayer): number {
    return Math.max(this.tick - LAG_COMP_TICKS, Math.min(this.tick, p.rt));
  }

  private fire(p: RoomPlayer, c: CmdWithTime, def: WeaponDef, gun: Gun): void {
    gun.mag--;
    p.nextFire = p.clock + def.interval;
    p.lastShot = p.clock;
    p.firedAt = this.time;
    const speed01 = groundSpeed(p.mv) / SPEED_RUN;
    const aiming = (c.b & BTN.AIM) !== 0;
    const inacc = inaccuracy(def, { speed01, air: !p.mv.onGround, crouch: p.mv.crouch, aiming, bloom: p.bloom });
    const n = Math.floor(p.shots);
    const [ry, rp] = recoilOffset(def, n);
    p.shots = n + 1;
    p.bloom += def.bloom;
    const eye = this.eye(p);
    const rt = this.compensatedTick(p);
    const targets: { q: RoomPlayer; h: Hist }[] = [];
    for (const q of this.players.values()) {
      if (q === p || !q.alive || !q.inMatch || q.team === p.team) continue;
      const h = this.histAt(q, rt);
      if (h && h.alive) targets.push({ q, h });
    }
    const ends: [number, number, number, number][] = [];
    const dealt = new Map<number, { raw: number; group: HitGroup; head: boolean }>();
    for (let i = 0; i < def.pellets; i++) {
      const d = spreadDir(p.mv.yaw - ry, p.mv.pitch + rp, inacc, this.rng.next(), this.rng.next());
      const glass: number[] = [];
      const w = rayWorld(this.boxes, eye, d, def.range, this.brokenGlass, glass);
      let maxT = w ? w.t : def.range;
      let hit: { q: RoomPlayer; group: HitGroup; t: number } | null = null;
      for (const tg of targets) {
        for (const hb of playerHitBoxes(tg.h.x, tg.h.y, tg.h.z, tg.h.crouch)) {
          const t = rayBox(eye, d, hb.min, hb.max, maxT);
          if (t >= 0 && t < maxT) {
            maxT = t;
            hit = { q: tg.q, group: hb.group, t };
          }
        }
      }
      for (const gid of glass) this.breakGlass(gid, eye, d, maxT);
      const end: [number, number, number, number] = [q2(eye.x + d.x * maxT), q2(eye.y + d.y * maxT), q2(eye.z + d.z * maxT), hit ? 1 : w ? 0 : 3];
      ends.push(end);
      if (hit) {
        const raw = rangedDamage(def, hit.t) * GROUP_MULT[hit.group] * (hit.group === 'head' ? def.headMult : 1);
        const prevD = dealt.get(hit.q.id);
        if (prevD) {
          prevD.raw += raw;
          if (hit.group === 'head') prevD.head = true;
        } else dealt.set(hit.q.id, { raw, group: hit.group, head: hit.group === 'head' });
      }
    }
    const muzzle: [number, number, number] = [q2(eye.x), q2(eye.y), q2(eye.z)];
    this.globalEvents.push({ k: 'shot', p: p.id, w: def.id, o: muzzle, h: ends });
    for (const [qid, dmg] of dealt) {
      const q = this.players.get(qid);
      if (q) this.damage(q, p, dmg.raw, dmg.group, def.armorPen, def.id, dmg.head);
    }
  }

  private breakGlass(id: number, eye: V3, d: V3, t: number): void {
    if (this.brokenGlass.has(id)) return;
    this.brokenGlass.add(id);
    const at = { x: eye.x + d.x * t, y: eye.y + d.y * t, z: eye.z + d.z * t };
    // Find the window's centre for the shatter effect.
    for (const b of this.boxes)
      if (b.glass === id) {
        at.x = (b.min[0] + b.max[0]) / 2;
        at.y = (b.min[1] + b.max[1]) / 2;
        at.z = (b.min[2] + b.max[2]) / 2;
        break;
      }
    this.globalEvents.push({ k: 'glass', id, x: q2(at.x), y: q2(at.y), z: q2(at.z) });
  }

  private knife(p: RoomPlayer, c: CmdWithTime, heavy: boolean): void {
    p.nextFire = p.clock + (heavy ? KNIFE_HEAVY.interval : WEAPONS.knife.interval);
    p.firedAt = this.time;
    const range = heavy ? KNIFE_HEAVY.range : WEAPONS.knife.range;
    const eye = this.eye(p);
    const rt = this.compensatedTick(p);
    let best: { q: RoomPlayer; t: number; group: HitGroup } | null = null;
    for (const off of [0, -0.14, 0.14]) {
      const d = spreadDir(p.mv.yaw + off, p.mv.pitch, 0, 0, 0);
      const w = rayWorld(this.boxes, eye, d, range, this.brokenGlass);
      const maxT = w ? w.t : range;
      for (const q of this.players.values()) {
        if (q === p || !q.alive || q.team === p.team || !q.inMatch) continue;
        const h = this.histAt(q, rt);
        if (!h || !h.alive) continue;
        for (const hb of playerHitBoxes(h.x, h.y, h.z, h.crouch)) {
          const t = rayBox(eye, d, hb.min, hb.max, maxT);
          if (t >= 0 && (!best || t < best.t)) best = { q, t, group: hb.group };
        }
      }
    }
    this.globalEvents.push({ k: 'knife', p: p.id, heavy, hit: best !== null });
    if (!best) return;
    let raw = heavy ? KNIFE_HEAVY.damage : WEAPONS.knife.damage;
    // From behind: the victim faces away from the attacker.
    const fx = -Math.sin(best.q.mv.yaw);
    const fz = -Math.cos(best.q.mv.yaw);
    const tx = best.q.mv.x - p.mv.x;
    const tz = best.q.mv.z - p.mv.z;
    const tl = Math.hypot(tx, tz) || 1;
    const behind = (fx * tx + fz * tz) / tl > 0.5;
    if (heavy && behind) raw = KNIFE_HEAVY.backstab;
    this.damage(best.q, p, raw, best.group === 'head' ? 'head' : 'chest', WEAPONS.knife.armorPen, 'knife', false);
  }

  private throwGrenade(p: RoomPlayer, c: CmdWithTime, roll: boolean): void {
    if (p.clock < p.drawUntil) return;
    const kind = p.slot === SLOT.HE ? 'he' : 'smoke';
    if (kind === 'he') p.he--;
    else p.smoke--;
    const pitch = roll ? Math.min(c.pitch, -0.2) : c.pitch + 0.12;
    const d = spreadDir(c.yaw, pitch, 0, 0, 0);
    const eye = this.eye(p);
    const speed = roll ? GRENADE_ROLL_SPEED : GRENADE_SPEED;
    let sx = eye.x + d.x * 0.35;
    let sy = eye.y + d.y * 0.35 - 0.1;
    let sz = eye.z + d.z * 0.35;
    if (!lineOfSight(this.boxes, eye, { x: sx, y: sy, z: sz })) {
      sx = eye.x;
      sy = eye.y - 0.1;
      sz = eye.z;
    }
    this.grenades.push({
      id: this.nextObj++,
      kind,
      owner: p.id,
      x: sx,
      y: sy,
      z: sz,
      vx: d.x * speed + p.mv.vx * 0.6,
      vy: d.y * speed + p.mv.vy * 0.4,
      vz: d.z * speed + p.mv.vz * 0.6,
      age: 0,
      cloud: 0,
      bounced: false,
      rest: false,
    });
    this.globalEvents.push({ k: 'throw', p: p.id, g: kind });
    const next = this.hasSlot(p, p.slot) ? p.slot : this.bestSlot(p);
    if (next !== p.slot) this.selectSlot(p, next);
    else p.drawUntil = p.clock + 0.6;
  }

  /** Damage to `q` from `from` (null: the world). Handles armour, death, money, assists and events. */
  private damage(q: RoomPlayer, from: RoomPlayer | null, raw: number, group: HitGroup, armorPen: number, weapon: WeaponId | 'he' | 'bomb', headshot: boolean): void {
    if (!q.alive) return;
    const dmg = applyArmor(raw, group, armorPen, q.armor, q.helmet);
    const health = Math.min(q.hp, Math.max(1, dmg.health));
    q.hp -= health;
    q.armor = Math.max(0, q.armor - dmg.armor);
    if (q.armor === 0) q.helmet = false;
    if (from && from !== q) {
      from.damage += health;
      q.roundDamage.set(from.id, (q.roundDamage.get(from.id) ?? 0) + health);
      from.events.push({ k: 'hit', hs: headshot, d: health, kill: q.hp <= 0 });
    }
    const src = from ?? q;
    q.events.push({ k: 'hurt', x: q2(src.mv.x), z: q2(src.mv.z), d: health });
    if (q.hp <= 0) this.kill(q, from, weapon, headshot);
  }

  private kill(q: RoomPlayer, from: RoomPlayer | null, weapon: WeaponId | 'he' | 'bomb', headshot: boolean): void {
    q.hp = 0;
    q.alive = false;
    q.diedAt = this.time;
    q.deaths++;
    this.cancelAction(q);
    if (q.bomb) this.dropBomb(q);
    // On the shooting range nobody loses their gear: it all comes back with the respawn.
    if (this.mode !== 'training') {
      this.dropGun(q);
      q.he = q.smoke = 0;
      q.kit = false;
    }
    let assist = -1;
    for (const [aid, d] of q.roundDamage) {
      if (from && aid === from.id) continue;
      const a = this.players.get(aid);
      if (a && d >= ASSIST_DAMAGE && a.team !== q.team) {
        a.assists++;
        a.score += SCORE.assist;
        assist = aid;
        break;
      }
    }
    if (from && from !== q && from.team !== q.team) {
      from.kills++;
      from.roundKills++;
      from.score += SCORE.kill;
      const reward = weapon === 'he' ? 300 : weapon === 'bomb' ? 0 : WEAPONS[weapon].killReward;
      from.money = addMoney(from.money, reward);
    }
    this.globalEvents.push({ k: 'kill', a: from ? from.id : -1, v: q.id, w: weapon, hs: headshot, ast: assist });
  }

  private dropGun(p: RoomPlayer): void {
    const gun = p.primary ?? p.secondary;
    if (!gun) return;
    if (gun === p.primary) p.primary = null;
    else p.secondary = null;
    this.items.push({ id: this.nextObj++, kind: gun.id, gun: { ...gun }, x: p.mv.x, y: p.mv.y, z: p.mv.z });
  }

  private dropCurrent(p: RoomPlayer): void {
    if (!p.alive) return;
    if (p.slot === SLOT.BOMB && p.bomb) {
      this.dropBomb(p, true);
      this.selectSlot(p, this.bestSlot(p));
      return;
    }
    const gun = this.gunInHand(p);
    if (!gun) return;
    const d = spreadDir(p.mv.yaw, 0, 0, 0, 0);
    // Thrown a step forward (if there is room), so the dropper does not pick it up again at once.
    const tx = p.mv.x + d.x * 1.6;
    const tz = p.mv.z + d.z * 1.6;
    const clear = lineOfSight(this.boxes, { x: p.mv.x, y: p.mv.y + 0.5, z: p.mv.z }, { x: tx, y: p.mv.y + 0.5, z: tz });
    this.items.push({ id: this.nextObj++, kind: gun.id, gun: { ...gun }, x: clear ? tx : p.mv.x, y: p.mv.y, z: clear ? tz : p.mv.z });
    if (p.slot === SLOT.PRIMARY) p.primary = null;
    else p.secondary = null;
    p.reloadUntil = -1;
    this.selectSlot(p, this.bestSlot(p));
  }

  private dropBomb(p: RoomPlayer, forward = false): void {
    p.bomb = false;
    let x = p.mv.x;
    let z = p.mv.z;
    if (forward) {
      const d = spreadDir(p.mv.yaw, 0, 0, 0, 0);
      const tx = x + d.x * 1.6;
      const tz = z + d.z * 1.6;
      if (lineOfSight(this.boxes, { x, y: p.mv.y + 0.5, z }, { x: tx, y: p.mv.y + 0.5, z: tz })) {
        x = tx;
        z = tz;
      }
    }
    this.bomb = { ...this.bomb, state: 'dropped', carrier: -1, x, y: p.mv.y, z };
    if (p.slot === SLOT.BOMB) p.slot = this.bestSlot(p);
  }

  private updatePickups(): void {
    for (const p of this.players.values()) {
      if (!p.alive || !p.inMatch) continue;
      if (this.bomb.state === 'dropped' && p.team === 'attackers' && Math.hypot(p.mv.x - this.bomb.x, p.mv.z - this.bomb.z) < PICKUP_R && Math.abs(p.mv.y - this.bomb.y) < 1.5) {
        p.bomb = true;
        this.bomb = { ...this.bomb, state: 'carried', carrier: p.id };
        p.events.push({ k: 'pickup', p: p.id, item: 'bomb' });
      }
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i] as Item;
        if (Math.hypot(p.mv.x - it.x, p.mv.z - it.z) > PICKUP_R || Math.abs(p.mv.y - it.y) > 1.5) continue;
        const primary = WEAPONS[it.kind].slot === 'primary';
        if (primary ? p.primary : p.secondary) continue;
        if (primary) p.primary = it.gun;
        else p.secondary = it.gun;
        this.items.splice(i, 1);
        p.events.push({ k: 'pickup', p: p.id, item: it.kind });
      }
    }
  }

  // ------------------------------------------------------------------ buying

  canBuy(p: RoomPlayer): boolean {
    if (!p.alive || this.phase !== 'match') return false;
    if (this.mode === 'training') return true;
    const inTime = this.roundPhase === 'buy' || (this.roundPhase === 'live' && this.time - this.liveStart < RULES.buyTimeAfter);
    return inTime && inRect(this.map.buyZones[p.team], p.mv.x, p.mv.z);
  }

  private buy(p: RoomPlayer, item: BuyItem): void {
    const reply = (ok: boolean, why: 'money' | 'zone' | 'time' | 'team' | 'owned' | null): void => {
      p.events.push({ k: 'buy', item, ok, why });
    };
    if (!p.alive) return reply(false, 'time');
    // The shooting range sells everything, everywhere, for nothing.
    const free = this.mode === 'training';
    const inTime = this.roundPhase === 'buy' || (this.roundPhase === 'live' && this.time - this.liveStart < RULES.buyTimeAfter);
    if (!free && !inTime) return reply(false, 'time');
    if (!free && !inRect(this.map.buyZones[p.team], p.mv.x, p.mv.z)) return reply(false, 'zone');
    if (!free && !canTeamBuy(p.team, item)) return reply(false, 'team');
    let price: number;
    if (item === 'kevlar') {
      if (p.armor >= 100) return reply(false, 'owned');
      price = EQUIPMENT.kevlar.price;
    } else if (item === 'kevlar_helmet') {
      if (p.armor >= 100 && p.helmet) return reply(false, 'owned');
      price = p.armor >= 100 ? EQUIPMENT.helmet.price : EQUIPMENT.kevlar.price + EQUIPMENT.helmet.price;
    } else if (item === 'kit') {
      if (p.kit) return reply(false, 'owned');
      price = EQUIPMENT.kit.price;
    } else if (item === 'he' || item === 'smoke') {
      if ((item === 'he' ? p.he : p.smoke) >= 1) return reply(false, 'owned');
      price = GRENADES[item].price;
    } else {
      const def = WEAPONS[item];
      const cur = def.slot === 'primary' ? p.primary : p.secondary;
      if (cur && cur.id === item) return reply(false, 'owned');
      price = def.price;
    }
    if (!free && p.money < price) return reply(false, 'money');
    if (!free) p.money -= price;
    if (item === 'kevlar') p.armor = 100;
    else if (item === 'kevlar_helmet') {
      p.armor = 100;
      p.helmet = true;
    } else if (item === 'kit') p.kit = true;
    else if (item === 'he') p.he = 1;
    else if (item === 'smoke') p.smoke = 1;
    else {
      const def = WEAPONS[item];
      if (def.slot === 'primary') {
        if (p.primary) this.dropSlot(p, SLOT.PRIMARY);
        p.primary = fullGun(item);
        this.selectSlot(p, SLOT.PRIMARY);
      } else {
        if (p.secondary) this.dropSlot(p, SLOT.SECONDARY);
        p.secondary = fullGun(item);
        this.selectSlot(p, SLOT.SECONDARY);
      }
    }
    reply(true, null);
  }

  /** Buying over a weapon drops the old one at the buyer's feet (a teammate can take it). */
  private dropSlot(p: RoomPlayer, s: Slot): void {
    const gun = s === SLOT.PRIMARY ? p.primary : p.secondary;
    if (!gun) return;
    this.items.push({ id: this.nextObj++, kind: gun.id, gun: { ...gun }, x: p.mv.x + 0.01, y: p.mv.y, z: p.mv.z + 0.01 });
    if (s === SLOT.PRIMARY) p.primary = null;
    else p.secondary = null;
    // Do not pick it straight back up: move it slightly behind.
    const it = this.items[this.items.length - 1] as Item;
    const d = spreadDir(p.mv.yaw + Math.PI, 0, 0, 0, 0);
    const bx = p.mv.x + d.x * 1.3;
    const bz = p.mv.z + d.z * 1.3;
    if (lineOfSight(this.boxes, { x: p.mv.x, y: p.mv.y + 0.4, z: p.mv.z }, { x: bx, y: p.mv.y + 0.4, z: bz })) {
      it.x = bx;
      it.z = bz;
    }
  }

  // ------------------------------------------------------------------ bomb

  private tryAction(p: RoomPlayer): void {
    if (p.action || !p.alive || !p.mv.onGround) return;
    if (p.team === 'attackers' && p.bomb && this.roundPhase === 'live') {
      const site = siteAt(this.map, p.mv.x, p.mv.z, p.mv.y);
      if (!site) return;
      p.action = { k: 'plant', start: this.time, dur: RULES.plantTime };
      p.slot = SLOT.BOMB;
      this.globalEvents.push({ k: 'planting', p: p.id });
    } else if (p.team === 'defenders' && this.bomb.state === 'planted' && this.roundPhase === 'planted') {
      const d = Math.hypot(p.mv.x - this.bomb.x, p.mv.z - this.bomb.z);
      if (d > RULES.defuseRange || Math.abs(p.mv.y - this.bomb.y) > 1.6) return;
      // One defuser at a time.
      for (const o of this.players.values()) if (o !== p && o.action && o.action.k === 'defuse') return;
      p.action = { k: 'defuse', start: this.time, dur: p.kit ? RULES.defuseKitTime : RULES.defuseTime };
      this.globalEvents.push({ k: 'defusing', p: p.id, kit: p.kit });
    }
  }

  private cancelAction(p: RoomPlayer): void {
    if (!p.action) return;
    if (p.action.k === 'plant') p.slot = this.hasSlot(p, p.lastGunSlot) ? p.lastGunSlot : this.bestSlot(p);
    p.action = null;
  }

  private updateActions(): void {
    for (const p of this.players.values()) {
      const a = p.action;
      if (!a) continue;
      if (!p.alive || !p.connected) {
        this.cancelAction(p);
        continue;
      }
      if (this.time - a.start < a.dur) continue;
      p.action = null;
      if (a.k === 'plant') {
        if (!p.bomb || this.roundPhase !== 'live') continue;
        const site = siteAt(this.map, p.mv.x, p.mv.z, p.mv.y);
        if (!site) continue;
        p.bomb = false;
        p.slot = this.bestSlot(p);
        p.drawUntil = p.clock + 0.5;
        p.money = addMoney(p.money, RULES.plantReward);
        p.score += SCORE.plant;
        this.bomb = { state: 'planted', carrier: -1, x: p.mv.x, y: p.mv.y, z: p.mv.z, site, explodeAt: this.time + RULES.bombTime, planter: p.id };
        this.roundPhase = 'planted';
        this.phaseEnd = this.bomb.explodeAt;
        this.globalEvents.push({ k: 'plant', site, p: p.id });
      } else {
        if (this.bomb.state !== 'planted') continue;
        this.bomb = { ...this.bomb, state: 'defused' };
        p.money = addMoney(p.money, RULES.defuseReward);
        p.score += SCORE.defuse;
        this.lastDefuser = p.id;
        this.globalEvents.push({ k: 'defused', p: p.id });
        if (this.roundPhase === 'planted') this.endRound('defenders', 'defuse');
      }
    }
  }

  private updateBomb(): void {
    const b = this.bomb;
    if (b.state === 'carried') {
      const c = this.players.get(b.carrier);
      if (!c || !c.alive || !c.bomb) {
        this.bomb = { ...b, state: 'dropped', carrier: -1 };
        return;
      }
      b.x = c.mv.x;
      b.y = c.mv.y;
      b.z = c.mv.z;
    } else if (b.state === 'planted' && this.time >= b.explodeAt) {
      b.state = 'exploded';
      this.globalEvents.push({ k: 'explode', x: q2(b.x), y: q2(b.y), z: q2(b.z) });
      const planter = this.players.get(b.planter) ?? null;
      for (const q of this.players.values()) {
        if (!q.alive) continue;
        const d = Math.hypot(q.mv.x - b.x, q.mv.y - b.y, q.mv.z - b.z);
        const dmg = bombDamage(d);
        if (dmg > 0) this.damage(q, q.team === 'attackers' ? null : planter, dmg, 'chest', 1, 'bomb', false);
      }
      if (this.roundPhase === 'planted') this.endRound('attackers', 'bomb');
    }
  }

  // ------------------------------------------------------------------ grenades

  private updateGrenades(): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i] as GrenadeState;
      const glass = stepGrenade(g, this.boxes, DT, this.brokenGlass);
      if (glass >= 0) this.breakGlass(glass, { x: g.x, y: g.y, z: g.z }, { x: 0, y: 0, z: 0 }, 0);
      const def = GRENADES[g.kind];
      if (g.kind === 'he' && g.age >= def.fuse) {
        this.grenades.splice(i, 1);
        this.explodeHe(g);
      } else if (g.kind === 'smoke' && g.age >= def.fuse && (g.rest || g.age >= def.fuse + 1.2)) {
        this.grenades.splice(i, 1);
        this.smokes.push({ x: g.x, y: g.y, z: g.z, until: this.time + def.duration, r: def.radius });
        this.globalEvents.push({ k: 'smoke', x: q2(g.x), y: q2(g.y), z: q2(g.z) });
      } else if (g.age > 12) this.grenades.splice(i, 1);
    }
    this.smokes = this.smokes.filter((s) => s.until > this.time);
  }

  private explodeHe(g: GrenadeState): void {
    this.globalEvents.push({ k: 'boom', x: q2(g.x), y: q2(g.y), z: q2(g.z) });
    const owner = this.players.get(g.owner) ?? null;
    const at = { x: g.x, y: g.y + 0.15, z: g.z };
    for (const q of this.players.values()) {
      if (!q.alive) continue;
      if (owner && q !== owner && q.team === owner.team) continue;
      const chest = { x: q.mv.x, y: q.mv.y + 1.1, z: q.mv.z };
      const d = Math.hypot(chest.x - at.x, chest.y - at.y, chest.z - at.z);
      const raw = blastDamage(GRENADES.he.damage, GRENADES.he.radius, d);
      if (raw <= 0) continue;
      if (!lineOfSight(this.boxes, at, chest) && !lineOfSight(this.boxes, at, { x: q.mv.x, y: q.mv.y + 0.3, z: q.mv.z })) continue;
      this.damage(q, owner, raw, 'chest', 0.57, 'he', false);
    }
  }

  // ------------------------------------------------------------------ snapshots

  private recordHistory(): void {
    for (const p of this.players.values()) {
      p.hist.push({ tick: this.tick, x: p.mv.x, y: p.mv.y, z: p.mv.z, crouch: p.mv.crouch, alive: p.alive });
      if (p.hist.length > HISTORY) p.hist.shift();
    }
  }

  private smokeBlocks(a: V3, b: V3): boolean {
    for (const s of this.smokes) {
      // Distance from the smoke centre (raised a bit) to the segment.
      const cx = s.x;
      const cy = s.y + 1.2;
      const cz = s.z;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const l2 = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy + (cz - a.z) * dz) / l2));
      const px = a.x + dx * t - cx;
      const py = a.y + dy * t - cy;
      const pz = a.z + dz * t - cz;
      // Only the dense core blocks (the edge of a cloud is see-through on screen as well).
      if (px * px + py * py * 0.5 + pz * pz < (s.r * 0.8) ** 2) return true;
    }
    return false;
  }

  /** Could `viewer` possibly see `q`? A few rays from the eye to the head, chest and feet (and slightly ahead of where q moves). */
  private canSee(viewer: RoomPlayer, q: RoomPlayer): boolean {
    const eye = this.eye(viewer);
    const lead = 0.18;
    const pts = [0.3, 1.1, eyeHeight(q.mv) + 0.1];
    for (const ahead of [0, lead]) {
      const x = q.mv.x + q.mv.vx * ahead;
      const z = q.mv.z + q.mv.vz * ahead;
      for (const h of pts) {
        for (const side of [-0.28, 0.28]) {
          // Sideways offset across the line of sight: shoulders visible past a corner.
          const dx = x - eye.x;
          const dz = z - eye.z;
          const l = Math.hypot(dx, dz) || 1;
          const target = { x: x + (-dz / l) * side, y: q.mv.y + h, z: z + (dx / l) * side };
          if (lineOfSight(this.boxes, eye, target) && !this.smokeBlocks(eye, target)) return true;
        }
      }
    }
    return false;
  }

  private computeVisibility(): void {
    this.spotted.clear();
    const alive = [...this.players.values()].filter((p) => p.inMatch && p.alive);
    // Computer players need no visibility sets (they have no screen), except to show a dead person what their bot teammates see.
    const watched: Record<Team, boolean> = { attackers: false, defenders: false };
    for (const p of this.players.values()) if (!p.bot && p.inMatch && !p.alive) watched[p.team] = true;
    for (const v of this.players.values()) {
      if (v.bot && !watched[v.team]) {
        this.visible.set(v.id, new Set());
        continue;
      }
      const set = new Set<number>();
      if (v.inMatch && v.alive) {
        for (const q of alive) {
          if (q.team === v.team) continue;
          const d = Math.hypot(q.mv.x - v.mv.x, q.mv.z - v.mv.z);
          const loud = (this.time - q.firedAt < 1.5 && d < 70) || (groundSpeed(q.mv) > SPEED_RUN * 0.8 && d < 20) || d < 5;
          if (this.canSee(v, q)) {
            set.add(q.id);
            this.spotted.add(q.id);
          } else if (loud) set.add(q.id);
        }
      }
      this.visible.set(v.id, set);
    }
    // Dead players and players outside the match see what their living teammates see.
    for (const v of this.players.values()) {
      if ((v.inMatch && v.alive) || v.bot) continue;
      const set = this.visible.get(v.id) as Set<number>;
      for (const o of this.players.values()) if (o.team === v.team && o.alive) for (const id of this.visible.get(o.id) ?? []) set.add(id);
    }
  }

  private flags(q: RoomPlayer, viewer: RoomPlayer): number {
    let f = 0;
    if (q.alive) f |= PF.ALIVE;
    if (q.mv.onGround) f |= PF.ON_GROUND;
    if (q.buttons & BTN.AIM) f |= PF.AIM;
    if (q.reloadUntil >= 0) f |= PF.RELOAD;
    if (q.action && q.action.k === 'plant') f |= PF.PLANT;
    if (q.action && q.action.k === 'defuse') f |= PF.DEFUSE;
    if (q.bomb && q.team === viewer.team) f |= PF.BOMB;
    if (this.spotted.has(q.id)) f |= PF.SPOTTED;
    if (q.buttons & BTN.SPRINT && groundSpeed(q.mv) > SPEED_RUN) f |= PF.SPRINT;
    if (q.connected) f |= PF.CONNECTED;
    if (this.time - q.firedAt < 0.12) f |= PF.FIRE;
    return f;
  }

  private heldIndex(p: RoomPlayer): number {
    if (p.slot === SLOT.HE) return HELD.indexOf('he');
    if (p.slot === SLOT.SMOKE) return HELD.indexOf('smoke');
    if (p.slot === SLOT.BOMB) return HELD.indexOf('bomb');
    const w = this.heldWeapon(p);
    return w ? HELD.indexOf(w) : HELD.indexOf('knife');
  }

  private meState(p: RoomPlayer): MeState {
    const m = p.mv;
    const pg = p.primary;
    const sg = p.secondary;
    let rl = -1;
    if (p.reloadUntil >= 0) {
      const gun = this.gunInHand(p);
      const dur = gun ? WEAPONS[gun.id].reload : 1;
      rl = Math.max(0, Math.min(1, 1 - (p.reloadUntil - p.clock) / dur));
    }
    return {
      mv: [q3(m.x), q3(m.y), q3(m.z), q3(m.vx), q3(m.vy), q3(m.vz), m.onGround ? 1 : 0, q3(m.crouch), q3(m.air)],
      hp: p.hp,
      ar: p.armor,
      hm: p.helmet,
      kit: p.kit,
      money: p.money,
      alive: p.alive,
      slot: p.slot,
      inv: [pg ? pg.id : '', pg ? pg.mag : 0, pg ? pg.reserve : 0, sg ? sg.id : '', sg ? sg.mag : 0, sg ? sg.reserve : 0, p.he, p.smoke, p.bomb ? 1 : 0],
      rl: q2(rl),
      act: p.action ? { k: p.action.k, p: q2(Math.min(1, (this.time - p.action.start) / p.action.dur)) } : null,
      sh: Math.floor(p.shots),
      canBuy: this.canBuy(p),
    };
  }

  private roundWire(): RoundWire {
    const buyLeft = this.roundPhase === 'buy' ? this.phaseEnd - this.time + RULES.buyTimeAfter : this.roundPhase === 'live' ? RULES.buyTimeAfter - (this.time - this.liveStart) : 0;
    return {
      n: this.roundNo,
      ph: this.roundPhase,
      tl: Math.max(0, Math.round((this.phaseEnd - this.time) * 10) / 10),
      sa: this.score.attackers,
      sd: this.score.defenders,
      site: this.bomb.state === 'planted' || this.bomb.state === 'defused' || this.bomb.state === 'exploded' ? this.bomb.site : null,
      win: this.roundWinner,
      why: this.roundWhy,
      bt: Math.max(0, Math.round(buyLeft * 10) / 10),
    };
  }

  private bombWire(viewer: RoomPlayer): BombWire {
    const b = this.bomb;
    const states = { carried: 0, dropped: 1, planted: 2, defused: 3, exploded: 4, none: 5 } as const;
    // Defenders do not learn who carries the bomb or where a dropped one lies (unless they could see it).
    if (viewer.team === 'defenders' && (b.state === 'carried' || b.state === 'dropped')) {
      if (b.state === 'dropped' && viewer.alive && lineOfSight(this.boxes, this.eye(viewer), { x: b.x, y: b.y + 0.15, z: b.z }))
        return [1, q2(b.x), q2(b.y), q2(b.z), -1];
      return [5, 0, 0, 0, -1];
    }
    return [states[b.state], q2(b.x), q2(b.y), q2(b.z), b.state === 'carried' ? b.carrier : -1];
  }

  private sendSnapshots(): void {
    this.computeVisibility();
    const r = this.roundWire();
    const g: GrenadeWire[] = this.grenades.map((n) => [n.id, n.kind === 'he' ? 0 : 1, q2(n.x), q2(n.y), q2(n.z)]);
    const sm: SmokeWire[] = this.smokes.map((s) => [q2(s.x), q2(s.y), q2(s.z), Math.round(s.until - this.time)]);
    const it: ItemWire[] = this.items.map((i) => [i.id, HELD.indexOf(i.kind), q2(i.x), q2(i.y), q2(i.z)]);
    const withScores = this.tick % 15 === 0;
    const ping = this.tick % (TICK_HZ * 2) === 0;
    const global = this.globalEvents;
    this.globalEvents = [];
    const teamEv = this.teamEvents;
    this.teamEvents = { attackers: [], defenders: [] };
    for (const v of this.players.values()) {
      if (!v.connected || v.bot) {
        v.events = [];
        continue;
      }
      if (!v.inMatch) continue;
      const vis = this.visible.get(v.id) ?? new Set<number>();
      const p: WirePlayer[] = [];
      for (const q of this.players.values()) {
        if (q === v || !q.inMatch) continue;
        const show = q.team === v.team || vis.has(q.id) || !q.alive || this.phase === 'over';
        if (!show) continue;
        const enemyDeadOrHidden = q.team !== v.team;
        p.push([
          q.id,
          q2(q.mv.x),
          q2(q.mv.y),
          q2(q.mv.z),
          q3(q.mv.yaw),
          q3(q.mv.pitch),
          q2(q.mv.crouch),
          this.flags(q, v),
          this.heldIndex(q),
          enemyDeadOrHidden ? -1 : q.hp,
        ]);
      }
      const snap = {
        t: 's' as const,
        k: this.tick,
        a: v.lastSeq,
        me: this.meState(v),
        p,
        r,
        b: this.bombWire(v),
        g,
        sm,
        it,
        e: [...global, ...teamEv[v.team], ...v.events],
        sb: withScores ? this.scoreWire(v) : undefined,
      };
      v.events = [];
      if (!snap.sb) delete snap.sb;
      this.out(v.id, snap);
      if (ping) this.out(v.id, { t: 'ping', s: Math.round(this.time * 1000) });
    }
  }

  private scoreWire(viewer: RoomPlayer): ScoreWire[] {
    return [...this.players.values()]
      .filter((p) => p.inMatch)
      .map((p) => [p.id, p.kills, p.deaths, p.assists, p.score, p.ping, p.team === viewer.team ? p.money : -1, p.alive ? 1 : 0, p.mvps, p.damage]);
  }

  // ------------------------------------------------------------------ test helpers (read-only views)

  debugPlayer(id: number): Readonly<RoomPlayer> | undefined {
    return this.players.get(id);
  }

  debugBomb(): Readonly<BombState> {
    return this.bomb;
  }
}
