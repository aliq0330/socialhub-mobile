import { LISTENING, OPEN, WAITING, WATCHING, hears, type Ears, type TalkWord } from './ears.ts';
import { CLOSE_ELSEWHERE, DEAF, MIC, NEAR, type PhoneWord, type VoiceIce, type VoiceWord } from './wire.ts';

/**
 * The voices of one room (docs/VOICE.md), on the server. It knows who is here, whose microphone is open and who may hear whom, and keeps every phone's
 * connection to the sound server (Cloudflare's SFU) in step with that: a phone gets a voice only while it may hear it. Everything a phone and the SFU
 * agree on goes one step at a time per connection. Pure: the clock, the SFU and the lines come in from outside, so the tests play it without any network.
 */

/** Cloudflare's Realtime SFU as this file uses it. A failed call throws; `gone` on the error: it no longer knows that connection. */
export interface Sfu {
  session(): Promise<string>;
  publish(session: string, offer: string, mid: string, name: string): Promise<string>;
  /** Voices for a listening connection. `mids`: where each arrives, null = that one did not work. */
  pull(session: string, from: readonly { session: string; name: string }[]): Promise<{ offer: string | null; mids: (string | null)[] }>;
  answer(session: string, sdp: string): Promise<void>;
  drop(session: string, mids: readonly string[]): Promise<void>;
}

/** What the database says about a person in a room. */
export interface Access {
  stage: 'lobby' | 'playing' | 'over';
  session: string | null;
  /** The games server says who may talk in this game; until it has, nobody does. */
  judged: boolean;
  role: 'player' | 'spectator';
  /** False: a moderator took their voice away. */
  say: boolean;
  /** Everybody in the room with whom one of the two has blocked the other. */
  blocked: string[];
  /** Venues: whoever is not in this list only listens. Null: everybody may talk. */
  talkers?: string[] | null;
}

interface Published { session: string; name: string; mid: string; ready: boolean; n: number }
interface Member {
  u: string;
  k: string;
  role: Access['role'];
  say: boolean;
  blocked: string[];
  /** It has said what it has: nothing is offered before that. */
  hi: boolean;
  mic: boolean;
  deaf: boolean;
  mutes: string[];
  up: Published | null;
  offAt: number | null;
  down: string | null;
  /** By the speaker: where the voice arrives, and which publication it is. */
  subs: Record<string, { mid: string; of: string }>;
  wait: { n: number; until: number } | null;
  /** Offers made to this phone, and voices it published. */
  n: number;
  p: number;
  fails: number;
  failedAt: number;
  holdUntil: number;
  /** How often in a row a voice was not there yet. */
  missed: number;
  quietAt: number | null;
  awayAt: number | null;
}
export interface SavedHall { stage: Access['stage']; session: string | null; judged: boolean; rule: TalkWord | null; members: Member[]; talkers?: string[] | null }

export interface HallOptions {
  sfu: Sfu;
  ice(): Promise<VoiceIce[]>;
  send(user: string, word: VoiceWord): void;
  now(): number;
  /** Something worth keeping changed, or the next deadline did. */
  changed(): void;
  log?(what: string, e: unknown): void;
  saved?: SavedHall | null;
}

export const MOST_VOICES = 64;
/** A line may be broken this long before the others stop hearing that phone's connection. */
export const AWAY_MS = 15_000;
/** A closed microphone keeps its place this long (the SFU forgets a silent track after 30 s): opening it again is immediate. */
export const RESTING_MS = 20_000;
const ANSWER_MS = 12_000;
/** When a voice has to be taken away, a phone that owes an answer gets only this long. */
const CUT_MS = 2000;
/** With nothing to hear for this long the listening connection is closed: it saves the battery. */
const QUIET_MS = 60_000;
/** A voice is there with its first packet, usually a moment after its phone is connected: asked again soon at first, then less often. */
const RETRY_MS = [250, 500, 1000, 1500] as const;
const LONGEST_HOLD_MS = 30_000;
const DROP_TRIES = 3;

export class Hall {
  private readonly o: HallOptions;
  private stage: Access['stage'] = 'lobby';
  private session: string | null = null;
  private judged = false;
  private rule: TalkWord | null = null;
  private talkers: string[] | null = null;
  private readonly members = new Map<string, Member>();
  /** What each phone was told last, so that nothing is said twice. */
  private readonly told = new Map<string, string>();
  private readonly running = new Set<string>();
  private readonly dirty = new Set<string>();
  private round: Promise<void> | null = null;

  constructor(o: HallOptions) {
    this.o = o;
    if (!o.saved) return;
    ({ stage: this.stage, session: this.session, judged: this.judged, rule: this.rule } = o.saved);
    this.talkers = o.saved.talkers ?? null;
    for (const m of o.saved.members) this.members.set(m.u, m);
  }

