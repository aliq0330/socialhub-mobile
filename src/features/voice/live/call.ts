import { TopicLine, type LineSocket } from '../../../core/relay/topicLine.ts';
import type { EarNote } from '../talk/ears.ts';
import { tuneAnswer } from '../talk/sdp.ts';
import { CLOSE_ELSEWHERE, DEAF, MIC, NEAR, voicePath, type FromVoice, type ToVoice, type VoiceIce, type VoiceKind } from '../talk/wire.ts';
import { CLOSE_NOT_MEMBER } from '../../../core/relay/wire.ts';

/**
 * One phone in the voice chat of a room (docs/VOICE.md). It holds the line to the voice server and at most two WebRTC connections: one for the own voice,
 * made when the microphone is opened, one for everybody else's, made when somebody speaks. The microphone starts closed and is asked for only when it is
 * opened. Losing any part repairs itself. Pure: WebRTC and the line come in from outside, so it runs in the tests, the browser and the app alike.
 */

/** What the browser and the native library have in common. */
export interface Rtc {
  peer(ice: VoiceIce[]): RTCPeerConnection;
  /** Asks for the microphone. Throws `denied` or `device`. */
  mic(): Promise<MediaStreamTrack>;
  /**
   * Hears by itself whether somebody speaks into the microphone, where the encoder alone does not notice silence well enough (a browser on a computer).
   * `heard` is called with every change; before the first call it is quiet.
   */
  listen?(track: MediaStreamTrack, heard: (speech: boolean) => void): { stop(): void } | null;
  /** Lets a voice sound until `stop`; it arrives switched off (`enabled`). */
  play(track: MediaStreamTrack): { stop(): void };
  /** The phone's sound belongs to the conversation (or no longer); said again when a connection stands. */
  active(on: boolean): void;
}

export type MicState = 'off' | 'opening' | 'on';
/** `idle`: closed by itself after a long silence. */
export type VoiceProblem = 'denied' | 'device' | 'network' | 'idle';
export interface VoicePerson { id: string; mic: boolean; near: boolean; deaf: boolean }
export interface VoiceState {
  line: 'connecting' | 'open' | 'elsewhere';
  mic: MicState;
  problem: VoiceProblem | null;
  /** The game (or a moderator) lets me be heard now. */
  say: boolean;
  note: EarNote | null;
  restricted: boolean;
  people: readonly VoicePerson[];
  /** Who is talking right now; myself as `me`. */
  speaking: readonly string[];
  deaf: boolean;
  mutes: readonly string[];
}

export interface VoiceCallOptions {
  url: string;
  /** Default: a game room. */
  kind?: VoiceKind;
  room: string;
  /** Names this start of the app: 8-32 small letters and digits. */
  instance: string;
  getAccessToken: () => Promise<string | null>;
  rtc: Rtc;
  deaf?: boolean;
  mutes?: readonly string[];
  /** After how long a silence the microphone closes by itself; null = never (a group). */
  idleMs?: number | null;
  onState(state: VoiceState): void;
  createSocket?: (url: string, protocols: string[]) => LineSocket;
  now?: () => number;
}

export const ME = 'me';
const GATHER_MS = 1500;
const LIVE_MS = 15_000;
/** The server keeps a closed microphone's place for 20 s; a little earlier we publish anew. */
const RESTING_MS = 17_000;
/** A connection that says `disconnected` often comes back by itself. */
const SHAKY_MS = 2500;
const LEVEL_EVERY_MS = 200;
const LOUD = 0.015;
const HANG_MS = 600;
/** An open microphone nobody spoke into for so long was forgotten. */
export const IDLE_MS = 5 * 60_000;
const PUB_TRIES = 4;

interface Up { pc: RTCPeerConnection; sender: RTCRtpSender; n: number; live: boolean }
interface Down { pc: RTCPeerConnection; tracks: Map<string, MediaStreamTrack>; playing: Map<string, { stop(): void }> }

export class VoiceCall {
  state: VoiceState;
  private readonly o: VoiceCallOptions;
  private readonly line: TopicLine<object>;
  private readonly now: () => number;
  private ice: VoiceIce[] | null = null;
  private up: Up | null = null;
  private down: Down | null = null;
  private map: Record<string, string> = {};
  private track: MediaStreamTrack | null = null;
  private listener: { stop(): void } | null = null;
  private speech = true;
  private n = 0;
  private tries = 0;
  private offAt = 0;
  private spokeAt = 0;
  private closed = false;
  private away = false;
  private queue: Promise<void> = Promise.resolve();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly heard = new Map<string, number>();
  private levels: ReturnType<typeof setInterval> | null = null;
  private measuring = false;

