import type { Sfu } from '../../../src/features/voice/talk/hall.ts';
import type { VoiceIce } from '../../../src/features/voice/talk/wire.ts';

/**
 * Cloudflare Realtime over HTTPS (docs/VOICE.md §4): the SFU that passes the voices on, and the TURN server for networks that let nothing else through.
 * The keys never leave the server.
 */
export interface SfuKeys { app: string; secret: string; url?: string }

const BASE = 'https://rtc.live.cloudflare.com/v1';
const TIMEOUT_MS = 8000;
interface Described { sessionDescription?: { sdp?: string; type?: string }; errorCode?: string; errorDescription?: string }
interface Track { mid?: string; errorCode?: string; errorDescription?: string }

export class SfuError extends Error {
  /** The SFU no longer knows the connection. */
  readonly gone: boolean;
  constructor(message: string, gone = false) { super(message); this.gone = gone; }
}

export function cloudflareSfu(keys: SfuKeys, http: typeof fetch = fetch): Sfu {
  const base = `${keys.url ?? BASE}/apps/${keys.app}/sessions`;
  async function call<T extends object>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await http(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${keys.secret}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await r.text();
    let v: (T & Described) | null = null;
    try { v = JSON.parse(text) as T & Described; } catch { /* an empty or broken answer */ }
    if (!r.ok || v?.errorCode) throw new SfuError(`${method} ${path.replace(/^\/[^/]+/, '/…')}: ${r.status} ${v?.errorCode ?? ''} ${v?.errorDescription ?? ''}`.trim(), r.status === 410);
    return v ?? ({} as T);
  }
  const at = (session: string, rest: string) => `/${encodeURIComponent(session)}${rest}`;
  return {
    async session() {
      const { sessionId } = await call<{ sessionId?: string }>('POST', '/new');
      if (!sessionId) throw new SfuError('no session');
      return sessionId;
    },
    async publish(session, offer, mid, name) {
      const r = await call<Described & { tracks?: Track[] }>('POST', at(session, '/tracks/new'), { sessionDescription: { type: 'offer', sdp: offer }, tracks: [{ location: 'local', mid, trackName: name }] });
      const bad = r.tracks?.find((t) => t.errorCode);
      if (bad || !r.sessionDescription?.sdp) throw new SfuError(`publish: ${bad?.errorCode ?? 'no answer'}`);
      return r.sessionDescription.sdp;
    },
    async pull(session, from) {
      const r = await call<Described & { tracks?: Track[] }>('POST', at(session, '/tracks/new'), { tracks: from.map((f) => ({ location: 'remote', sessionId: f.session, trackName: f.name })) });
      // The results come in the order of the request.
      return { offer: r.sessionDescription?.type === 'offer' ? (r.sessionDescription.sdp ?? null) : null, mids: from.map((_, i) => { const t = r.tracks?.[i]; return t?.mid && !t.errorCode ? t.mid : null; }) };
    },
    async answer(session, sdp) {
      await call('PUT', at(session, '/renegotiate'), { sessionDescription: { type: 'answer', sdp } });
    },
    async drop(session, mids) {
      if (mids.length === 0) return;
      const r = await call<{ tracks?: Track[] }>('PUT', at(session, '/tracks/close'), { tracks: mids.map((mid) => ({ mid })), force: true });
      const bad = r.tracks?.find((t) => t.errorCode && t.errorCode !== 'close_track_error');
      if (bad) throw new SfuError(`close: ${bad.errorCode}`);
    },
  };
}

/** Addresses and a password for the way in, good for `ttl` seconds. */
export async function turnServers(key: string, secret: string, ttl: number, url = BASE, http: typeof fetch = fetch): Promise<VoiceIce[]> {
  const r = await http(`${url}/turn/keys/${key}/credentials/generate-ice-servers`, {
    method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl }), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) throw new SfuError(`turn: ${r.status}`);
  const got = ((await r.json()) as { iceServers?: VoiceIce | VoiceIce[] }).iceServers;
  // Port 53 is blocked by browsers and only makes them wait.
  return (Array.isArray(got) ? got : got ? [got] : []).map((s) => ({ ...s, urls: [s.urls].flat().filter((u) => !/:53(\?|$)/.test(u)) }));
}
