import { personOf } from './spots.ts';
import { trackOf } from './tracks.ts';

/** What the server says about the club, in ms of this phone's clock (docs/PLACES.md §5). */
export interface ClubPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  picks: string[] | null;
}
export interface ClubNow {
  play: number;
  /** Null: the house radio. */
  dj: ClubPerson | null;
  track: string | null;
  startedAt: number;
  endsAt: number;
  setLeft: number;
  light: number;
  fog: boolean;
  handsAt: number | null;
  burstAt: number | null;
  likes: number;
  liked: boolean;
  crowd: number;
  djLikes: number;
  myLikes: number;
  queue: ClubPerson[];
}

export function readClub(v: unknown, now: number): ClubNow | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const server = Date.parse(String(r.now));
  const skew = Number.isFinite(server) ? server - now : 0;
  const at = (x: unknown): number | null => {
    const ms = typeof x === 'string' ? Date.parse(x) : NaN;
    return Number.isFinite(ms) ? ms - skew : null;
  };
  const person = (x: unknown): ClubPerson => {
    const p = x as { picks?: unknown };
    return { ...personOf(x), picks: Array.isArray(p.picks) ? p.picks.map(String) : null };
  };
  return {
    play: Number(r.play) || 0, dj: r.dj ? person(r.dj) : null, track: typeof r.track === 'string' ? r.track : null, startedAt: at(r.started_at) ?? now, endsAt: at(r.ends_at) ?? now + 60_000,
    setLeft: Number(r.set_left) || 0, light: Number(r.light) || 0, fog: r.fog === true, handsAt: at(r.hands_at), burstAt: at(r.burst_at), likes: Number(r.likes) || 0, liked: r.liked === true,
    crowd: Number(r.crowd) || 1, djLikes: Number(r.dj_likes) || 0, myLikes: Number(r.my_likes) || 0, queue: Array.isArray(r.queue) ? r.queue.map(person) : [],
  };
}

/** The names a DJ earns with the hearts of the listeners. */
export const DJ_TITLES = [
  { id: 'rookie', from: 0 },
  { id: 'mixer', from: 10 },
  { id: 'resident', from: 50 },
  { id: 'headliner', from: 200 },
  { id: 'legend', from: 1000 },
] as const;
export type DjTitle = (typeof DJ_TITLES)[number]['id'];
export function djTitle(likes: number): { id: DjTitle; next: number | null; part: number } {
  let i = 0;
  while (i + 1 < DJ_TITLES.length && likes >= DJ_TITLES[i + 1]!.from) i += 1;
  const next = DJ_TITLES[i + 1]?.from ?? null;
  const from = DJ_TITLES[i]!.from;
  return { id: DJ_TITLES[i]!.id, next, part: next === null ? 1 : (likes - from) / (next - from) };
}

/** Hearts it takes until the hall goes wild: half of the listeners, two at least where there are two (the database counts the same way). */
export const heartsNeeded = (crowd: number): number => Math.max(Math.min(2, crowd - 1), Math.ceil((crowd - 1) / 2), 1);
/** 0..1: how lively the lights are. The house radio is calm, a DJ starts higher, hearts lift it. */
export const energyOf = (c: ClubNow): number => (c.dj ? Math.min(1, 0.45 + (c.likes / heartsNeeded(c.crowd)) * 0.55) : 0.3);

/** The colours of the desk's six buttons: beams in turn. */
export const LIGHTS: readonly (readonly string[])[] = [
  ['#A24BFF', '#FF3FA4', '#4B6BFF'],
  ['#FF3B5C', '#FF7A3C', '#FF3FA4'],
  ['#2E7BFF', '#35D6FF', '#6B5BFF'],
  ['#28E07A', '#B6FF3C', '#2BE0C8'],
  ['#FFC23C', '#FF8A2B', '#FFF0B0'],
  ['#FF3FA4', '#35D6FF', '#FFE14B'],
];

export const beatOf = (c: ClubNow): { bpm: number; beatAt: number } => ({ bpm: trackOf(c.track)?.bpm ?? 120, beatAt: c.startedAt });
/** Where in the track everybody is now, in seconds; negative: it begins in a moment. */
export const positionOf = (c: Pick<ClubNow, 'startedAt'>, now: number): number => (now - c.startedAt) / 1000;