  constructor(o: VoiceCallOptions) {
    this.o = o;
    this.now = o.now ?? Date.now;
    this.state = { line: 'connecting', mic: 'off', problem: null, say: true, note: null, restricted: false, people: [], speaking: [], deaf: o.deaf ?? false, mutes: o.mutes ?? [] };
    this.line = new TopicLine<object>({
      url: o.url, topic: o.room, path: () => `${voicePath(o.kind ?? 'game', o.room)}?k=${o.instance}`, getAccessToken: o.getAccessToken, onPacket: () => undefined,
      onFrame: (kind, value) => this.hear(kind, value), onOpen: () => this.hello(), onLost: (code) => this.lost(code), createSocket: o.createSocket, now: o.now,
    });
  }

  // ------------------------------------------------------------------ what a person does
  async setMic(on: boolean): Promise<void> {
    if (this.closed || on === (this.state.mic !== 'off')) return;
    if (!on) return this.micOff(null);
    this.set({ mic: 'opening', problem: null });
    let track: MediaStreamTrack;
    try {
      track = await this.o.rtc.mic();
    } catch (e) {
      if (this.state.mic === 'opening') this.set({ mic: 'off', problem: (e as Error).message === 'denied' ? 'denied' : 'device' });
      return;
    }
    // Closed again while the phone was asking.
    if (this.closed || this.state.mic !== 'opening' || this.track) return track.stop();
    this.track = track;
    this.listener = this.o.rtc.listen?.(track, (on) => { this.speech = on; this.gate(); }) ?? null;
    this.speech = this.listener === null;
    this.gate();
    this.spokeAt = this.now();
    this.tries = 0;
    // A phone call or an unplugged headset takes the microphone away.
    track.addEventListener('ended', () => { if (this.track === track) this.micOff('device'); });
    if (this.up?.live && this.now() - this.offAt < RESTING_MS && this.say('mic', true)) {
      try {
        await this.up.sender.replaceTrack(track);
        if (this.track === track) this.set({ mic: 'on' });
        return;
      } catch { /* published anew */ }
    }
    await this.publish();
  }

  /** Nothing is sent and the phone's microphone is let go. */
  private micOff(problem: VoiceProblem | null): void {
    void this.up?.sender.replaceTrack(null).catch(() => undefined);
    this.letGo();
    this.offAt = this.now();
    if (this.up && !this.up.live) this.closeUp();
    this.say('mic', false);
    this.set({ mic: 'off', problem });
  }

  private letGo(): void {
    this.listener?.stop();
    this.listener = null;
    this.track?.stop();
    this.track = null;
  }

  /** What goes out: speech, and only while the game lets me be heard. Otherwise the encoder gets pure silence and sends next to nothing. */
  private gate(): void { if (this.track) this.track.enabled = this.state.say && this.speech; }

  setDeaf(on: boolean): void {
    if (this.state.deaf === on) return;
    this.set({ deaf: on });
    this.say('deaf', on || this.away);
    this.sound();
  }

  /** Nobody listens just now (the app is in the background, the sound of the place is off): no voice is sent here, and nothing else changes. */
  setAway(on: boolean): void {
    if (this.away === on) return;
    this.away = on;
    this.say('deaf', on || this.state.deaf);
    this.sound();
  }

  mute(user: string, on: boolean): void {
    this.set({ mutes: on ? [...new Set([...this.state.mutes, user])] : this.state.mutes.filter((u) => u !== user) });
    this.say('mute', { u: user, on });
    this.sound();
  }

  /** The room changed (a match began, somebody was blocked): the server asks the database again. */
  look(): void { this.say('look', 1); }

  close(): void {
    this.closed = true;
    this.letGo();
    this.line.close();
    this.closeUp();
    this.closeDown();
    for (const t of this.timers) clearTimeout(t);
    if (this.levels) clearInterval(this.levels);
    this.levels = null;
  }

  // ------------------------------------------------------------------ the line
  private say<K extends keyof ToVoice>(kind: K, value: ToVoice[K]): boolean { return this.line.frame(kind, value); }

  private hello(): void {
    this.set({ line: 'open' });
    this.say('hi', { mic: this.state.mic === 'on', deaf: this.state.deaf || this.away, mutes: [...this.state.mutes], up: this.up?.live === true, down: this.down !== null });
  }

