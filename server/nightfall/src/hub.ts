import { randomBytes } from 'node:crypto';

import type { MapId } from '../../../src/features/games/games/nightfall/engine/map.ts';
import { Matchmaker } from '../../../src/features/games/games/nightfall/engine/matchmaker.ts';
import type { ClientMsg, ErrCode, ServerMsg } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import { PROTOCOL_VERSION, parseClientMsg } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import type { NightfallRoom } from '../../../src/features/games/games/nightfall/engine/room.ts';

/**
 * Connections ↔ rooms. Knows nothing about WebSockets: a socket is anything with send/close. Every message is parsed and checked by
 * the shared protocol code; rooms do the rest. Per-connection limits: message rate, malformed messages, one room at a time.
 */
export interface Sock {
  send(data: string): void;
  close(code: number, reason: string): void;
  /** Bytes queued and not yet sent (slow clients are dropped). */
  buffered(): number;
}

export interface Verifier {
  /** Supabase access token → user id, or null when invalid. */
  (token: string): Promise<string | null>;
}

interface Conn {
  sock: Sock;
  name: string | null;
  userId: string | null;
  verified: boolean;
  rejoin: string;
  room: string | null;
  player: number;
  tokens: number;
  lastRefill: number;
  bad: number;
  helloPending: boolean;
  /** The maps this phone's app has. */
  maps: MapId[];
  /** The Worker has already checked who this is and that they belong to the match of this object. */
  who: { id: string; name: string } | null;
}

const RATE = 90;
const BURST = 120;
const MAX_BAD = 20;
const MAX_BUFFERED = 1_000_000;

export class Hub {
  readonly mm: Matchmaker;
  private readonly conns = new Set<Conn>();
  /** (room code, player id) → connection. */
  private readonly bySeat = new Map<string, Conn>();
  /** Rejoin token → seat, so a dropped phone comes back to its place. */
  private readonly rejoins = new Map<string, { code: string; id: number }>();
  private readonly verify: Verifier | null;
  private readonly log: (msg: string) => void;
  private readonly oneRoom: boolean;

  /** `oneRoom`: rooms are opened by the lobby (`server/games/`), a connection can only join. */
  constructor(seed: number, verify: Verifier | null, log: (msg: string) => void = () => undefined, oneRoom = false) {
    this.oneRoom = oneRoom;
    this.verify = verify;
    this.log = log;
    this.mm = new Matchmaker(seed, (code) => (id, msg) => this.deliver(code, id, msg));
  }

  private deliver(code: string, id: number, msg: ServerMsg): void {
    const c = this.bySeat.get(`${code}:${id}`);
    if (!c) return;
    this.sendTo(c, msg);
  }

  private sendTo(c: Conn, msg: ServerMsg): void {
    if (c.sock.buffered() > MAX_BUFFERED) {
      c.sock.close(1013, 'slow');
      return;
    }
    c.sock.send(JSON.stringify(msg));
  }

  private err(c: Conn, code: ErrCode): void {
    this.sendTo(c, { t: 'err', code });
  }

  /** `who`: a person of a game room; their place is found by who they are, not by a code. */
  open(sock: Sock, who: Conn['who'] = null): Conn {
    const c: Conn = {
      sock,
      name: null,
      userId: null,
      verified: false,
      rejoin: randomBytes(16).toString('hex'),
      room: null,
      player: 0,
      tokens: BURST,
      lastRefill: Date.now(),
      bad: 0,
      helloPending: false,
      maps: ['industrial'],
      who,
    };
    this.conns.add(c);
    return c;
  }

  close(c: Conn): void {
    this.conns.delete(c);
    if (c.room) {
      const room = this.mm.get(c.room);
      const key = `${c.room}:${c.player}`;
      if (this.bySeat.get(key) === c) {
        this.bySeat.delete(key);
        room?.disconnect(c.player);
      }
    }
  }

  async message(c: Conn, raw: string): Promise<void> {
    const now = Date.now();
    c.tokens = Math.min(BURST, c.tokens + ((now - c.lastRefill) / 1000) * RATE);
    c.lastRefill = now;
    if (c.tokens < 1) {
      this.err(c, 'rate');
      c.sock.close(1008, 'rate');
      return;
    }
    c.tokens--;
    const msg = parseClientMsg(raw);
    if (!msg) {
      c.bad++;
      if (c.bad > MAX_BAD) c.sock.close(1008, 'bad');
      else this.err(c, 'bad_message');
      return;
    }
    if (msg.t === 'hello') return this.hello(c, msg);
    if (c.who && msg.t === 'join') return;
    if (!c.name || (this.oneRoom && (msg.t === 'quick' || msg.t === 'create' || msg.t === 'solo'))) return this.err(c, 'not_in_room');
    switch (msg.t) {
      case 'quick':
        return this.enter(c, this.mm.quick(msg.size, msg.map, c.maps));
      case 'create':
        return this.enter(c, this.mm.create(msg.size, true, msg.map, c.maps));
      case 'solo':
        return this.enter(c, this.mm.createSolo(msg.mode, msg.level, msg.size, msg.map, c.maps));
      case 'join': {
        const room = this.mm.get(msg.code);
        if (!room) return this.err(c, 'not_found');
        if (!room.hasRoom()) return this.err(c, 'full');
        // An older app does not have this map.
        if (!c.maps.includes(room.mapId)) return this.err(c, 'version');
        return this.enter(c, room);
      }
      case 'leave':
        this.leaveRoom(c);
        this.sendTo(c, { t: 'left' });
        return;
      default:
        return this.toRoom(c, msg);
    }
  }

