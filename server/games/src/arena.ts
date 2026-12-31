import { ArenaHub, type Ticket } from '../../arena/src/arena.ts';
import { RELAY_SUBPROTOCOL } from '../../../src/core/relay/wire.ts';

import { askBank } from './bank.ts';
import { tellerFor, type Env } from './env.ts';
import { Clock, accept, type Line } from './line.ts';

/** How long the referee may ask for a result. */
const KEEP_MS = 30 * 60_000;
const GONE_MS = 20_000;
/** Beats between two looks at who may talk: four times a second. */
const TALK_EVERY = 15;

/**
 * The arena of one room (docs/ARENA.md): the same hub the Node server runs, for one room's matches only. It sleeps when nobody plays; the result
 * of a match is stored, so the referee gets it even after that.
 */
export class Arena implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly lines = new Set<Line>();
  private readonly tickets = new Map<string, Ticket>();
  private readonly sessions = new Set<string>();
  /** The Worker already asked the database; a join only finds the answer here. */
  private readonly hub = new ArenaHub(async (token) => this.tickets.get(token) ?? null);
  private readonly clock = new Clock(60, 6, () => this.tick());
  private beats = 0;
  private room = '';
  private readonly teller: ReturnType<typeof tellerFor>;
  private readonly env: Env;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    this.teller = tellerFor(env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/result') {
      const session = url.searchParams.get('session') ?? '';
      const now = this.hub.result(session);
      return Response.json(now.over ? now : ((await this.ctx.storage.get(`r:${session}`)) ?? now));
    }
    this.room = request.headers.get('x-room') ?? this.room;
    const ticket = JSON.parse(decodeURIComponent(request.headers.get('x-ticket') ?? '')) as Ticket;
    // A match that is over stays over, also when this object slept in between.
    if (!this.sessions.has(ticket.session) && (await this.ctx.storage.get(`r:${ticket.session}`))) ticket.live = false;
    this.tickets.set(request.headers.get('x-token') ?? '', ticket);
    this.sessions.add(ticket.session);
    const { response } = accept((line) => {
      this.lines.add(line);
      const conn = this.hub.open(line);
      return {
        message: (text) => void this.hub.message(conn, text).catch((e: unknown) => console.error('arena message', String(e))),
        gone: () => { this.lines.delete(line); this.hub.close(conn); },
      };
    }, RELAY_SUBPROTOCOL);
    this.clock.start();
    return response;
  }

  private tick(): void {
    this.hub.tick();
    this.beats += 1;
    for (const id of this.sessions) {
      if (this.beats % TALK_EVERY === 0 || this.hub.result(id).over) this.teller.say(this.room, id, this.hub.talk(id));
      const r = this.hub.result(id);
      if (!r.over) continue;
      this.sessions.delete(id);
      void this.ctx.storage.put(`r:${id}`, r);
      const signs = this.hub.signs(id);
      if (signs.length > 0 && this.env.OKEY_BANK_SECRET) this.ctx.waitUntil(askBank(this.env, 'arena_signals', { p_room: this.room, p_session: id, p_signals: signs }).catch((e: unknown) => console.error('arena signs', String(e))));
      void this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
    }
    if (this.beats % 60 !== 0) return;
    for (const l of [...this.lines]) if (l.silent() > GONE_MS) l.close(4008, 'silent');
    // Nobody here and nothing being played: nothing beats, so the object can sleep.
    if (this.lines.size === 0 && this.hub.stats().matches === 0) this.clock.stop();
  }

  async alarm(): Promise<void> {
    if (this.lines.size > 0) await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
    else await this.ctx.storage.deleteAll();
  }
}
