/** Stadiums, shirts and heads of head football. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Day { top: string; low: string; key: string; rim: string; grass: string; grass2: string; stand: string; glow: number; power: number; lamps: number; crowd: number; falls: string | null; fog: string }
export const DAYS: Readonly<Record<string, Day>> = {
  night: { top: '#050A24', low: '#1D3B7A', key: '#EAF2FF', rim: '#7FB0FF', grass: '#2C9A45', grass2: '#23823A', stand: '#1B2447', glow: 0.4, power: 2.2, lamps: 1, crowd: 0.62, falls: null, fog: '#16285A' },
  day: { top: '#2C86E8', low: '#BFE6FF', key: '#FFF4DC', rim: '#BFE0FF', grass: '#4DB848', grass2: '#3FA43C', stand: '#8FA3B8', glow: 0.55, power: 2.6, lamps: 0, crowd: 0.95, falls: null, fog: '#BFE6FF' },
  sunset: { top: '#3A2A7C', low: '#FF9A5A', key: '#FFD09A', rim: '#FF7AA8', grass: '#4A9E3C', grass2: '#3D8A32', stand: '#5A3A5E', glow: 0.45, power: 2.4, lamps: 0.55, crowd: 0.75, falls: null, fog: '#E08A6A' },
  snow: { top: '#5E7FA8', low: '#DCEBF7', key: '#F4F9FF', rim: '#BFD8FF', grass: '#DCE9F2', grass2: '#C9DAE8', stand: '#6E8299', glow: 0.55, power: 2.1, lamps: 0.5, crowd: 0.85, falls: '#FFFFFF', fog: '#DCEBF7' },
  // Places of their own, built in Blender (`view/place.ts`): here only their sky and the light on the players.
  street: { top: '#4C86C6', low: '#FFD3A0', key: '#FFDDB4', rim: '#FFB070', grass: '#3E8A62', grass2: '#3E8A62', stand: '#8A7A6A', glow: 0.5, power: 2.5, lamps: 0, crowd: 0.9, falls: null, fog: '#F4C9A0' },
  roof: { top: '#140C38', low: '#B2486E', key: '#FFD9B8', rim: '#8C7BFF', grass: '#2C7A3A', grass2: '#2C7A3A', stand: '#3A2A5E', glow: 0.42, power: 2.1, lamps: 0.6, crowd: 0.62, falls: null, fog: '#6B4C8C' },
  winter: { top: '#07122E', low: '#3E6FA8', key: '#EAF1FF', rim: '#FFB878', grass: '#DCE9F2', grass2: '#DCE9F2', stand: '#5C7FB8', glow: 0.45, power: 2.1, lamps: 0.5, crowd: 0.68, falls: '#FFFFFF', fog: '#5C7FB8' },
  // From the store (docs/GAME-STORE.md).
  beach: { top: '#1FA5D8', low: '#FFE9B8', key: '#FFF2D2', rim: '#9BE8FF', grass: '#EBCB88', grass2: '#DFBA72', stand: '#3FA7A0', glow: 0.55, power: 2.6, lamps: 0, crowd: 0.95, falls: null, fog: '#FFE9B8' },
  neon: { top: '#07021A', low: '#5A1A8C', key: '#E6D6FF', rim: '#3DF0FF', grass: '#2A2F78', grass2: '#212560', stand: '#24104A', glow: 0.42, power: 2.1, lamps: 1, crowd: 0.7, falls: null, fog: '#3A1670' },
  volcano: { top: '#1A0505', low: '#D9481C', key: '#FFD3A0', rim: '#FF6A3C', grass: '#5C4A44', grass2: '#4D3D38', stand: '#3A1A18', glow: 0.42, power: 2.3, lamps: 0.8, crowd: 0.7, falls: '#FF8A3C', fog: '#8C2A14' },
};

/** The two players: mostly head, made here in code (they have nothing to do with the app's avatars). */
export const SKIN: Readonly<Record<string, string>> = { light: '#F6CBA6', tan: '#E0A273', brown: '#A9693F', dark: '#6E4128' };
export const SHIRT: Readonly<Record<string, string>> = { red: '#E3262F', yellow: '#FFD21F', green: '#17A85B', purple: '#7A3FE0', stripes: '#F4F4F4', blue: '#1F6BFF', orange: '#FF7A1A', pink: '#FF5FA8', black: '#23242E', turquoise: '#14B8B0', gold: '#E8B62C' };
/** Hair of every head (hats and helmets have a colour of their own). */
export const HAIR: Readonly<Record<string, string>> = { short: '#4A2A17', mohawk: '#FF5A1F', curly: '#241812', beard: '#7A3E1C', cap: '#3B2417', ponytail: '#E9B44C', party: '#5A2F1A', bunny: '#3B2417', viking: '#C9742A', robot: '#8FA3B8', crown: '#2E1B12' };
/** Shorts and boots that go with a shirt. */
export const SHORTS: Readonly<Record<string, string>> = { other: '#F2F2F2', stripes: '#1C1C28', yellow: '#1F3FA8', black: '#3A3C4A', gold: '#1C1C28', orange: '#1C1C28' };
export const BOOTS: Readonly<Record<string, string>> = { other: '#FFC21F', red: '#1F2A44', yellow: '#E3262F', green: '#FF8A1F', purple: '#C8F03C', stripes: '#E3262F', blue: '#FF7A1A', orange: '#22B8F0', pink: '#3FD0E8', black: '#C8F03C', turquoise: '#FF5FA8', gold: '#23242E' };
export const EYES: Readonly<Record<string, string>> = { short: '#4A8FC8', mohawk: '#5FAE4A', curly: '#6B3A1C', beard: '#4F86A8', cap: '#5C8F3C', ponytail: '#3F9E8C', party: '#6B4A2A', bunny: '#8A5A2C', viking: '#3F8FD0', robot: '#5A7FA8', crown: '#7A4FB0' };
/** How much higher than a bare head a hat stands (the arrow over the player's own figure goes above it). */
export const HAT: Readonly<Record<string, number>> = { party: 0.62, bunny: 0.72, crown: 0.36, viking: 0.24, mohawk: 0.3, robot: 0.2, curly: 0.12, short: 0.12 };
/** The same skins as the sculpted faces wear them: under the lamps of the stadium the plain colours above look like chalk. */
export const FLESH: Readonly<Record<string, string>> = { light: '#F0AB80', tan: '#D18A58', brown: '#97552F', dark: '#5F3420' };

/** Frame and net of both goals, from the store. */
export const GOAL: Readonly<Record<string, { post: string; net: string; glow?: string; metal?: number }>> = {
  sea: { post: '#12B5A6', net: '#B9FFF2' },
  candy: { post: '#FF5FA2', net: '#FFD6EA' },
  neon: { post: '#3BE8FF', net: '#7CF3FF', glow: '#18B7FF' },
  gold: { post: '#F2B233', net: '#FFE7A3', glow: '#4A2A00', metal: 0.85 },
};
/** What the flying ball leaves behind, from the store: one colour, or several that take turns. */
export const TRACE: Readonly<Record<string, readonly string[]>> = {
  berry: ['#D13C9B'],
  ice: ['#63CBFF', '#D6F3FF'],
  rainbow: ['#FF4D4D', '#FFA033', '#FFE14D', '#4DDB6E', '#4DA6FF', '#B06BFF'],
  comet: ['#FFC94D', '#FFF3C4', '#FF9A3D'],
};
