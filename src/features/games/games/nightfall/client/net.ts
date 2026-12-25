import { create } from 'zustand';

import type { Box, MapChoice, MapId, Team } from '../engine/map.ts';
import { MAP_IDS, collisionBoxes, mapById } from '../engine/map.ts';
import { DT } from '../engine/movement.ts';
import type { MoveLimits } from '../engine/movement.ts';
import { Interpolator, Predictor, ServerClock } from '../engine/netclient.ts';
import type { BotLevel, CmdWithTime, ErrCode, GameEvent, LobbyState, RoomMode, RosterEntry, ScoreWire, ServerMsg, Snapshot } from '../engine/protocol.ts';
import { PROTOCOL_VERSION, SLOT, encodeCmd, wireRound } from '../engine/protocol.ts';
import { wrapAngle } from '../engine/math.ts';
import type { BuyItem } from '../engine/weapons.ts';
import { WEAPONS, isWeaponId } from '../engine/weapons.ts';
import { RELAY_SUBPROTOCOL } from '../../../../../core/relay/wire.ts';

/**
 * The phone's side of a NIGHTFALL connection: one WebSocket to the game server, the handshake, the match of a game room (`enter`) or practice,
 * automatic reconnection to the same seat (rejoin token, up to 90 s), the clock, prediction and interpolation. The 3D stage reads
 * `client` every frame; React screens read the small `useNightfallNet` store.
 */
export type NetStatus = 'idle' | 'connecting' | 'menu' | 'lobby' | 'match' | 'reconnecting' | 'error';
export type Intent = { kind: 'quick'; size: number; map: MapChoice } | { kind: 'create'; size: number; map: MapChoice } | { kind: 'join'; code: string }
  | { kind: 'solo'; mode: 'bots' | 'training'; level: BotLevel; size: number; map: MapChoice };

export interface KillFeedEntry {
  id: number;
  killer: string;
  killerTeam: Team | null;
  victim: string;
  victimTeam: Team | null;
  weapon: string;
  headshot: boolean;
  mine: boolean;
  at: number;
}

export interface MatchInfo {
  map: string;
  you: number;
  size: number;
  maxRounds: number;
  winRounds: number;
  roster: RosterEntry[];
  /** 'normal' for a match between people, 'bots' against computer players, 'training' for the shooting range. */
  mode: RoomMode;
}

export interface OverInfo {
  win: Team | null;
  sa: number;
  sd: number;
  mvp: number;
  myTeam: Team | null;
}

interface NetUi {
  status: NetStatus;
  error: ErrCode | 'connect' | 'closed' | null;
  myId: number;
  verified: boolean;
  lobby: LobbyState | null;
  match: MatchInfo | null;
  scores: ScoreWire[];
  feed: KillFeedEntry[];
  over: OverInfo | null;
  buyNotice: { item: BuyItem; ok: boolean; why: 'money' | 'zone' | 'time' | 'team' | 'owned' | null; at: number } | null;
  ping: number;
}

export const useNightfallNet = create<NetUi>(() => ({
  status: 'idle',
  error: null,
  myId: 0,
  verified: false,
  lobby: null,
  match: null,
  scores: [],
  feed: [],
  over: null,
  buyNotice: null,
  ping: 0,
}));

const set = useNightfallNet.setState;
const RECONNECT_FOR_MS = 90_000;

export class NightfallClient {
  /** Walls of the map being played (set when a match begins). */
  boxes: Box[] = [];
  readonly clock = new ServerClock();
  readonly interp = new Interpolator();
  readonly pred = new Predictor();
  latest: Snapshot | null = null;
  /** Events not yet shown by the stage / played by the audio (drained every frame). */
  readonly events: GameEvent[] = [];
  /** Shots the local player predicted (muzzle flash before the server answers). */
  roster: RosterEntry[] = [];
  myId = 0;
  private ws: WebSocket | null = null;
  private url = '';
  private name = '';
  /** The match of a game room: its server lets my login in, and my place there is found by who I am. */
  private pass: (() => Promise<string | null>) | null = null;
  private token: string | null = null;
  private rejoin: string | null = null;
  private intent: Intent | null = null;
  /** The room the server sent me to (`go`), and whether I ever sat in it. */
  private room: string | null = null;
  private seated = false;
  private moves = 0;
  private seq = 0;
  private closedByUs = false;
  private lostAt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private roundNo = -1;
  /** Statistics of the current match for the career numbers. */
  matchStats = { kills: 0, deaths: 0, assists: 0, headshots: 0, damage: 0, plants: 0, defuses: 0 };