  private toRoom(c: Conn, msg: ClientMsg): void {
    if (!c.room) return this.err(c, 'not_in_room');
    this.mm.get(c.room)?.handle(c.player, msg);
  }

  private async hello(c: Conn, msg: Extract<ClientMsg, { t: 'hello' }>): Promise<void> {
    if (msg.v !== PROTOCOL_VERSION) {
      this.err(c, 'version');
      c.sock.close(1008, 'version');
      return;
    }
    if (c.helloPending) return;
    c.helloPending = true;
    c.name = c.who?.name ?? msg.name;
    c.maps = msg.maps;
    if (c.who) return this.takeSeat(c, c.who);
    if (msg.token && this.verify) {
      const uid = await this.verify(msg.token).catch(() => null);
      c.userId = uid;
      c.verified = uid !== null;
    }
    c.helloPending = false;
    // Back to a seat kept for this phone?
    if (msg.rejoin) {
      const seat = this.rejoins.get(msg.rejoin);
      const room = seat ? this.mm.get(seat.code) : null;
      const p = room && seat ? room.findByRejoin(msg.rejoin) : null;
      if (room && seat && p) {
        const key = `${seat.code}:${p.id}`;
        const old = this.bySeat.get(key);
        if (old && old !== c) {
          // A stale socket of the same player: replace it.
          old.room = null;
          old.sock.close(4000, 'replaced');
        }
        c.rejoin = msg.rejoin;
        c.room = seat.code;
        c.player = p.id;
        this.bySeat.set(key, c);
        this.sendTo(c, { t: 'welcome', v: PROTOCOL_VERSION, id: p.id, rejoin: c.rejoin, verified: c.verified });
        room.reconnect(p.id);
        this.sendTo(c, { t: 'lobby', room: room.lobbyState() });
        this.log(`rejoin ${seat.code}:${p.id}`);
        return;
      }
    }
    this.sendTo(c, { t: 'welcome', v: PROTOCOL_VERSION, id: 0, rejoin: c.rejoin, verified: c.verified });
  }

  /** Straight into the match of the game room: to the player they already have there, or as a new one. */
  private takeSeat(c: Conn, who: { id: string }): void {
    c.userId = who.id;
    c.verified = true;
    const room = [...this.mm.rooms.values()][0];
    if (!room) return this.err(c, 'not_found');
    if (!c.maps.includes(room.mapId)) return this.err(c, 'version');
    const p = room.findByUser(who.id);
    if (!p) return this.enter(c, room);
    const key = `${room.code}:${p.id}`;
    const old = this.bySeat.get(key);
    if (old && old !== c) {
      old.room = null;
      old.sock.close(4000, 'replaced');
    }
    c.room = room.code;
    c.player = p.id;
    this.bySeat.set(key, c);
    this.sendTo(c, { t: 'welcome', v: PROTOCOL_VERSION, id: p.id, rejoin: c.rejoin, verified: true });
    this.sendTo(c, { t: 'lobby', room: room.lobbyState() });
    room.reconnect(p.id);
  }

  private enter(c: Conn, room: NightfallRoom | null): void {
    if (!room) return this.err(c, 'full');
    this.leaveRoom(c);
    const id = room.join({ name: c.name ?? 'Player', userId: c.userId, verified: c.verified, rejoin: c.rejoin, maps: c.maps });
    if (id === null) return this.err(c, 'full');
    c.room = room.code;
    c.player = id;
    this.bySeat.set(`${room.code}:${id}`, c);
    this.rejoins.set(c.rejoin, { code: room.code, id });
    this.sendTo(c, { t: 'welcome', v: PROTOCOL_VERSION, id, rejoin: c.rejoin, verified: c.verified });
    this.sendTo(c, { t: 'lobby', room: room.lobbyState() });
    // In-progress matches already sent 'match' from join(); lobbies get the update on the next tick.
    this.log(`join ${room.code}:${id} (${room.playerCount} in room)`);
  }

  private leaveRoom(c: Conn): void {
    if (!c.room) return;
    const room = this.mm.get(c.room);
    this.bySeat.delete(`${c.room}:${c.player}`);
    this.rejoins.delete(c.rejoin);
    room?.leave(c.player);
    c.room = null;
    c.player = 0;
  }

  step(): void {
    this.mm.step();
    // Forget rejoin tokens of rooms that are gone.
    if (this.mm.rooms.size === 0 && this.rejoins.size) this.rejoins.clear();
  }

  stats(): { rooms: number; players: number; matches: number; sockets: number } {
    return { ...this.mm.stats(), sockets: this.conns.size };
  }
}
