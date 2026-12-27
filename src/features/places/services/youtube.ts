import { lookUpUrl, readCard, type VideoCard } from '../engine/youtube';

export type LookUp = { ok: true; card: VideoCard } | { ok: false; why: 'blocked' | 'missing' | 'network' };

const known = new Map<string, VideoCard>();

/** The name of a video, from YouTube's open address for embedding (no key). It also says when the owner does not let it be shown elsewhere. */
export async function lookUp(video: string): Promise<LookUp> {
  const kept = known.get(video);
  if (kept) return { ok: true, card: kept };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const r = await fetch(lookUpUrl(video), { signal: stop.signal });
    if (r.status === 401 || r.status === 403) return { ok: false, why: 'blocked' };
    if (!r.ok) return { ok: false, why: r.status >= 500 ? 'network' : 'missing' };
    const card = readCard(video, await r.json());
    if (!card) return { ok: false, why: 'missing' };
    known.set(video, card);
    return { ok: true, card };
  } catch {
    return { ok: false, why: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
