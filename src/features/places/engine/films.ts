/**
 * The films of the cinema (docs/PLACES.md §6): open films of the Blender Foundation, licensed CC BY, streamed from the Internet Archive. The database has the
 * same list (`cinema_films`), a test compares them.
 */
import type { VideoNow } from './follow.ts';

/** The best free seat of the hall: in the middle, a few rows from the screen. */
export function bestSeat(seats: readonly { id: string; x: number; z: number }[], taken: ReadonlySet<string>): string | null {
  let best: { id: string; d: number } | null = null;
  for (const s of seats) {
    if (taken.has(s.id)) continue;
    const d = Math.abs(s.x) + 0.8 * Math.abs(s.z - 1);
    if (!best || d < best.d) best = { id: s.id, d };
  }
  return best?.id ?? null;
}

export interface Film {
  id: string;
  title: string;
  seconds: number;
  year: number;
  url: string;
  /** Width by height of the picture. */
  ratio: number;
  /** Who is named, and the licence. */
  credit: string;
  licence: 'CC BY 3.0' | 'CC BY 4.0';
}
const A = 'https://archive.org/download';
export const FILMS: readonly Film[] = [
  { id: 'caminandes', title: 'Caminandes: Llama Drama', seconds: 90, year: 2013, url: `${A}/Caminandes1LlamaDrama/01_llama_drama_1080p.mp4`, ratio: 16 / 9, credit: 'Blender Foundation · caminandes.com', licence: 'CC BY 3.0' },
  { id: 'bunny', title: 'Big Buck Bunny', seconds: 597, year: 2008, url: `${A}/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4`, ratio: 16 / 9, credit: 'Blender Foundation · peach.blender.org', licence: 'CC BY 3.0' },
  { id: 'sintel', title: 'Sintel', seconds: 888, year: 2010, url: `${A}/Sintel/sintel-2048-stereo_512kb.mp4`, ratio: 564 / 240, credit: 'Blender Foundation · sintel.org', licence: 'CC BY 3.0' },
  { id: 'llamigos', title: 'Caminandes: Llamigos', seconds: 150, year: 2016, url: `${A}/CaminandesLlamigos/Caminandes_%20Llamigos-1080p.mp4`, ratio: 16 / 9, credit: 'Blender Foundation · caminandes.com', licence: 'CC BY 3.0' },
  { id: 'steel', title: 'Tears of Steel', seconds: 734, year: 2012, url: `${A}/Tears-of-Steel/tears_of_steel_720p.mp4`, ratio: 862 / 360, credit: 'Blender Foundation · mango.blender.org', licence: 'CC BY 3.0' },
  { id: 'elephants', title: 'Elephants Dream', seconds: 654, year: 2006, url: `${A}/ElephantsDream/ed_1024.mp4`, ratio: 16 / 9, credit: 'Blender Foundation / Netherlands Media Art Institute · elephantsdream.org', licence: 'CC BY 3.0' },
];
export const filmOf = (id: string | null | undefined): Film | null => FILMS.find((f) => f.id === id) ?? null;

/** The screen on the wall of the hall (tools/venues/scenes/cinema_hall.py: `led`), metres. */
export const SCREEN = { x0: -7.6, x1: 7.6, y0: 0.88, y1: 7.08, z: 12.78 } as const;

export interface Show {
  film: string;
  startsAt: number;
}
export interface CinemaNow {
  /** An open hall follows the programme, in a private one the host decides. */
  open: boolean;
  show: (Show & { endsAt: number }) | null;
  next: Show[];
  tickets: Readonly<Record<string, { times: number; stars: number | null }>>;
  stars: Readonly<Record<string, { mean: number; count: number }>>;
  /** A private hall: the YouTube video on the screen, and those that wait. */
  video: VideoNow | null;
  list: readonly QueuedVideo[];
}
export interface QueuedVideo {
  item: string;
  video: string;
  title: string;
  channel: string;
}
const queued = (x: unknown): QueuedVideo | null => {
  const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return typeof r.item === 'string' && typeof r.video === 'string' ? { item: r.item, video: r.video, title: String(r.title ?? ''), channel: String(r.channel ?? '') } : null;
};

export function readCinema(v: unknown, now: number): CinemaNow | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const server = Date.parse(String(r.now));
  const skew = Number.isFinite(server) ? server - now : 0;
  const at = (x: unknown) => Date.parse(String(x)) - skew;
  const map = <T>(x: unknown, f: (y: Record<string, unknown>) => T): Record<string, T> =>
    Object.fromEntries(Object.entries((x && typeof x === 'object' ? x : {}) as Record<string, Record<string, unknown>>).map(([k, y]) => [k, f(y)]));
  const shown = queued(r.video);
  const screen = r.video as Record<string, unknown>;
  return {
    video: shown ? { ...shown, seconds: Number(screen.seconds) || null, playing: screen.playing === true, at: Number(screen.at) || 0, since: now } : null,
    list: (Array.isArray(r.list) ? r.list : []).map(queued).filter((x) => x !== null),
    open: r.kind === 'open',
    show: typeof r.film === 'string' ? { film: r.film, startsAt: at(r.starts_at), endsAt: at(r.ends_at) } : null,
    next: (Array.isArray(r.next) ? (r.next as Record<string, unknown>[]) : []).map((s) => ({ film: String(s.film), startsAt: at(s.starts_at) })),
    tickets: map(r.tickets, (y) => ({ times: Number(y.times) || 1, stars: y.stars === null || y.stars === undefined ? null : Number(y.stars) })),
    stars: map(r.stars, (y) => ({ mean: Number(y.mean) || 0, count: Number(y.count) || 0 })),
  };
}

/**
 * What is on now. The answer of the server is up to a minute old, so an open hall goes on by the programme it already has: a show whose time has come
 * begins at once for everybody who is in the hall.
 */
export function showNow(c: CinemaNow | null, now: number): (Show & { endsAt: number }) | null {
  if (!c) return null;
  const begun = c.open ? c.next.filter((s) => s.startsAt <= now).sort((a, b) => b.startsAt - a.startsAt)[0] : undefined;
  const film = filmOf(begun?.film);
  return begun && film && begun.startsAt > (c.show?.startsAt ?? 0) ? { ...begun, endsAt: begun.startsAt + film.seconds * 1000 } : c.show;
}

/** 'before': it begins later. 'on': it runs. 'after': it is over, the lights are on. */
export const showPhase = (s: { startsAt: number; endsAt: number }, now: number): 'before' | 'on' | 'after' => (now < s.startsAt ? 'before' : now < s.endsAt ? 'on' : 'after');

/** How the picture of a film lies on the screen: whole, with black beside or above it. Shares of the screen's size. */
export function fitFilm(ratio: number, width: number, height: number): { width: number; height: number; left: number; top: number } {
  const w = Math.min(width, height * ratio);
  const h = w / ratio;
  return { width: Math.round(w), height: Math.round(h), left: Math.round((width - w) / 2), top: Math.round((height - h) / 2) };
}

/** A player that has drifted further than this (seconds) is put right; less is not noticed, and jumping costs a load. */
export const DRIFT = 1.2;
