/**
 * DEMO world (MOCK / SIMULATED). Used only when there is no Supabase backend or the user is in demo mode.
 * The other "players" are scripted bots running in this app; nothing here is real multiplayer and the UI
 * says so. Real rooms come from `SupabaseRoomService` + `SupabaseRealtimeTransport`.
 */
import type { JoinedRoom, RoomResult } from '../../engine/ports.ts';
import { LoopbackHub, MOCK_PLAYER, MockRoomBackend, MockRoomService } from '../../engine/mock.ts';
import { createBuiltInLayoutRegistry, type WorldLayoutRegistry } from '../../engine/registry.ts';
import { systemScheduler } from '../../engine/scheduler.ts';
import type { PlayerInfo, RoomId } from '../../engine/types.ts';
import { WorldEngine } from '../../engine/worldEngine.ts';
import type { ChatMessage, ChatStatus, CreateEventInput, RoomAdminService, RoomChatService, RoomExtrasService, RoomFace, RoomSettingsInput, WorldEventsService } from '../types.ts';
import type { WorldEvent } from '../../engine/worldEvents.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const BOT_NAMES = ['Mia', 'Leo', 'Zoe', 'Kai', 'Nova', 'Eli'];
/** Venues whose demo bots sit down on the guest seats (a ceremony has an audience) instead of wandering about. */
const SEATED_DEMO_VENUES: ReadonlySet<string> = new Set(['wedding-registry-office', 'courtroom', 'cinema-hall', 'cafe', 'restaurant']);
const SEATED_BOTS = 8;
const BOT_LINES = ['Hi everyone 👋', 'Nice place!', 'Anyone up for a dance?', 'This is a demo bot, not a real person.', 'Love the music here 🎶'];

export class DemoWorld {
  readonly hub = new LoopbackHub(systemScheduler, { latencyMs: 60, jitterMs: 30 });
  readonly backend = new MockRoomBackend();
  readonly layouts: WorldLayoutRegistry;
  private readonly bots = new Map<string, WorldEngine>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private seeded = false;
  private botSeq = 0;
  /** Bots that walk to a seat and stay there, and the seats they were given (per room). */
  private readonly seated = new Set<string>();
  private readonly claimed = new Map<RoomId, Set<string>>();

  constructor(layouts: WorldLayoutRegistry = createBuiltInLayoutRegistry()) {
    this.layouts = layouts;
  }

  /** Creates a few demo rooms with bots so the lobby is not empty. Idempotent. */
  async seed(): Promise<void> {
    if (this.seeded) return;
    this.seeded = true;
    for (const [venueId, name] of [['cafe', 'Demo café'], ['game-arcade', 'Demo arcade'], ['nightclub', 'Demo club']] as const) {
      const host = this.newBot();
      const svc = new MockRoomService(this.backend, host);
      const r = await svc.createRoom({ venueId, name, capacity: 12, access: 'public' });
      if (r.ok) await this.runBot(host, r.value, venueId);
    }
    this.startLoop();
  }

  private newBot(): PlayerInfo {
    const name = `${BOT_NAMES[this.botSeq % BOT_NAMES.length]} (demo bot)`;
    this.botSeq += 1;
    return { ...MOCK_PLAYER(`bot-${this.botSeq}`, name), displayName: name };
  }

  /** Adds `count` more bots to a room (used when you enter, so it feels alive). */
  async populate(roomId: RoomId, venueId: string, count: number): Promise<void> {
    const sitting = SEATED_DEMO_VENUES.has(venueId);
    for (let i = 0; i < (sitting ? Math.max(count, SEATED_BOTS) : count); i += 1) {
      const bot = this.newBot();
      const svc = new MockRoomService(this.backend, bot);
      const r = await svc.joinRoom(roomId);
      if (!r.ok) continue;
      await this.runBot(bot, r.value, venueId);
      if (sitting) this.seat(bot.userId, roomId, venueId);
    }
    this.startLoop();
  }

  /** Sends a bot to a free guest seat (the audience of the ceremony). */
  private seat(botId: string, roomId: RoomId, venueId: string): void {
    const layout = this.layouts.get(venueId);
    const engine = this.bots.get(botId);
    if (!layout || !engine) return;
    const taken = this.claimed.get(roomId) ?? new Set<string>();
    this.claimed.set(roomId, taken);
    const free = layout.seats.filter((s) => (s.role ?? 'guest') === 'guest' && !taken.has(s.id));
    const seat = free[Math.floor(Math.random() * free.length)];
    if (!seat || !engine.goToSeat(seat.id)) return;
    taken.add(seat.id);
    this.seated.add(botId);
  }

