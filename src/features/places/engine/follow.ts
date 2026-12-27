/**
 * Keeps one phone's YouTube player at the moment of the room (docs/PLACES.md §6). Pure: it hears what the player says twice a second and answers with what the
 * player is to do, and, on the host's phone, with what the room is to be told: the host pauses and jumps in YouTube's own controls, everybody follows.
 * An advertisement is never touched: while the picture does not move on nothing is asked of the player, afterwards it catches up.
 */
export interface VideoNow {
  /** One showing of a video: the same video put on again is another one. */
  item: string;
  video: string;
  title: string;
  channel: string;
  /** Its length, once a player has said it. */
  seconds: number | null;
  playing: boolean;
  /** Position in seconds at `since` (ms, this phone's clock). */
  at: number;
  since: number;
}
export const positionAt = (v: VideoNow, now: number): number => (v.playing ? v.at + Math.max(0, now - v.since) / 1000 : v.at);
/** Its end has passed: the server is asked for the next one. */
export const isOver = (v: VideoNow, now: number): boolean => v.playing && v.seconds !== null && positionAt(v, now) > v.seconds + 1.5;

export type PlayerCommand = { cmd: 'load'; video: string; at: number; playing: boolean } | { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'seek'; at: number } | { cmd: 'mute'; on: boolean };
/** YouTube's states: -1 not begun, 0 at the end, 1 plays, 2 paused, 3 loads, 5 ready. */
export interface PlayerReport {
  t: number;
  state: number;
  duration: number;
}
export interface Tell {
  act: 'pause' | 'resume' | 'seek' | 'length';
  item: string;
  value: number;
}
export interface Answer {
  commands: PlayerCommand[];
  tells: Tell[];
}

/** Less than this apart is not noticed; putting it right costs a moment of loading. */
const APART = 2.2;
const SETTLE = 1200;
const PAUSED_FOR = 900;
/** Advertisements that cannot be skipped are shorter than this (seconds). */
const SHORT = 65;
const NOTHING: Answer = { commands: [], tells: [] };

export class Follower {
  host = false;
  /** 'held': this person has paused for themselves. 'blocked': the browser waits for a touch before it plays. */
  view: 'ok' | 'held' | 'blocked' = 'ok';
  private room: VideoNow | null = null;
  private hidden = false;
  private front = true;
  private last: { t: number; state: number; at: number } | null = null;
  /** What the player does until then follows from our own command. */
  private ours = 0;
  private seekAt = -1e9;
  private jumpAt: number | null = null;
  private since: { state: number; at: number } = { state: -2, at: 0 };
  private length = { value: 0, from: 0 };

  /** What the server says about the screen. */
  setRoom(v: VideoNow | null, now: number): PlayerCommand[] {
    const old = this.room;
    this.room = v;
    if (!v) return old && !this.hidden ? [{ cmd: 'pause' }] : [];
    if (this.hidden) return [];
    if (!old || old.item !== v.item) return this.load(v, now);
    if (old.playing !== v.playing) {
      this.ours = now + 1500;
      this.jumpAt = null;
      return v.playing ? [{ cmd: 'seek', at: positionAt(v, now) }, { cmd: 'play' }] : [{ cmd: 'pause' }, { cmd: 'seek', at: v.at }];
    }
    if (Math.abs(positionAt(old, now) - positionAt(v, now)) > 1.5) return [this.seek(positionAt(v, now), now)];
    return [];
  }

  /** Something lies over the player: it stops here only, and comes back to the moment of the room. */
  setHidden(hidden: boolean, now: number): PlayerCommand[] {
    if (hidden === this.hidden) return [];
    this.hidden = hidden;
    if (hidden) return [{ cmd: 'pause' }];
    return this.room ? this.load(this.room, now) : [];
  }

  /** The app goes to the background (the phone stops the video by itself) and comes back. */
  setFront(front: boolean, now: number): PlayerCommand[] {
    if (front === this.front) return [];
    this.front = front;
    if (!front || this.hidden || !this.room?.playing || this.view === 'held') return [];
    return this.resume(now);
  }

  /** "Catch up": the person goes on with the others. */
  resume(now: number): PlayerCommand[] {
    if (!this.room) return [];
    this.view = 'ok';
    this.ours = now + 1500;
    this.since = { state: -2, at: now };
    return [this.seek(positionAt(this.room, now), now), { cmd: 'play' }];
  }