  private lost(code?: number): void {
    if (this.closed) return;
    if (code === CLOSE_ELSEWHERE || code === CLOSE_NOT_MEMBER) {
      // Another phone of mine goes on, or I am no longer in the room: this one is silent and does not fight.
      this.micOff(null);
      this.closeUp();
      this.closeDown();
      this.close();
      this.state = { ...this.state, line: 'elsewhere', people: [], speaking: [] };
      this.o.onState(this.state);
      return;
    }
    this.set({ line: 'connecting' });
  }

  private hear(kind: string, value: unknown): void {
    if (this.closed) return;
    switch (kind as keyof FromVoice) {
      case 'you': {
        this.ice = (value as FromVoice['you']).ice;
        if (this.state.mic !== 'off' && this.track && !this.up?.live) void this.publish();
        return;
      }
      case 'who': {
        const w = value as FromVoice['who'];
        // Whoever may not speak is not to blame for being silent.
        if (w.say && !this.state.say) this.spokeAt = this.now();
        this.set({ say: w.say, note: w.note ?? null, restricted: w.restricted === true, people: w.list.map(([id, f]) => ({ id, mic: (f & MIC) !== 0, near: (f & NEAR) !== 0, deaf: (f & DEAF) !== 0 })) });
        this.gate();
        return;
      }
      case 'pub': {
        const p = value as FromVoice['pub'];
        const up = this.up;
        if (up?.n === p.n) up.pc.setRemoteDescription({ type: 'answer', sdp: tuneAnswer(p.sdp) }).catch(() => this.upFailed(up));
        return;
      }
      case 'up':
        if (this.state.mic !== 'off' && this.track) void this.publish(); else this.closeUp();
        return;
      case 'down':
        this.inTurn(() => this.offered(value as FromVoice['down']));
        return;
      case 'map':
        this.inTurn(async () => { if (value === null) this.closeDown(); else { this.map = value as Record<string, string>; this.sound(); } });
        return;
      case 'no': {
        const no = value as FromVoice['no'];
        if (no.what === 'pub' && this.up?.n === no.n) this.upFailed(this.up!);
        return;
      }
      default:
    }
  }