  connect(url: string, name: string, token: string | null, intent: Intent | null): void {
    this.pass = null;
    this.lostAt = 0;
    this.url = url;
    this.name = name;
    this.token = token;
    this.intent = intent;
    this.room = null;
    this.moves = 0;
    this.closedByUs = false;
    set({ status: 'connecting', error: null, over: null, lobby: null, match: null, feed: [], scores: [] });
    if (intent) this.open();
  }

  /** Into the match of a game room (docs/NIGHTFALL-SERVER.md). */
  enter(url: string, room: string, pass: () => Promise<string | null>): void {
    // The server knows my name from the room; this one only fills the greeting.
    this.connect(url, room.slice(0, 8), null, null);
    this.pass = pass;
    this.room = room;
    this.open();
  }

  private open(): void {
    const old = this.ws;
    this.ws = null;
    old?.close();
    const pass = this.pass;
    if (!pass) return this.dial([]);
    void pass().catch(() => null).then((token) => {
      if (this.closedByUs || this.pass !== pass || this.ws) return;
      if (token) this.dial([RELAY_SUBPROTOCOL, token]); else this.lost();
    });
  }

  private dial(protocols: string[]): void {
    let ws: WebSocket;
    try {
      const url = this.room ? `${this.url}?room=${this.room}` : this.url;
      ws = protocols.length > 0 ? new WebSocket(url, protocols) : new WebSocket(url);
    } catch {
      set({ status: 'error', error: 'connect' });
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.send({ t: 'hello', v: PROTOCOL_VERSION, name: this.name, token: this.token, rejoin: this.rejoin, maps: MAP_IDS });
    ws.onmessage = (ev) => {
      try {
        this.onMessage(JSON.parse(String(ev.data)) as ServerMsg);
      } catch {
        // a broken message is ignored; the server validates everything anyway
      }
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      // My second phone took the place over: do not take it back.
      if (this.pass && ev.code === 4000) set({ status: 'error', error: 'closed' });
      else this.lost();
    };
  }

  /** The line broke, or could not be opened: again for a while, to the same place. */
  private lost(): void {
    if (this.closedByUs || (this.pass && useNightfallNet.getState().over)) return;
    const st = useNightfallNet.getState().status;
    if (this.pass || st === 'lobby' || st === 'match' || st === 'reconnecting') {
      if (!this.lostAt) this.lostAt = Date.now();
      if (Date.now() - this.lostAt > RECONNECT_FOR_MS) {
        set({ status: 'error', error: 'closed' });
        return;
      }
      if (st !== 'connecting') set({ status: 'reconnecting' });
      this.retryTimer = setTimeout(() => this.open(), 1500);
    } else set({ status: 'error', error: st === 'connecting' ? 'connect' : 'closed' });
  }

  /** On to the room I was sent to, or (null) back to the door to ask for another one. */
  private elsewhere(room: string | null): void {
    this.moves += 1;
    this.room = room;
    this.seated = false;
    this.open();
  }

  send(msg: object): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  leave(): void {
    this.send({ t: 'leave' });
    this.close();
  }

  close(): void {
    this.closedByUs = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.ws?.close();
    this.ws = null;
    this.rejoin = null;
    this.room = null;
    this.pass = null;
    this.latest = null;
    this.interp.clear();
    set({ status: 'idle', lobby: null, match: null, over: null });
  }

  setReady(on: boolean): void {
    this.send({ t: 'ready', on });
  }

  setLevel(level: BotLevel): void {
    this.send({ t: 'level', level });
  }

  setMap(map: MapId): void {
    this.send({ t: 'map', map });
  }

  setTeam(team: Team | 'auto'): void {
    this.send({ t: 'team', team });
  }

  buy(item: BuyItem): void {
    this.send({ t: 'buy', item });
  }

  drop(): void {
    this.send({ t: 'drop' });
  }

  /** Sends one input step and predicts it locally. */
  sendCmd(c: Omit<CmdWithTime, 'seq'>, limits: MoveLimits): void {
    const cmd = wireRound({ ...c, yaw: wrapAngle(c.yaw), seq: ++this.seq });
    // The server does not move a dead player: predicting one would only produce corrections.
    if (!this.latest || this.latest.me.alive) this.pred.apply(cmd, this.boxes, limits);
    this.send({ t: 'in', c: [encodeCmd(cmd)] });
  }

  /**
   * True when far more commands wait for the server than the way there and back explains (a hiccup): the stage then leaves one out instead
   * of piling more up. The way itself is no reason to stand still: with a fixed limit a player 300 ms from the server could hardly walk.
   */
  behind(): boolean {
    return this.pred.pendingCount() > backlogLimit(useNightfallNet.getState().ping);
  }

  limits(s: Snapshot | null = this.latest): MoveLimits {
    if (!s) return { weaponSpeed: 1, frozen: true };
    const inv = s.me.inv;
    const id = s.me.slot === SLOT.PRIMARY ? inv[0] : s.me.slot === SLOT.SECONDARY ? inv[3] : s.me.slot === SLOT.KNIFE ? 'knife' : '';
    return { weaponSpeed: isWeaponId(id) ? WEAPONS[id].speed : 1, frozen: s.r.ph === 'buy' || s.r.ph === 'half' || s.me.act !== null };
  }

  teamOf(id: number): Team | null {
    return this.roster.find((r) => r.id === id)?.team ?? null;
  }

  nameOf(id: number): string {
    return this.roster.find((r) => r.id === id)?.name ?? '?';
  }

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome':
        this.rejoin = m.rejoin;
        set({ verified: m.verified });
        if (m.id === 0 && this.pass) return;
        if (m.id === 0) {
          // Fresh connection: do what the player asked for.
          const i = this.intent;
          if (this.room && !this.seated) this.send({ t: 'join', code: this.room });
          else if (this.room) this.elsewhere(null);
          else if (!i) set({ status: 'menu' });
          else if (i.kind === 'quick') this.send({ t: 'quick', size: i.size, map: i.map });
          else if (i.kind === 'solo') this.send({ t: 'solo', mode: i.mode, level: i.level, size: i.size, map: i.map });
          else if (i.kind === 'create') this.send({ t: 'create', size: i.size, map: i.map });
          else this.send({ t: 'join', code: i.code });
        } else {
          this.myId = m.id;
          this.lostAt = 0;
          this.seated = true;
          set({ myId: m.id });
        }
        return;
      case 'go':
        this.elsewhere(m.code);
        return;
      case 'err':
        // The last place of a quick match went to somebody else: ask again.
        if (m.code === 'full' && this.room && this.intent?.kind === 'quick' && this.moves < 6) return this.elsewhere(null);
        set({ error: m.code });
        if (m.code === 'not_found' || m.code === 'full' || m.code === 'version') {
          this.close();
          set({ status: 'error', error: m.code });
        }
        return;
      case 'lobby': {
        const st = useNightfallNet.getState();
        if (m.room.phase === 'lobby' || m.room.phase === 'countdown') {
          set({ status: 'lobby', lobby: m.room, match: st.over ? st.match : null });
          this.latest = null;
          this.roundNo = -1;
        } else set({ lobby: m.room });
        return;
      }
      case 'left':
        this.close();
        return;
      case 'match':
        this.myId = m.you;
        this.boxes = collisionBoxes(mapById(m.map));
        this.roster = m.roster;
        this.lostAt = 0;
        this.matchStats = { kills: 0, deaths: 0, assists: 0, headshots: 0, damage: 0, plants: 0, defuses: 0 };
        this.interp.clear();
        set({ status: 'match', myId: m.you, over: null, match: { map: m.map, you: m.you, size: m.size, maxRounds: m.maxRounds, winRounds: m.winRounds, roster: m.roster, mode: m.mode ?? 'normal' } });
        return;
      case 'roster': {
        this.roster = m.roster;
        const match = useNightfallNet.getState().match;
        if (match) set({ match: { ...match, roster: m.roster } });
        return;
      }
      case 'ping':
        this.send({ t: 'pong', s: m.s });
        return;
      case 'over': {
        const myTeam = this.teamOf(this.myId);
        set({ over: { win: m.win, sa: m.sa, sd: m.sd, mvp: m.mvp, myTeam } });
        return;
      }
      case 's':
        this.onSnapshot(m);
        return;
      default:
        return;
    }
  }

  private onSnapshot(s: Snapshot): void {
    const now = nowMs();
    this.clock.onSnapshot(s.k, now);
    const newRound = s.r.n !== this.roundNo;
    this.roundNo = s.r.n;
    if (!this.latest || newRound) this.pred.reset(s.me.mv[0], s.me.mv[1], s.me.mv[2], 0);
    this.latest = s;
    this.interp.push(s.k, s.p);
    this.pred.reconcile(s.a, s.me, this.boxes, this.limits(s));
    const feedAdd: KillFeedEntry[] = [];
    for (const e of s.e) {
      this.events.push(e);
      if (e.k === 'kill') {
        feedAdd.push({
          id: s.k * 100 + feedAdd.length,
          killer: e.a > 0 ? this.nameOf(e.a) : '',
          killerTeam: e.a > 0 ? this.teamOf(e.a) : null,
          victim: this.nameOf(e.v),
          victimTeam: this.teamOf(e.v),
          weapon: e.w,
          headshot: e.hs,
          mine: e.a === this.myId || e.v === this.myId,
          at: now,
        });
        if (e.a === this.myId && e.v !== this.myId) {
          this.matchStats.kills++;
          if (e.hs) this.matchStats.headshots++;
        }
        if (e.v === this.myId) this.matchStats.deaths++;
        if (e.ast === this.myId) this.matchStats.assists++;
      } else if (e.k === 'hit') this.matchStats.damage += e.d;
      else if (e.k === 'plant' && e.p === this.myId) this.matchStats.plants++;
      else if (e.k === 'defused' && e.p === this.myId) this.matchStats.defuses++;
      else if (e.k === 'buy') set({ buyNotice: { item: e.item, ok: e.ok, why: e.why, at: now } });
    }
    if (this.events.length > 300) this.events.splice(0, this.events.length - 300);
    const ui = useNightfallNet.getState();
    const patch: Partial<NetUi> = {};
    if (feedAdd.length) patch.feed = [...ui.feed.filter((f) => now - f.at < 8000), ...feedAdd].slice(-6);
    if (s.sb) {
      patch.scores = s.sb;
      const me = s.sb.find((r) => r[0] === this.myId);
      if (me) patch.ping = me[5];
    }
    if (Object.keys(patch).length) set(patch);
  }

  /** Server tick the remote players are drawn at (100 ms in the past, a little more on an uneven connection). */
  renderTick(now = nowMs()): number {
    return this.clock.tick(now) - this.clock.delay();
  }

  /** Commands due per frame are paced on a clock: exactly 30 per second on average. */
  static readonly STEP_MS = DT * 1000;
}

/** Commands that may wait for the server's answer at a round trip of `pingMs`. */
export const backlogLimit = (pingMs: number): number => Math.max(10, Math.min(26, Math.ceil(pingMs / NightfallClient.STEP_MS) + 7));

export function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}
