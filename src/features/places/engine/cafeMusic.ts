/**
 * What is heard in the café (docs/PLACES.md §10): soft jazz by Kevin MacLeod (CC BY 4.0), the same second of the same song on every phone, because the clock alone says where the
 * list is; under it the murmur of a coffee house (CC0), quieter still.
 */
const HOST = 'https://aliq0330.github.io/socialhub-mobile/media/cafe';
export const CAFE_SONGS: readonly { id: string; title: string; seconds: number }[] = [
  { id: 'cool_vibes', title: 'Cool Vibes', seconds: 218.4 },
  { id: 'night_in_venice', title: 'Night in Venice', seconds: 218.2 },
  { id: 'bossa_bossa', title: 'BossaBossa', seconds: 167.3 },
];
/** Silence between two songs. */
const PAUSE = 6;
export const cafeSongUrl = (id: string): string => `${HOST}/${id}.m4a`;
export const CAFE_AMBIENCE = { url: `${HOST}/ambience.m4a`, seconds: 90 };

/** The song of this moment and when it began (ms). */
export function cafeSongAt(now: number): { id: string; startedAt: number; endsAt: number } {
  const all = CAFE_SONGS.reduce((n, s) => n + s.seconds + PAUSE, 0);
  let at = (now / 1000) % all;
  for (const s of CAFE_SONGS) {
    if (at < s.seconds + PAUSE) return { id: s.id, startedAt: now - at * 1000, endsAt: now + (s.seconds + PAUSE - at) * 1000 };
    at -= s.seconds + PAUSE;
  }
  return { id: CAFE_SONGS[0]!.id, startedAt: now, endsAt: now + CAFE_SONGS[0]!.seconds * 1000 };
}