  save(): SavedHall { return { stage: this.stage, session: this.session, judged: this.judged, rule: this.rule, members: [...this.members.values()], ...(this.talkers ? { talkers: this.talkers } : {}) }; }
  get size(): number { return this.members.size; }
  stats(): { people: number; open: number; subs: number } {
    const all = [...this.members.values()];
    return { people: all.length, open: all.filter((m) => m.mic).length, subs: all.reduce((a, m) => a + Object.keys(m.subs).length, 0) };
  }

  // ------------------------------------------------------------------ who may
  private ears(m: Member): Ears {
    if (this.talkers) return this.talkers.includes(m.u) ? OPEN : LISTENING;
    if (this.stage !== 'playing') return OPEN;
    if (!this.judged) return m.role === 'spectator' ? WATCHING : OPEN;
    if (!this.rule || this.rule.session !== this.session) return WAITING;
    return this.rule.talk === null ? OPEN : (this.rule.talk[m.u] ?? WATCHING);
  }
  /** By the rules of the game, the moderators and the two of them; not counting who does not want to listen. */
  private near(x: Member, y: Member): boolean {
    return x !== y && y.say && !x.blocked.includes(y.u) && !y.blocked.includes(x.u) && hears(this.ears(x), this.ears(y));
  }
  private wants(x: Member, y: Member): boolean { return !x.deaf && !x.mutes.includes(y.u) && this.near(x, y); }

  // ------------------------------------------------------------------ people
  /** Somebody the database lets in. The same start of the app goes on where it was. */
  join(u: string, k: string, access: Access): 'new' | 'again' | 'full' {
    const old = this.members.get(u);
    if (old && old.k === k) {
      old.awayAt = null;
      old.hi = false;
      this.told.delete(u);
      this.access(u, access);
      return 'again';
    }
    if (!old && this.members.size >= MOST_VOICES) return 'full';
    if (old) this.forget(old);
    this.members.set(u, {
      u, k, role: access.role, say: access.say, blocked: access.blocked, hi: false, mic: false, deaf: false, mutes: [], up: null, offAt: null, down: null, subs: {}, wait: null,
      n: 0, p: 0, fails: 0, failedAt: 0, holdUntil: 0, missed: 0, quietAt: null, awayAt: null,
    });
    this.told.delete(u);
    this.access(u, access);
    return 'new';
  }

  /** The line of this start of the app broke. */
  gone(u: string, k: string): void {
    const m = this.members.get(u);
    if (!m || m.k !== k || m.awayAt !== null) return;
    m.awayAt = this.o.now();
    this.everyone();
  }

  /** The database says they are no longer in the room. */
  remove(u: string): void {
    const m = this.members.get(u);
    if (m) this.forget(m);
    this.everyone();
  }

  access(u: string, a: Access): void {
    const m = this.members.get(u);
    if (!m) return;
    Object.assign(m, { role: a.role, say: a.say, blocked: a.blocked });
    this.stage = a.stage;
    this.session = a.session;
    this.judged = a.judged;
    this.talkers = a.talkers ?? null;
    this.everyone();
  }

  /** The games server says who may talk now. It may be the first to know of a match. */
  hearRule(word: TalkWord): void {
    // The last word about an older match.
    if (word.talk === null && this.session !== null && word.session !== this.session) return;
    this.rule = word;
    if (word.talk !== null) Object.assign(this, { stage: 'playing', session: word.session, judged: true });
    this.everyone();
  }

  private forget(m: Member): void {
    this.members.delete(m.u);
    this.told.delete(m.u);
    this.discard(m);
  }

