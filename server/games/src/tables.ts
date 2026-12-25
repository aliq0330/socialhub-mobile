import { tableEngine, tableWeight } from '../../../src/features/games/games/tables.ts';
import { TableHub, TABLE_FAST, TABLE_TIMING, type OpenedMatch, type SavedMatch, type TableBank } from '../../../src/features/games/table/hub.ts';
import { Ring, type RingRow } from '../../../src/features/games/table/ring.ts';
import { TABLE_SILENCE_MS } from '../../../src/features/games/table/wire.ts';
import { RELAY_SUBPROTOCOL } from '../../../src/core/relay/wire.ts';

import { askBank } from './bank.ts';
import { tellerFor, type Env } from './env.ts';
import { accept, type Line } from './line.ts';

const FLUSH_MS = 1500;
const LOOK_MS = 10_000;
/** While a match runs the object is woken this often should it ever stop (one written row each time). */
const ALARM_MS = 5 * 60_000;

/** Uniform in [0, 1) from the runtime's cryptographic source: nobody can predict a shuffle. */
function secureRandom(): number {
  const a = crypto.getRandomValues(new Uint32Array(2));
  return ((a[0]! >>> 5) * 67108864 + (a[1]! >>> 6)) / 9007199254740992;
}

const many = (env: Env) => Math.max(1, Math.min(1000, Number(env.TABLE_OBJECTS) || 1));

/** The object a room starts at. */
export function firstTable(room: string, env: Env): string {
  let h = 0;
  for (let i = 0; i < room.length; i += 1) h = (Math.imul(h, 31) + room.charCodeAt(i)) >>> 0;
  return `t${h % many(env)}`;
}

/** Compares fingerprints, so the time it takes says nothing about the secret. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  if (b.length < 32) return false;
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  let diff = 0;
  for (let i = 0; i < 32; i += 1) diff |= x![i]! ^ y![i]!;
  return diff === 0;
}

/**
 * The table server (docs/TABLE-SERVER.md): many running matches of the card games in one object, because an awake object costs the same with one table
 * as with hundreds. All that changed is stored together, one row every second and a half; without a match nothing runs and the object sleeps.
 */
export class Tables implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private readonly hub: TableHub;
  private readonly ring = new Ring<SavedMatch>();
  private readonly lines = new Set<Line>();
  private at = 't0';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: ReturnType<typeof setTimeout> | null = null;
  private looked = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    const ask = (fn: string, args: Record<string, unknown>) => askBank(env, fn, { ...args, p_at: this.at }).finally(() => setTimeout(() => this.wind(), 0));
    const bank: TableBank = {
      open: async (room) => {
        if (!env.OKEY_BANK_SECRET) return null;
        const r = (await ask('table_open', { p_room: room })) as { match?: OpenedMatch; at?: string } | null;
        return r?.match ? { match: r.match } : r?.at ? { at: r.at } : null;
      },
      who: async (session) => {
        const r = (await ask('table_who', { p_session: session })) as { live?: boolean; active?: string[]; members?: Record<string, string> };
        return { live: r.live === true, active: r.active ?? [], members: r.members ?? {} };
      },
      put: async (session, mode, version, step, present) => {
        const r = (await ask('table_put', { p_session: session, p_mode: mode, p_version: version, p_step: step, p_present: present })) as { ok?: boolean; gone?: boolean };
        if (!r?.ok && !r?.gone) throw new Error('no answer');
        return r.ok === true;
      },
    };
    this.hub = new TableHub({
      games: tableEngine, weight: tableWeight, bank, now: () => Date.now(), rand: secureRandom, timing: env.TABLE_FAST === '1' ? TABLE_FAST : TABLE_TIMING,
      save: (session, match) => { this.ring.set(session, match); this.write(); },
      talk: ((teller) => (room: string, session: string, talk) => teller.say(room, session, talk))(tellerFor(env)),
      log: (what, e, game) => console.error('table', what, game ?? '', String(e)),
    });
    void ctx.blockConcurrencyWhile(async () => {
      this.at = (await ctx.storage.get<string>('at')) ?? this.at;
      this.hub.restore(this.ring.load([...(await ctx.storage.list<RingRow<SavedMatch>>({ prefix: 'b' })).values()]));
      this.wind();
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/status') return Response.json({ name: 'tables', ready: !!this.env.OKEY_BANK_SECRET, ...this.hub.stats() }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    if (url.pathname === '/back') {
      const done = await this.hub.giveBack(url.searchParams.get('session') ?? '');
      this.wind();
      return new Response(done ? 'ok' : 'not here', { status: done ? 200 : 409 });
    }
    const [user, room, at] = [request.headers.get('x-user')!, request.headers.get('x-room')!, request.headers.get('x-at')!];
    if (at !== this.at || (await this.ctx.storage.get('at')) === undefined) { this.at = at; await this.ctx.storage.put('at', at); }
    const next = `t${(Number(at.slice(1)) + many(this.env)) % 10_000}`;
    const { response } = accept((line) => {
      this.lines.add(line);
      const early: string[] = [];
      let gone = false;
      let mine: Awaited<ReturnType<TableHub['join']>> | null = null;
      void this.hub.join(line, user, room, next).then((l) => {
        mine = l;
        if (gone) this.hub.leave(l); else for (const t of early) this.hub.message(l, t);
        this.wind();
      }, (e: unknown) => { console.error('table join', String(e)); line.close(1011, 'error'); });
      return {
        message: (text) => {
          if (mine) this.hub.message(mine, text); else if (early.length < 20) early.push(text);
          this.wind();
        },
        gone: () => { gone = true; this.lines.delete(line); if (mine) this.hub.leave(mine); this.wind(); },
      };
    }, RELAY_SUBPROTOCOL);
    this.wind();
    return response;
  }

  async alarm(): Promise<void> {
    // Nobody has a line: an object without lines may be stopped before its clock runs out, so the matches go back to the database now.
    if (this.lines.size === 0) await this.hub.empty();
    this.beat();
    if (this.hub.stats().matches > 0) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
  }

  /** Sets the one clock to the next thing that happens. */
  private wind(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const due = this.hub.next();
    const look = this.lines.size > 0 ? this.looked + LOOK_MS : null;
    if (due === null && look === null) return;
    const at = Math.min(due ?? Infinity, look ?? Infinity);
    this.timer = setTimeout(() => this.beat(), Math.max(5, at - Date.now()));
  }

  private beat(): void {
    const now = Date.now();
    if (now - this.looked >= LOOK_MS) {
      this.looked = now;
      this.hub.speakAgain();
      for (const l of [...this.lines]) if (l.silent() > TABLE_SILENCE_MS) l.close(4008, 'silent');
    }
    this.hub.tick();
    this.wind();
  }

  private write(): void {
    this.writing ??= setTimeout(() => {
      this.writing = null;
      void (async () => {
        for (const { slot, row } of this.ring.flush()) await this.ctx.storage.put(`b${slot}`, row);
        if (this.hub.stats().matches > 0 && (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
      })().catch((e: unknown) => console.error('table backup', String(e)));
    }, FLUSH_MS);
  }
}
