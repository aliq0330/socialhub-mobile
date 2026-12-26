import type { ArenaSettings } from '../../../kit/arena/types.ts';

export const DAYS = ['noon', 'golden', 'night'] as const;
export const AIRS = ['clear', 'rain', 'snow', 'fog'] as const;
export type Day = (typeof DAYS)[number];
export type Air = (typeof AIRS)[number];

/**
 * Hour and weather of a match. "Surprise" is drawn from the number of the match, which server and phones both know: a phone builds the picture of the
 * neighbourhood before the first word from the server.
 */
export function skyOf(settings: ArenaSettings, match: string): { day: number; air: number } {
  let h = 2166136261;
  for (let i = 0; i < match.length; i += 1) h = Math.imul(h ^ match.charCodeAt(i), 16777619) >>> 0;
  const next = (): number => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; };
  const [d, a] = [next(), next()];
  const day = (DAYS as readonly string[]).indexOf(String(settings.day));
  const air = (AIRS as readonly string[]).indexOf(String(settings.weather));
  return { day: day >= 0 ? day : Math.floor(d * DAYS.length), air: air >= 0 ? air : a < 0.55 ? 0 : a < 0.72 ? 1 : a < 0.88 ? 2 : 3 };
}