  // ------------------------------------------------------------------ what a phone says
  async hear(u: string, w: PhoneWord): Promise<void> {
    const m = this.members.get(u);
    if (!m || (!m.hi && w.k !== 'hi')) return;
    switch (w.k) {
      case 'hi': {
        Object.assign(m, { hi: true, deaf: w.v.deaf, mutes: w.v.mutes });
        if (!w.v.up) m.up = null;
        this.mic(m, w.v.mic && m.up !== null);
        if (w.v.mic && !m.up) this.o.send(u, ['up', { n: m.n }]);
        if (w.v.down && !m.down) this.o.send(u, ['map', null]);
        // An offer that was on its way when the line broke may be lost: both start again.
        if (!w.v.down || m.wait) { if (m.down) this.discard(m); m.down = null; m.subs = {}; m.wait = null; if (w.v.down) this.o.send(u, ['map', null]); }
        this.o.send(u, ['you', { ice: await this.o.ice().catch((e: unknown) => { this.o.log?.('ice', e); return []; }) }]);
        break;
      }
      case 'pub': {
        m.up = null;
        m.p += 1;
        const [mine, name] = [m.p, `v${m.p}`];
        try {
          const session = await this.o.sfu.session();
          const answer = await this.o.sfu.publish(session, w.v.sdp, w.v.mid, name);
          if (this.members.get(u) !== m || m.p !== mine) return;
          m.up = { session, name, mid: w.v.mid, ready: false, n: w.v.n };
          this.mic(m, true);
          this.o.send(u, ['pub', { n: w.v.n, sdp: answer }]);
        } catch (e) {
          this.o.log?.('publish', e);
          this.o.send(u, ['no', { what: 'pub', n: w.v.n }]);
        }
        break;
      }
      case 'live':
        if (m.up?.n === w.v.n) m.up.ready = true;
        break;
      case 'mic':
        this.mic(m, w.v && m.up !== null);
        if (w.v && !m.up) this.o.send(u, ['up', { n: m.n }]);
        break;
      case 'deaf':
        m.deaf = w.v;
        break;
      case 'mute':
        m.mutes = m.mutes.filter((x) => x !== w.v.u);
        if (w.v.on) m.mutes.push(w.v.u);
        break;
      case 'again':
        if (w.v === 'up') { m.up = null; this.mic(m, false); }
        else this.lost(m, 'the phone lost it');
        break;
      case 'ans':
        if (!m.down || m.wait?.n !== w.v.n) return;
        try {
          await this.o.sfu.answer(m.down, w.v.sdp);
          m.wait = null;
          if (this.o.now() - m.failedAt > LONGEST_HOLD_MS) m.fails = 0;
        } catch (e) {
          this.lost(m, e);
        }
        break;
      default:
        return;
    }
    this.everyone();
  }

  private mic(m: Member, on: boolean): void {
    if (m.mic === on) return;
    m.mic = on;
    m.offAt = on ? null : this.o.now();
  }

  // ------------------------------------------------------------------ carrying it out
  /** Everybody's list and everybody's voices, once per turn however much happened in it. */
  private everyone(): void {
    this.round ??= Promise.resolve().then(() => {
      this.round = null;
      for (const m of this.members.values()) { this.tell(m); void this.sync(m); }
      this.o.changed();
    });
  }

  private tell(m: Member): void {
    if (!m.hi || m.awayAt !== null) return;
    const e = this.ears(m);
    // In a venue only the few on the seats matter: fifty people need no list of fifty.
    const list = [...this.members.values()].filter((y) => y !== m && (!this.talkers || this.talkers.includes(y.u))).map((y): [string, number] => {
      const near = this.near(m, y);
      // Whose microphone is open is told only to those who may hear it: at night it would give the vampires away.
      return [y.u, (near && y.mic && y.up?.ready ? MIC : 0) | (near ? NEAR : 0) | (y.deaf ? DEAF : 0)];
    });
    const word: VoiceWord = ['who', { say: e.say !== null && m.say, ...(e.note ? { note: e.note } : {}), ...(m.say ? {} : { restricted: true as const }), list }];
    const text = JSON.stringify(word);
    if (this.told.get(m.u) === text) return;
    this.told.set(m.u, text);
    this.o.send(m.u, word);
  }

  private map(m: Member): Record<string, string> { return Object.fromEntries(Object.entries(m.subs).map(([u, s]) => [s.mid, u])); }

  /** Voices that have to go, by the rules or because they ended. */
  private stale(m: Member): string[] {
    return Object.keys(m.subs).filter((u) => { const y = this.members.get(u); return !y?.up || y.up.session !== m.subs[u]!.of || !this.wants(m, y); });
  }

  /** One phone's connection, one step at a time. */
  private async sync(m: Member): Promise<void> {
    this.dirty.add(m.u);
    if (this.running.has(m.u)) return;
    this.running.add(m.u);
    try {
      while (this.dirty.delete(m.u) && this.members.get(m.u) === m && m.hi && m.awayAt === null) {
        if (m.wait) {
          if (this.stale(m).length > 0 && m.wait.until > this.o.now() + CUT_MS) { m.wait.until = this.o.now() + CUT_MS; this.o.changed(); }
          break;
        }
        if (this.o.now() < m.holdUntil) break;
        await this.step(m);
      }
    } catch (e) {
      if (this.members.get(m.u) === m) this.lost(m, e);
    } finally {
      this.running.delete(m.u);
      this.o.changed();
    }
  }