  // ------------------------------------------------------------------ my voice
  private async publish(): Promise<void> {
    this.closeUp();
    // Without the addresses there is no way yet; `you` brings them and comes back here.
    if (!this.track || !this.ice || this.closed) return;
    this.set({ mic: 'opening' });
    this.n += 1;
    const pc = this.peer();
    const tr = pc.addTransceiver(this.track, { direction: 'sendonly' });
    const up: Up = { pc, sender: tr.sender, n: this.n, live: false };
    this.up = up;
    this.watch(pc, () => {
      if (this.up !== up || up.live) return;
      up.live = true;
      this.tries = 0;
      this.say('live', { n: up.n });
      if (this.track) this.set({ mic: 'on' });
    }, () => this.upFailed(up));
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await this.gathered(pc);
      if (this.up !== up) return;
      // Not sent: the line is gone just now, and `you` starts it again.
      this.say('pub', { n: up.n, sdp: pc.localDescription!.sdp, mid: tr.mid ?? '0' });
    } catch {
      return this.upFailed(up);
    }
    this.later(LIVE_MS, () => { if (this.up === up && !up.live && this.state.line === 'open') this.upFailed(up); });
  }

  private upFailed(up: Up): void {
    if (this.up !== up) return;
    this.closeUp();
    if (this.state.mic === 'off') return;
    this.tries += 1;
    if (this.tries >= PUB_TRIES) return this.micOff('network');
    this.set({ mic: 'opening' });
    this.later(500 * 2 ** this.tries, () => { if (!this.up && this.state.mic !== 'off') void this.publish(); });
  }

  private closeUp(): void {
    const up = this.up;
    this.up = null;
    up?.pc.close();
    this.rest();
  }

  // ------------------------------------------------------------------ the others
  private inTurn(work: () => Promise<void>): void {
    this.queue = this.queue.then(() => (this.closed ? undefined : work())).catch(() => { this.closeDown(); this.say('again', 'down'); });
  }

  private async offered({ n, sdp, fresh, map }: FromVoice['down']): Promise<void> {
    if (fresh || !this.down) {
      this.closeDown();
      const pc = this.peer();
      const down: Down = { pc, tracks: new Map(), playing: new Map() };
      this.down = down;
      pc.addEventListener('track', (e) => { const mid = e.transceiver.mid; if (mid === null || !e.track) return; e.track.enabled = false; down.tracks.set(mid, e.track); this.sound(); });
      this.watch(pc, () => undefined, () => { if (this.down === down) { this.closeDown(); this.say('again', 'down'); } });
    }
    const { pc } = this.down!;
    this.map = map;
    await pc.setRemoteDescription({ type: 'offer', sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await this.gathered(pc);
    this.say('ans', { n, sdp: pc.localDescription!.sdp });
    this.sound();
  }

  /** Lets exactly those voices sound that are mine to hear. */
  private sound(): void {
    const d = this.down;
    if (!d) return;
    for (const [mid, track] of d.tracks) {
      const user = this.map[mid];
      const on = user !== undefined && !this.state.deaf && !this.away && !this.state.mutes.includes(user);
      const playing = d.playing.get(mid);
      if (on && !playing) d.playing.set(mid, this.o.rtc.play(track));
      else if (!on && playing) { playing.stop(); d.playing.delete(mid); }
    }
  }

  private closeDown(): void {
    const d = this.down;
    this.down = null;
    this.map = {};
    if (d) { for (const p of d.playing.values()) p.stop(); d.pc.close(); }
    this.rest();
  }

  // ------------------------------------------------------------------ both
  private peer(): RTCPeerConnection {
    this.o.rtc.active(true);
    this.levels ??= setInterval(() => void this.measure(), LEVEL_EVERY_MS);
    return this.o.rtc.peer(this.ice ?? []);
  }

  /** No connection left: the phone's sound belongs to the app again. */
  private rest(): void {
    if (this.up || this.down) return;
    if (this.levels) { clearInterval(this.levels); this.levels = null; }
    this.heard.clear();
    this.set({ speaking: [] });
    this.o.rtc.active(false);
  }

  private watch(pc: RTCPeerConnection, stands: () => void, failed: () => void): void {
    let done = false;
    pc.addEventListener('connectionstatechange', () => {
      if (done) return;
      if (pc.connectionState === 'connected') { this.o.rtc.active(true); stands(); }
      if (pc.connectionState === 'failed') { done = true; failed(); }
      if (pc.connectionState === 'disconnected') this.later(SHAKY_MS, () => { if (!done && pc.connectionState === 'disconnected') { done = true; failed(); } });
    });
  }

  private gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((done) => {
      const ok = () => { if (pc.iceGatheringState === 'complete') done(); };
      pc.addEventListener('icegatheringstatechange', ok);
      this.later(GATHER_MS, done);
    });
  }

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) fn(); }, ms);
    this.timers.add(t);
  }

  /** Who is talking: measured on this phone, nothing is sent for it. */
  private async measure(): Promise<void> {
    if (this.measuring) return;
    this.measuring = true;
    try {
      const now = this.now();
      const level = async (pc: RTCPeerConnection, type: string, who: (r: { mid?: string; trackIdentifier?: string }) => string | undefined) => {
        (await pc.getStats()).forEach((r: { type: string; kind?: string; audioLevel?: number; mid?: string; trackIdentifier?: string }) => {
          const user = r.type === type && r.kind === 'audio' && (r.audioLevel ?? 0) > LOUD ? who(r) : undefined;
          if (user) this.heard.set(user, now);
        });
      };
      if (this.up?.live && this.track && this.state.say) await level(this.up.pc, 'media-source', () => ME);
      const d = this.down;
      if (d) await level(d.pc, 'inbound-rtp', (r) => { const mid = r.mid ?? [...d.tracks].find(([, t]) => t.id === r.trackIdentifier)?.[0]; return mid !== undefined && d.playing.has(mid) ? this.map[mid] : undefined; });
      for (const [u, at] of this.heard) if (now - at > HANG_MS || (u === ME && !this.track)) this.heard.delete(u);
      if (this.heard.has(ME) || !this.state.say) this.spokeAt = now;
      const speaking = [...this.heard.keys()].sort();
      if (speaking.join() !== this.state.speaking.join()) this.set({ speaking });
      const idle = this.o.idleMs === undefined ? IDLE_MS : this.o.idleMs;
      if (idle !== null && this.state.mic === 'on' && now - this.spokeAt > idle) this.micOff('idle');
    } catch {
      // the connection was just closed
    } finally {
      this.measuring = false;
    }
  }

  private set(change: Partial<VoiceState>): void {
    if (this.closed) return;
    const before = this.state;
    if (Object.entries(change).every(([k, v]) => before[k as keyof VoiceState] === v || (Array.isArray(v) && v.length === 0 && (before[k as keyof VoiceState] as unknown[]).length === 0))) return;
    this.state = { ...before, ...change };
    this.o.onState(this.state);
  }
}
