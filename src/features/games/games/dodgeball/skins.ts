/** Goods of Yakan Top: ball, trail, hit, court, light and ring. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). */
/** Skin, seams and the pattern (0 = classic, 1 = stripes, 2 = stars, 3 = swirl). Every player sees all balls in their own look. */
export const BALLS: Readonly<Record<string, readonly [string, string, number]>> = {
  classic: ['#FF4A1C', '#FFF1D6', 0], lemon: ['#FFD21F', '#1B2A6B', 1], berry: ['#C81E6E', '#FFD0EC', 3], mint: ['#17C79A', '#F2FFF9', 1], galaxy: ['#3A1C9E', '#8FF0FF', 2], lava: ['#1A0F14', '#FF5A1E', 3], royal: ['#F2B632', '#7A1E3A', 2],
};
/** Tail of MY throws, on every phone: outside, core; null = the colour of the team. */
export const TRAILS: Readonly<Record<string, readonly [string, string] | null>> = { team: null, fire: ['#FF5A10', '#FFE27A'], ice: ['#39C8FF', '#F2FDFF'], toxic: ['#5CFF2E', '#F2FFC8'], violet: ['#A040FF', '#FFD6FF'], gold: ['#FFB31E', '#FFF6D0'] };
/** Sparks and shock wave when MY throw hits; null = the colour of the team. */
export const BURSTS: Readonly<Record<string, readonly [string, string] | null>> = { team: null, sun: ['#FFC21E', '#FFF3C0'], aqua: ['#1EE0E8', '#E0FFFF'], rose: ['#FF4FA8', '#FFE0F2'], lime: ['#9CFF2E', '#F6FFD8'] };
export interface Floor { wood: string; blue: string; red: string; line: string }
/** Wood, paint of the two halves, lines. */
export const FLOORS: Readonly<Record<string, Floor>> = {
  maple: { wood: '#DE9A55', blue: '#0A74F0', red: '#E8213F', line: '#FFFFFF' },
  walnut: { wood: '#8A5534', blue: '#2C62C8', red: '#C8324A', line: '#FFF1D8' },
  ocean: { wood: '#BFE3E8', blue: '#1D6FD8', red: '#FF6F61', line: '#FFFFFF' },
  night: { wood: '#3A3F66', blue: '#2742C0', red: '#A81F6A', line: '#7DF3FF' },
  candy: { wood: '#FFD9E6', blue: '#6FA8FF', red: '#FF7FB0', line: '#FFFFFF' },
};
export interface Light { hall: string; power: number; blue: string; red: string }
/** The lamps of the hall and the neon of the two halves. */
export const LIGHTS: Readonly<Record<string, Light>> = {
  arena: { hall: '#FFF6E8', power: 1, blue: '#2F7BFF', red: '#FF2F55' },
  sunset: { hall: '#FFD9B0', power: 0.95, blue: '#7A5CFF', red: '#FF7A2A' },
  midnight: { hall: '#B9CCFF', power: 0.72, blue: '#1FB8FF', red: '#FF2FA8' },
  aurora: { hall: '#D8FFF0', power: 0.88, blue: '#22E0B8', red: '#B04CFF' },
};
/** The ring under my own figure; null = the colour of my team. */
export const RINGS: Readonly<Record<string, string | null>> = { team: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', gold: '#FFD23F' };

/** Team colours: shirts, names, sparks. */
export const TEAMS = ['#2F7BFF', '#FF3350'] as const;
/** Lighter, for words on a dark ground. */
export const TEAM_INK = ['#8FC0FF', '#FF9DA8'] as const;
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key]! : Object.values(table)[0]!);

/** What the other phones must know about my look: trail and hit, two names. */
export const lookOf = (trail: unknown, burst: unknown): string => `${String(trail)},${String(burst)}`;
export function readLook(look: string | undefined): { trail: readonly [string, string] | null; burst: readonly [string, string] | null } {
  const [a, b] = (look ?? '').split(',');
  return { trail: pick(TRAILS, a), burst: pick(BURSTS, b) };
}