  private async step(m: Member): Promise<void> {
    const old = this.stale(m);
    if (old.length > 0 && m.down) {
      const mids = old.map((u) => m.subs[u]!.mid);
      for (const u of old) delete m.subs[u];
      this.o.send(m.u, ['map', this.map(m)]);
      await this.o.sfu.drop(m.down, mids);
    }
    const now = [...this.members.values()].filter((y) => y.mic && y.up?.ready && !m.subs[y.u] && this.wants(m, y));
    if (now.length === 0) {
      m.quietAt = m.down && Object.keys(m.subs).length === 0 ? (m.quietAt ?? this.o.now()) : null;
      return;
    }
    m.quietAt = null;
    const fresh = m.down === null;
    const session = m.down ?? (await this.o.sfu.session());
    const from = now.map((y) => ({ u: y.u, session: y.up!.session, name: y.up!.name }));
    const got = await this.o.sfu.pull(session, from);
    if (this.members.get(m.u) !== m) { void this.release(session, got.mids.filter((x) => x !== null)); return; }
    from.forEach((f, i) => { const mid = got.mids[i]; if (mid) m.subs[f.u] = { mid, of: f.session }; });
    const missed = from.filter((_, i) => !got.mids[i]).length;
    m.missed = missed > 0 ? (m.missed || 0) + 1 : 0;
    if (missed > 0) m.holdUntil = this.o.now() + RETRY_MS[Math.min(m.missed, RETRY_MS.length) - 1]!;
    // Nothing came: a new connection was not even begun. One that is in use goes on, and an offer for it has to be answered even though it brings nothing
    // (Cloudflare makes one all the same), or its next exchange is refused.
    if (missed === from.length && (fresh || !got.offer)) return;
    m.down = session;
    if (!got.offer) return this.o.send(m.u, ['map', this.map(m)]);
    m.n += 1;
    m.wait = { n: m.n, until: this.o.now() + ANSWER_MS };
    this.o.send(m.u, ['down', { n: m.n, sdp: got.offer, fresh, map: this.map(m) }]);
    // The world may have moved while the offer was made.
    this.dirty.add(m.u);
  }

  /** The listening connection does not work: another one, a little later each time. */
  private lost(m: Member, why: unknown): void {
    this.o.log?.('down', why);
    this.discard(m);
    const now = this.o.now();
    m.fails = Math.min(m.fails + 1, 8);
    m.failedAt = now;
    m.holdUntil = now + Math.min(LONGEST_HOLD_MS, 250 * 2 ** m.fails);
    this.o.send(m.u, ['map', null]);
    this.o.changed();
  }

  private discard(m: Member): void {
    if (m.down) void this.release(m.down, Object.values(m.subs).map((s) => s.mid));
    m.down = null;
    m.subs = {};
    m.wait = null;
    m.quietAt = null;
  }

  /** A phone could keep an old connection open and go on listening: its voices are taken out of it. */
  private async release(session: string, mids: readonly string[]): Promise<void> {
    if (mids.length === 0) return;
    for (let i = 1; ; i += 1) {
      try {
        await this.o.sfu.drop(session, mids);
        return;
      } catch (e) {
        // Forgotten there: nothing sounds through it any more.
        if ((e as { gone?: boolean }).gone) return;
        if (i >= DROP_TRIES) return this.o.log?.('release', e);
      }
    }
  }

  // ------------------------------------------------------------------ time
  tick(): void {
    const now = this.o.now();
    let moved = false;
    for (const m of [...this.members.values()]) {
      if (m.awayAt !== null && now - m.awayAt >= AWAY_MS) { this.forget(m); moved = true; continue; }
      if (m.wait && now >= m.wait.until) { this.lost(m, 'no answer'); moved = true; }
      if (m.offAt !== null && now - m.offAt >= RESTING_MS) {
        m.offAt = null;
        if (m.up) { m.up = null; this.o.send(m.u, ['up', { n: m.n }]); }
        moved = true;
      }
      if (m.quietAt !== null && now - m.quietAt >= QUIET_MS) { this.discard(m); this.o.send(m.u, ['map', null]); moved = true; }
      if (m.holdUntil !== 0 && now >= m.holdUntil) { m.holdUntil = 0; moved = true; }
    }
    if (moved) this.everyone();
  }

  /** When `tick` has something to do next. */
  next(): number | null {
    let at = Infinity;
    for (const m of this.members.values()) {
      if (m.awayAt !== null) at = Math.min(at, m.awayAt + AWAY_MS);
      if (m.wait) at = Math.min(at, m.wait.until);
      if (m.offAt !== null) at = Math.min(at, m.offAt + RESTING_MS);
      if (m.quietAt !== null) at = Math.min(at, m.quietAt + QUIET_MS);
      if (m.holdUntil !== 0) at = Math.min(at, m.holdUntil);
    }
    return Number.isFinite(at) ? at : null;
  }
}

export { CLOSE_ELSEWHERE };
