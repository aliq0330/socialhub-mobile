/**
 * Who hears whom (docs/VOICE.md). Everybody speaks on at most one channel and listens to some: a person hears exactly those whose channel is among
 * the ones they listen to. Every game says for its own match who may do what (`talk` of its engine); the voice server carries it out by giving a phone
 * only the voices it may hear, so nobody can listen in with a changed app. Pure, shared by the app, the games server and the voice server.
 */

/** Why somebody cannot talk to everybody just now; the app has a sentence for each. */
export type EarNote = 'silent' | 'team' | 'pack' | 'out' | 'secret' | 'describing' | 'watching' | 'waiting' | 'listening';
const NOTES: readonly string[] = ['silent', 'team', 'pack', 'out', 'secret', 'describing', 'watching', 'waiting', 'listening'];

export interface Ears {
  /** The channel a person speaks on; null = nobody hears them. */
  say: string | null;
  hear: readonly string[];
  note?: EarNote;
}
/** By user id. Who is missing only watches. */
export type Talk = Record<string, Ears>;

/** The channel of everybody. */
export const ALL = 'a';
export const OPEN: Ears = { say: ALL, hear: [ALL] };
export const SILENT: Ears = { say: null, hear: [ALL], note: 'silent' };
export const WATCHING: Ears = { say: null, hear: [ALL], note: 'watching' };
/** In a venue without a seat at the top: one listens. */
export const LISTENING: Ears = { say: null, hear: [ALL], note: 'listening' };
/** A match whose rules have not arrived yet: nobody hears anybody. */
export const WAITING: Ears = { say: null, hear: [], note: 'waiting' };

export const hears = (listener: Ears, speaker: Ears): boolean => speaker.say !== null && listener.hear.includes(speaker.say);

export const talkOf = (people: readonly string[], ears: (id: string, seat: number) => Ears): Talk => Object.fromEntries(people.map((p, i) => [p, ears(p, i)]));
/** Every side only among itself. */
export const inTeams = (people: readonly string[], side: (id: string, seat: number) => number): Talk =>
  talkOf(people, (p, i) => { const c = `t${side(p, i)}`; return { say: c, hear: [c], note: 'team' }; });
/** Everybody with everybody. */
export const openTalk = (people: readonly string[]): Talk => talkOf(people, () => OPEN);

/** What the games server says about one match. `talk` null = the match is over: everybody may talk again. */
export interface TalkWord { room: string; session: string; talk: Talk | null }

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHANNEL = /^[a-z0-9]{1,4}$/;
const MOST_PEOPLE = 64;

export function readTalkWord(raw: unknown): TalkWord | null {
  const w = raw as { room?: unknown; session?: unknown; talk?: unknown } | null;
  if (!w || typeof w !== 'object' || !ID.test(String(w.room)) || !ID.test(String(w.session))) return null;
  if (w.talk === null) return { room: String(w.room), session: String(w.session), talk: null };
  if (!w.talk || typeof w.talk !== 'object') return null;
  const rows = Object.entries(w.talk as Record<string, Partial<Ears> | null>);
  if (rows.length > MOST_PEOPLE) return null;
  const talk: Talk = {};
  for (const [id, e] of rows) {
    if (!e || !Array.isArray(e.hear) || e.hear.length > 8 || !e.hear.every((c) => typeof c === 'string' && CHANNEL.test(c)) || !(e.say === null || (typeof e.say === 'string' && CHANNEL.test(e.say)))) return null;
    talk[id] = { say: e.say ?? null, hear: [...e.hear], ...(NOTES.includes(e.note as string) ? { note: e.note as EarNote } : {}) };
  }
  return { room: String(w.room), session: String(w.session), talk };
}
