/**
 * The street on the Home tab (docs/HOME-STREET.md): my home first, then up to eight friends, then empty ground. Pure: reads the answer of `home_street`,
 * says how a home looks, what somebody is doing and what I can do at their door. Whether anybody may be seen, entered or knocked at is the server's decision.
 */
import { ROOFS, STYLE_IDS, type StyleId } from './land.ts';

/** Friends on the street; the rest is behind "all" at the end of the row of faces. */
export const STREET_FRIENDS = 8;

export interface StreetHome {
  /** How it looks on the map; null: no place on the map yet. */
  style: StyleId | null;
  roof: number;
  /** Of a home as its owner built it: how many storeys, and 0 gable, 1 hip, 2 shed, null flat. */
  storeys: number;
  top: number | null;
  /** The floor in an apartment building of so many floors; null = a house. */
  floor: number | null;
  floors: number;
  built: boolean;
  canVisit: boolean;
  canKnock: boolean;
  /** People inside, when I may go in. */
  people: number;
}
export interface StreetFriend extends StreetHome {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  online: boolean;
}
export interface Street {
  me: StreetHome;
  friends: readonly StreetFriend[];
  /** All my friends, also those who are not on the street. */
  total: number;
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const int = (v: unknown, or: number, least: number, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(least, Math.min(most, Math.trunc(v))) : or);

function homeOf(v: J): StreetHome {
  const floors = int(v.floors, 0, 0, 7);
  return {
    style: STYLE_IDS.includes(v.style as StyleId) ? (v.style as StyleId) : null,
    roof: int(v.roof, 0, 0, ROOFS.length - 1),
    storeys: int(v.storeys, 1, 1, 9),
    top: typeof v.top === 'number' ? int(v.top, 0, 0, 2) : null,
    floor: floors > 0 && typeof v.floor === 'number' ? int(v.floor, 0, 0, floors - 1) : null,
    floors,
    built: v.built === true,
    canVisit: v.can_visit === true,
    canKnock: v.can_knock === true,
    people: int(v.people, 0, 0, 999),
  };
}
/** What `home_street` says, or a list of friends without their homes (an older database, somebody looking around). */
export function streetOf(v: unknown): Street {
  const r = obj(v);
  const friends = (Array.isArray(r.friends) ? r.friends.map(obj) : [])
    .filter((f) => typeof f.id === 'string' && typeof f.username === 'string')
    .slice(0, STREET_FRIENDS)
    .map((f) => ({ ...homeOf(f), id: f.id as string, username: f.username as string, name: typeof f.name === 'string' && f.name ? f.name : (f.username as string), avatarUrl: typeof f.avatar === 'string' ? f.avatar : null, online: f.online === true }));
  return { me: homeOf(obj(r.me)), friends, total: Math.max(friends.length, int(r.total, 0, 0, 1e6)) };
}

/** Somebody who looks at a house does not see it change places: who was on the street stays where they are, new faces come at the end. */
export function keepPlaces(before: readonly string[], friends: readonly StreetFriend[]): StreetFriend[] {
  const at = new Map(before.map((id, i) => [id, i]));
  return friends.map((f, i) => ({ f, k: at.get(f.id) ?? before.length + i })).sort((a, b) => a.k - b.k).map((x) => x.f);
}

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
/** The pictures of a home (`street/pictures.ts`): the house, and what is laid over it when somebody is in: at night the light of its windows, by day the open door and curtains. */
export function pictureOf(h: StreetHome, id: string, day = false): { house: string; light: string } {
  const { house, light } = eveningOf(h, id);
  return day ? { house: `${house}_day`, light: light.replace(/_lit$/, '_in') } : { house, light };
}
function eveningOf(h: StreetHome, id: string): { house: string; light: string } {
  if (h.floor !== null) return { house: `flats_${h.floors}`, light: `flats_${h.floors}_lit` };
  if (h.style === 'own') {
    const kind = h.top === 1 ? 'hip' : h.top !== null ? 'gable' : h.storeys > 1 ? 'flat' : 'low';
    return { house: `own_${kind}`, light: `own_${kind}_lit` };
  }
  // without a place on the map nobody has chosen a look: a cottage, always with the same roof
  const style = h.style ?? 'cottage';
  return { house: `${style}_${h.style ? h.roof : hash(id) % ROOFS.length}`, light: `${style}_lit` };
}

/** `home`: online and in no venue; `out`: in a venue, and I may know it; `away`: not here, or it is not told. */
export type Whereabouts = 'home' | 'out' | 'away';
export const whereIs = (f: Pick<StreetFriend, 'online'>, venue: string | undefined): Whereabouts => (venue && venue !== 'home' ? 'out' : f.online ? 'home' : 'away');

/** What the button under a friend's house does. */
export type StreetAct = 'join' | 'enter' | 'knock' | 'ring' | 'profile';
export function actAt(f: StreetFriend, at: Whereabouts): StreetAct {
  if (at === 'out') return 'join';
  if (f.canVisit) return 'enter';
  if (f.canKnock && at === 'home') return f.floor === null ? 'knock' : 'ring';
  return 'profile';
}

export type StreetPlace = { kind: 'me'; home: StreetHome } | { kind: 'friend'; friend: StreetFriend } | { kind: 'free'; no: number };
/** What stands on the street, from left to right. Empty ground invites: two plots for somebody without friends, one while there is room. */
export function placesOf(s: Street): StreetPlace[] {
  const free = s.friends.length === 0 ? 2 : s.total > s.friends.length ? 0 : 1;
  return [{ kind: 'me', home: s.me }, ...s.friends.map((friend) => ({ kind: 'friend' as const, friend })), ...Array.from({ length: free }, (_, no) => ({ kind: 'free' as const, no }))];
}

/** How much of a house's square picture is ever used from below: the tallest one ends here. */
export const TALL = 0.84;
/** Metres an avatar is tall in the picture, points per metre, and how wide one house with its garden is.
 * `tall`: the height the houses may take; on a short phone they are smaller, so the button under them stays above the tab bar. */
export function streetSize(width: number, tall = Infinity): { step: number; side: number; metre: number } {
  const step = Math.round(Math.max(250, Math.min(width * 0.92, tall / TALL, 440)));
  return { step, side: (width - step) / 2, metre: step * 0.176 };
}
/** The house I stand in front of when the street has moved this far. */
export const placeAt = (x: number, step: number, count: number): number => Math.max(0, Math.min(count - 1, Math.round(x / step)));
/** How I walk when the street moves at `v` points a second: standing, walking or running, and to which side. */
export function gait(v: number, metre: number): { clip: 'Idle' | 'Walk' | 'Run'; speed: number; side: -1 | 0 | 1 } {
  const speed = Math.abs(v) / metre;
  if (speed < 0.25) return { clip: 'Idle', speed: 0, side: 0 }; // i18n-ignore: clip name
  return { clip: speed > 5 ? 'Run' : 'Walk', speed, side: v > 0 ? 1 : -1 }; // i18n-ignore: clip names
}

/** Where the windows of a floor are in the picture of a building, as shares of its height from below (the camera of `tools/street/render.py`). */
export function floorBand(floors: number, floor: number): { from: number; to: number; middle: number } {
  const view = Math.max(8.7, 1.72 * floors + 3.9);
  const up = (h: number): number => (3.52 + ((h - 2.9) * 22) / 23.6) / view;
  const from = 0.1 + (floor === 0 ? 0 : 1.5 + (floor - 1) * 1.2);
  const to = 0.1 + 1.5 + floor * 1.2;
  return { from: up(from), to: up(to), middle: up((from + to) / 2) };
}
