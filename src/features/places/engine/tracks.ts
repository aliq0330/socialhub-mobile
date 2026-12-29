/**
 * The tracks of the night club (docs/PLACES.md §5): all by Kevin MacLeod (incompetech.com), licensed CC BY 4.0, cut to whole bars and served from our own
 * web page (public/media/club). The database has the same list (`club_tracks`), a test compares them.
 */
export type Genre = 'electro' | 'house' | 'disco' | 'latin';
export interface Track {
  id: string;
  title: string;
  seconds: number;
  bpm: number;
  genre: Genre;
}
export const ARTIST = 'Kevin MacLeod';
export const TRACKS: readonly Track[] = [
  { id: 'brain_dance', title: 'Brain Dance', seconds: 129.7, bpm: 124, genre: 'electro' },
  { id: 'voxel_revolution', title: 'Voxel Revolution', seconds: 129.9, bpm: 122, genre: 'electro' },
  { id: 'raving_energy', title: 'Raving Energy', seconds: 129.9, bpm: 122, genre: 'electro' },
  { id: 'voltaic', title: 'Voltaic', seconds: 130, bpm: 120, genre: 'house' },
  { id: 'realizer', title: 'Realizer', seconds: 128.7, bpm: 125, genre: 'house' },
  { id: 'disco_con_tutti', title: 'Disco con Tutti', seconds: 129.4, bpm: 115, genre: 'disco' },
  { id: 'who_likes_to_party', title: 'Who Likes to Party', seconds: 129.3, bpm: 117, genre: 'disco' },
  { id: 'latin_industries', title: 'Latin Industries', seconds: 129.9, bpm: 122, genre: 'latin' },
  { id: 'ethernight_club', title: 'EtherNight Club', seconds: 129.3, bpm: 117, genre: 'house' },
  { id: 'getting_it_done', title: 'Getting it Done', seconds: 129.8, bpm: 135, genre: 'electro' },
];

const HOST = 'https://aliq0330.github.io/socialhub-mobile/media';
export const trackUrl = (id: string): string => `${HOST}/club/${id}.m4a`;
/** The same track as one hears it from the next room: only its low half (made from the first with ffmpeg, docs/VENUE-SCENES.md). */
export const trackFarUrl = (id: string): string => `${HOST}/club/far/${id}.m4a`;
export const weddingUrl = (id: string): string => `${HOST}/wedding/${id}.m4a`;
export const trackOf = (id: string | null): Track | null => TRACKS.find((t) => t.id === id) ?? null;