  report(r: PlayerReport, now: number): Answer {
    const v = this.room;
    const last = this.last;
    this.last = { t: r.t, state: r.state, at: now };
    if (this.since.state !== r.state) this.since = { state: r.state, at: now };
    if (!v || this.hidden) return NOTHING;
    const tells: Tell[] = [];
    const commands: PlayerCommand[] = [];
    const say = (act: Tell['act'], value: number) => tells.push({ act, item: v.item, value });
    const dt = last ? (now - last.at) / 1000 : 0;
    const moved = last ? r.t - last.t : 0;
    const moves = r.state === 1 && moved > 0.15;

    // The length: only when it has stayed the same for a while (a live broadcast grows), and a short one only at its end: it could be an advertisement's.
    const whole = Math.floor(r.duration);
    if (whole !== this.length.value) this.length = { value: whole, from: now };
    if (whole >= 1 && moves && now - this.length.from >= 3000 && (v.seconds === null ? whole > SHORT : this.host && whole > v.seconds)) {
      say('length', whole);
      this.room = { ...v, seconds: whole };
    }
    if (r.state === 0) {
      if (v.seconds === null && whole >= 1) {
        say('length', whole);
        this.room = { ...v, seconds: whole };
      }
      this.jumpAt = null;
      return { commands, tells };
    }
    if (!this.front) return { commands, tells };
    // something shorter or longer than the video itself: an advertisement
    if (v.seconds !== null && whole >= 1 && Math.abs(whole - v.seconds) > 2) {
      this.last = null;
      return { commands, tells };
    }

    const mine = now < this.ours;
    const held = now - this.since.at;
    if (r.state === 1) this.view = 'ok';
    else if (v.playing && (r.state === -1 || r.state === 5) && held > 5000) this.view = 'blocked';

    // The host's finger on YouTube's own bar: wait until the video has settled there, then everybody goes along.
    if (this.host && last && !mine && (moved < -1.5 || moved > dt + 1.5)) this.jumpAt = now;
    if (this.jumpAt !== null) {
      if (now - this.jumpAt < SETTLE) return { commands, tells };
      if ((r.state === 3 || r.state === -1) && now - this.jumpAt < 10_000) return { commands, tells };
      this.jumpAt = null;
      if (Math.abs(r.t - positionAt(v, now)) > 1.5) {
        say('seek', r.t);
        this.room = { ...this.room!, at: r.t, since: now };
        return { commands, tells };
      }
    }

    if (!mine && v.playing && r.state === 2 && held >= PAUSED_FOR) {
      if (this.host) {
        say('pause', r.t);
        this.room = { ...this.room!, playing: false, at: r.t, since: now };
      } else this.view = 'held';
      return { commands, tells };
    }
    if (!mine && !v.playing && r.state === 1 && held >= 600) {
      if (this.host) {
        say('resume', r.t);
        this.room = { ...this.room!, playing: true, at: r.t, since: now };
      } else {
        this.ours = now + 1500;
        commands.push({ cmd: 'pause' });
      }
      return { commands, tells };
    }

    const target = positionAt(v, now);
    if (v.playing && moves && !mine && Math.abs(r.t - target) > APART && now - this.seekAt > 7000 && (v.seconds === null || target < v.seconds - 1)) commands.push(this.seek(target, now));
    return { commands, tells };
  }

  /** The page of the player has (again) been opened. */
  opened(now: number): PlayerCommand[] {
    return this.room && !this.hidden ? this.load(this.room, now) : [];
  }

  private seek(at: number, now: number): PlayerCommand {
    this.seekAt = now;
    this.ours = Math.max(this.ours, now + 1500);
    this.jumpAt = null;
    return { cmd: 'seek', at: Math.max(0, at) };
  }

  private load(v: VideoNow, now: number): PlayerCommand[] {
    this.view = 'ok';
    this.last = null;
    this.jumpAt = null;
    this.length = { value: 0, from: now };
    this.since = { state: -2, at: now };
    this.ours = now + 2500;
    this.seekAt = -1e9;
    return [{ cmd: 'load', video: v.video, at: Math.max(0, positionAt(v, now)), playing: v.playing }];
  }
}
