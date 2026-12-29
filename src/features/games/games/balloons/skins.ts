/** Goods of Balon Savaşı: pattern of the balloons, the gun, the hour of the sky, what flies off a burst balloon, the trail. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). Every player sees their own. */
export interface BalloonLook { /** 0 plain, 1 stripes, 2 dots, 3 stars, 4 hearts, 5 chevrons, 6 swirl. */ pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6; /** Colour of the pattern; the balloon itself always has the colour of the team. */ second: string; /** 0 rubber, 1 pearl, 2 metal foil. */ skin: 0 | 1 | 2 }
export const BALLOONS: Readonly<Record<string, BalloonLook>> = {
  plain: { pattern: 0, second: '#FFFFFF', skin: 0 }, stripes: { pattern: 1, second: '#FFFFFF', skin: 0 }, dots: { pattern: 2, second: '#FFFFFF', skin: 0 }, chevron: { pattern: 5, second: '#1E2A5A', skin: 0 },
  stars: { pattern: 3, second: '#FFF3B8', skin: 1 }, hearts: { pattern: 4, second: '#FF5C93', skin: 1 }, swirl: { pattern: 6, second: '#FFFFFF', skin: 1 }, foil: { pattern: 3, second: '#FFFFFF', skin: 2 },
};
/** The balloon gun: body, trim, tank. */
export const GUNS: Readonly<Record<string, readonly [string, string, string]>> = {
  classic: ['#F6EFE2', '#F0503C', '#58C8E8'], mint: ['#46D3A8', '#0E4A3C', '#FFF3B8'], cherry: ['#F23D5E', '#FFFFFF', '#FFC0D0'], ocean: ['#2F7DE0', '#FFD23F', '#A8ECFF'], royal: ['#6B35D8', '#FFC93C', '#F3D9FF'], gold: ['#FFC42E', '#7A3B12', '#FFF6D0'],
};
/** An hour of the day over the isles: top, middle and foot of the sky; the sun's own colour and strength; what the sky throws on things; clouds in light and in shade; the haze. */
export interface SkyLook { top: string; middle: string; foot: string; sun: string; power: number; fill: string; fillPower: number; lit: string; shade: string; haze: string; stars: number }
export const SKIES: Readonly<Record<string, SkyLook>> = {
  day: { top: '#1F6FE0', middle: '#5DB4F7', foot: '#CDEBFB', sun: '#FFF0D2', power: 2.3, fill: '#A9CBFF', fillPower: 0.92, lit: '#FFFFFF', shade: '#9CC4EE', haze: '#D3EBFB', stars: 0 },
  morning: { top: '#4C8FE8', middle: '#A9CFF5', foot: '#FFE3C4', sun: '#FFE0A8', power: 2.3, fill: '#C3CBFF', fillPower: 0.95, lit: '#FFF3DE', shade: '#C2B4E0', haze: '#FBE3D2', stars: 0 },
  sunset: { top: '#3C3A9A', middle: '#E0708E', foot: '#FFC078', sun: '#FFB468', power: 2.6, fill: '#B9A0F0', fillPower: 0.9, lit: '#FFD2A0', shade: '#A0609E', haze: '#F7B392', stars: 0.15 },
  candy: { top: '#7A5CE8', middle: '#F29CD6', foot: '#FFE0EE', sun: '#FFE9DC', power: 2.2, fill: '#E7B4FF', fillPower: 0.95, lit: '#FFE6F4', shade: '#D79BE8', haze: '#FBD6EC', stars: 0 },
  night: { top: '#0B1550', middle: '#2A3F9C', foot: '#7C8FE0', sun: '#C6D8FF', power: 1.5, fill: '#7F95FF', fillPower: 0.95, lit: '#B4C4FF', shade: '#3A4A9E', haze: '#6B7FD4', stars: 1 },
};
/** What flies off a balloon I burst; an empty list = the colour of the team that lost it. */
export const BURSTS: Readonly<Record<string, readonly string[]>> = { team: [], confetti: ['#FF5A6A', '#FFD23F', '#58E08A', '#46B9FF', '#C07BFF'], snow: ['#FFFFFF', '#CFEFFF', '#9ADCFF'], petals: ['#FFB3D0', '#FF7FB0', '#FFF0F6'], coins: ['#FFD23F', '#FFB01F', '#FFF3B0'] };
/** Behind me in the air; null = nothing but the wind. */
export const TRAILS: Readonly<Record<string, readonly string[] | null>> = { none: null, breeze: ['#FFFFFF', '#DDF2FF'], bubbles: ['#A8ECFF', '#E6D0FF'], stardust: ['#FFE07A', '#FFFFFF'], rainbow: ['#FF5A6A', '#FFB03A', '#FFE14A', '#58E08A', '#46B9FF', '#C07BFF'] };
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && key in table ? table[key]! : Object.values(table)[0]!);
/** The two teams. Never told by colour alone: every sign of a team also has its name or its side. */
export const TEAMS = ['#FFC21A', '#7A3EF0'] as const;
/** The same colours light enough for words on a dark ground (4.5:1), and what is written on the colours themselves. */
export const TEAM_INK = ['#FFD55C', '#CDB4FF'] as const;
/** The balloons on the board: the purple a little lighter, to be seen on dark. */
export const DROPS = ['#FFC21A', '#A67BFF'] as const;
export const ON_TEAM = ['#3A2600', '#FFFFFF'] as const;
