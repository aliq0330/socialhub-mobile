import { isUuid } from '../../../core/relay/wire.ts';

import type { EarNote } from './ears.ts';

/**
 * Between a phone and the voice server (docs/VOICE.md): the frames of the relay, `[kind, value]`, over one WebSocket. A phone never learns the names of
 * sessions and tracks and never asks for somebody's voice: it says what it does with its own microphone and answers what the server offers.
 */
export const VOICE_PATH = 'voice';
/** Whose voices: a game room, a venue room (people talk from the seats), a group before a game. */
export type VoiceKind = 'game' | 'room' | 'crew';
/** `/voice/<id>` is a game (older apps know only that), `/voice/room/<id>` and `/voice/crew/<id>` the others. */
export const voicePath = (kind: VoiceKind, id: string): string => (kind === 'game' ? `${VOICE_PATH}/${id}` : `${VOICE_PATH}/${kind}/${id}`);
export function readVoicePath(pathname: string): { kind: VoiceKind; id: string } | null {
  const [, first, ...rest] = pathname.split('/');
  if (first !== VOICE_PATH || rest.length < 1 || rest.length > 2) return null;
  const [kind, id] = rest.length === 1 ? ['game', rest[0]!] : [rest[0]!, rest[1]!];
  return isUuid(id) && (kind === 'game' && rest.length === 1 || kind === 'room' || kind === 'crew') ? { kind: kind as VoiceKind, id } : null;
}
/** The same person opened the voice of this room somewhere else; that one goes on. */
export const CLOSE_ELSEWHERE = 4410;
/** Longest description of a connection a phone may send (they are about 2 KB). */
export const MAX_SDP = 20_000;
export const MAX_VOICE_FRAME = 24_000;

export interface VoiceIce { urls: string | string[]; username?: string; credential?: string }

/** Flags of a person in the list. */
export const MIC = 1;
/** I would hear them. */
export const NEAR = 2;
/** They switched the sound off. */
export const DEAF = 4;

export interface FromVoice {
  /** After `hi`: how to reach the sound server. */
  you: { ice: VoiceIce[] };
  /** Who is here, as I may know it. `restricted`: a moderator took my voice away. */
  who: { say: boolean; note?: EarNote; restricted?: true; list: [user: string, flags: number][] };
  /** The answer to my own offer. */
  pub: { n: number; sdp: string };
  /** My voice is no longer known to the server: the next time the microphone opens it is published anew. */
  up: { n: number };
  /** An offer with the voices I hear; `fresh` = on a new connection. */
  down: { n: number; sdp: string; fresh: boolean; map: Record<string, string> };
  /** Nothing to answer: whose voice arrives where (`mid`). Null: close the connection. */
  map: Record<string, string> | null;
  no: { what: 'pub' | 'full'; n?: number };
}
export type VoiceWord = { [K in keyof FromVoice]: [K, FromVoice[K]] }[keyof FromVoice];

export interface ToVoice {
  /** Always first, also after the line broke: what this phone has. `k` names this start of the app's voice. */
  hi: { mic: boolean; deaf: boolean; mutes: string[]; up: boolean; down: boolean };
  pub: { n: number; sdp: string; mid: string };
  /** My voice reaches the server. */
  live: { n: number };
  ans: { n: number; sdp: string };
  mic: boolean;
  deaf: boolean;
  mute: { u: string; on: boolean };
  /** A connection is lost for good; it is made anew. */
  again: 'up' | 'down';
  /** Something changed in the room: ask the database. */
  look: 1;
}
export type PhoneWord = { [K in keyof ToVoice]: { k: K; v: ToVoice[K] } }[keyof ToVoice];

export const INSTANCE = /^[a-z0-9]{8,32}$/;
const MOST_MUTES = 100;
const n = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
const sdp = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_SDP && v.startsWith('v=0');

/** Checks what a phone sent; null = refused. */
export function readPhoneWord(kind: string, v: unknown): PhoneWord | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  switch (kind) {
    case 'hi': {
      if (!Array.isArray(o.mutes) || o.mutes.length > MOST_MUTES || !o.mutes.every((u) => typeof u === 'string' && isUuid(u))) return null;
      return { k: 'hi', v: { mic: o.mic === true, deaf: o.deaf === true, mutes: o.mutes as string[], up: o.up === true, down: o.down === true } };
    }
    case 'pub':
      return n(o.n) && sdp(o.sdp) && typeof o.mid === 'string' && /^[\w-]{1,16}$/.test(o.mid) ? { k: 'pub', v: { n: o.n, sdp: o.sdp, mid: o.mid } } : null;
    case 'live':
      return n(o.n) ? { k: 'live', v: { n: o.n } } : null;
    case 'ans':
      return n(o.n) && sdp(o.sdp) ? { k: 'ans', v: { n: o.n, sdp: o.sdp } } : null;
    case 'mic':
    case 'deaf':
      return typeof v === 'boolean' ? { k: kind, v } : null;
    case 'mute':
      return typeof o.u === 'string' && isUuid(o.u) && typeof o.on === 'boolean' ? { k: 'mute', v: { u: o.u, on: o.on } } : null;
    case 'again':
      return v === 'up' || v === 'down' ? { k: 'again', v } : null;
    case 'look':
      return { k: 'look', v: 1 };
    default:
      return null;
  }
}