  private async runBot(bot: PlayerInfo, joined: JoinedRoom, venueId: string): Promise<void> {
    const layout = this.layouts.get(venueId);
    if (!layout) return;
    const engine = new WorldEngine({
      layout,
      self: bot,
      joined,
      transport: this.hub.transport(),
      rooms: new MockRoomService(this.backend, bot),
      heartbeatMs: 20_000,
    });
    this.bots.set(bot.userId, engine);
    engine.start();
  }

  private startLoop(): void {
    if (this.timer) return;
    let n = 0;
    this.timer = setInterval(() => {
      n += 1;
      for (const [id, e] of this.bots) {
        e.tick();
        if (n % 25 === 0 && this.seated.has(id)) {
          if (Math.random() < 0.08) e.emote(Math.random() < 0.5 ? 'clap' : 'wave');
        } else if (n % 25 === 0) {
          // every ~2.5 s: wander, stop, or wave
          const r = Math.random();
          if (r < 0.55) e.setInput({ dx: Math.random() * 2 - 1, dz: Math.random() * 2 - 1, run: false });
          else if (r < 0.85) e.setInput({ dx: 0, dz: 0, run: false });
          else e.emote('wave');
        }
        void id;
      }
    }, 100);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const e of this.bots.values()) e.dispose();
    this.bots.clear();
    this.seated.clear();
    this.claimed.clear();
  }

  botLine(): string {
    return BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)]!;
  }
}

// ---- chat / events / admin mocks ---------------------------------------------------------------------

export class DemoChatService implements RoomChatService {
  private readonly messages = new Map<RoomId, ChatMessage[]>();
  private readonly listeners = new Map<RoomId, Set<(m: ChatMessage) => void>>();
  private seq = 0;
  private readonly me: string;
  private readonly world: DemoWorld;

  constructor(world: DemoWorld, me: string) {
    this.world = world;
    this.me = me;
  }

  private push(roomId: RoomId, userId: string, body: string): ChatMessage {
    this.seq += 1;
    const m: ChatMessage = { id: String(this.seq), roomId, userId, body, createdAt: new Date().toISOString() };
    const list = this.messages.get(roomId) ?? [];
    list.push(m);
    this.messages.set(roomId, list.slice(-100));
    for (const l of this.listeners.get(roomId) ?? []) l(m);
    return m;
  }

  async history(roomId: RoomId): Promise<RoomResult<ChatMessage[]>> {
    return { ok: true, value: [...(this.messages.get(roomId) ?? [])] };
  }

  async send(roomId: RoomId, body: string): Promise<RoomResult<ChatMessage>> {
    const text = body.trim();
    if (!text || text.length > 500) return { ok: false, code: 'invalid_input', message: translate('multiplayer.demoWorld.messagesMust1500Characters') };
    const m = this.push(roomId, this.me, text);
    const room = this.world.backend.room(roomId);
    const bot = room ? [...room.members.keys()].find((id) => id.startsWith('bot-')) : undefined;
    if (bot) setTimeout(() => this.push(roomId, bot, this.world.botLine()), 1200);
    return { ok: true, value: m };
  }

  async remove(): Promise<RoomResult<true>> {
    return { ok: false, code: 'forbidden', message: translate('multiplayer.demoWorld.moderationAvailableDemo') };
  }

  subscribe(roomId: RoomId, handlers: { onMessage(m: ChatMessage): void; onRemoved(id: string): void; onStatus?(s: ChatStatus): void }): () => void {
    const set = this.listeners.get(roomId) ?? new Set();
    set.add(handlers.onMessage);
    this.listeners.set(roomId, set);
    handlers.onStatus?.('subscribed');
    return () => set.delete(handlers.onMessage);
  }
}

export class DemoAdminService implements RoomAdminService {
  private readonly world: DemoWorld;
  constructor(world: DemoWorld) {
    this.world = world;
  }
  private ok(): RoomResult<true> {
    return { ok: true, value: true };
  }
  async updateRoom(roomId: RoomId, input: RoomSettingsInput): Promise<RoomResult<true>> {
    const r = this.world.backend.room(roomId);
    if (r) {
      if (input.name) r.summary.name = input.name;
      if (input.capacity) r.summary.capacity = input.capacity;
      if (input.status) r.summary.status = input.status;
    }
    return this.ok();
  }
  async closeRoom(roomId: RoomId): Promise<RoomResult<true>> {
    this.world.backend.closeRoom(roomId);
    return this.ok();
  }
  async kick(roomId: RoomId, userId: string): Promise<RoomResult<true>> {
    this.world.backend.kick(roomId, userId);
    return this.ok();
  }
  async ban(roomId: RoomId, userId: string): Promise<RoomResult<true>> {
    this.world.backend.kick(roomId, userId);
    return this.ok();
  }
  async unban(): Promise<RoomResult<true>> {
    return this.ok();
  }
  async mute(): Promise<RoomResult<true>> {
    return this.ok();
  }
  async setModerator(): Promise<RoomResult<true>> {
    return this.ok();
  }
  async invite(): Promise<RoomResult<true>> {
    return this.ok();
  }
}

/** Demo codes and favourites live in memory only. */
export class DemoExtrasService implements RoomExtrasService {
  private readonly world: DemoWorld;
  private readonly favs = new Set<string>();
  constructor(world: DemoWorld) {
    this.world = world;
  }
  private codeOf(roomId: string): string {
    return roomId.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase().padStart(6, 'X');
  }
  async roomCode(roomId: RoomId): Promise<RoomResult<string | null>> {
    return { ok: true, value: this.codeOf(roomId) };
  }
  async redeemCode(code: string): Promise<RoomResult<RoomId | null>> {
    const wanted = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const found = this.world.layouts.list().flatMap((l) => this.world.backend.list(l.venueId)).find((r) => this.codeOf(r.id) === wanted);
    return { ok: true, value: found?.id ?? null };
  }
  async roomFaces(): Promise<RoomResult<Record<RoomId, RoomFace[]>>> {
    return { ok: true, value: {} };
  }
  async prices(): Promise<RoomResult<Record<string, number> | null>> {
    return { ok: true, value: null };
  }
  async favorites(): Promise<RoomResult<string[]>> {
    return { ok: true, value: [...this.favs] };
  }
  async setFavorite(_userId: string, venueId: string, on: boolean): Promise<RoomResult<true>> {
    if (on) this.favs.add(venueId);
    else this.favs.delete(venueId);
    return { ok: true, value: true };
  }
}

export class DemoEventsService implements WorldEventsService {
  private events: WorldEvent[];
  private readonly me: string;
  private readonly world: DemoWorld;

  constructor(world: DemoWorld, me: string) {
    this.world = world;
    this.me = me;
    const soon = new Date(Date.now() + 3 * 3600_000).toISOString();
    const later = new Date(Date.now() + 5 * 3600_000).toISOString();
    this.events = [
      { id: 'demo-ev-1', title: 'Demo rooftop party', description: 'A simulated event.', kind: 'party', venueId: 'nightclub', startsAt: soon, endsAt: later, maxParticipants: 30, access: 'public', status: 'scheduled', roomId: null, ownerId: 'bot-0', ownerUsername: 'demo-bot', goingCount: 4, myStatus: null },
    ];
  }

  async list(): Promise<RoomResult<WorldEvent[]>> {
    return { ok: true, value: [...this.events] };
  }
  async create(input: CreateEventInput): Promise<RoomResult<WorldEvent>> {
    const e: WorldEvent = { id: `demo-ev-${this.events.length + 1}`, title: input.title, description: input.description, kind: input.kind, venueId: input.venueId, startsAt: input.startsAt.toISOString(), endsAt: input.endsAt.toISOString(), maxParticipants: input.maxParticipants, access: input.access, status: 'scheduled', roomId: null, ownerId: this.me, ownerUsername: 'you', goingCount: 1, myStatus: 'going' };
    this.events = [...this.events, e];
    return { ok: true, value: e };
  }
  async rsvp(eventId: string, going: boolean): Promise<RoomResult<true>> {
    this.events = this.events.map((e) => (e.id === eventId ? { ...e, myStatus: going ? 'going' : 'declined', goingCount: e.goingCount + (going ? 1 : 0) } : e));
    return { ok: true, value: true };
  }
  async start(eventId: string): Promise<RoomResult<string>> {
    const ev = this.events.find((e) => e.id === eventId);
    if (!ev) return { ok: false, code: 'not_found', message: translate('multiplayer.demoWorld.eventFound') };
    const svc = new MockRoomService(this.world.backend, MOCK_PLAYER(this.me));
    const r = await svc.createRoom({ venueId: ev.venueId, name: ev.title, capacity: ev.maxParticipants, access: 'public' });
    if (!r.ok) return r;
    this.events = this.events.map((e) => (e.id === eventId ? { ...e, status: 'live', roomId: r.value.room.id } : e));
    return { ok: true, value: r.value.room.id };
  }
  async enter(eventId: string): Promise<RoomResult<string>> {
    const ev = this.events.find((e) => e.id === eventId);
    return ev?.roomId ? { ok: true, value: ev.roomId } : { ok: false, code: 'unknown', message: translate('multiplayer.demoWorld.eventStartedYet') };
  }
  async end(eventId: string): Promise<RoomResult<true>> {
    this.events = this.events.map((e) => (e.id === eventId ? { ...e, status: 'ended' } : e));
    return { ok: true, value: true };
  }
}
