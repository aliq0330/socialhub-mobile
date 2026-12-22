/** Stadiums, shirts and heads of head football. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Day { top: string; low: string; key: string; rim: string; grass: string; grass2: string; stand: string; glow: number; power: number; lamps: number; crowd: number; falls: string | null; fog: string }
export const DAYS: Readonly<Record<string, Day>> = {
  night: { top: '#050A24', low: '#1D3B7A', key: '#EAF2FF', rim: '#7FB0FF', grass: '#2C9A45', grass2: '#23823A', stand: '#1B2447', glow: 0.4, power: 2.2, lamps: 1, crowd: 0.62, falls: null, fog: '#16285A' },
  day: { top: '#2C86E8', low: '#BFE6FF', key: '#FFF4DC', rim: '#BFE0FF', grass: '#4DB848', grass2: '#3FA43C', stand: '#8FA3B8', glow: 0.55, power: 2.6, lamps: 0, crowd: 0.95, falls: null, fog: '#BFE6FF' },
  sunset: { top: '#3A2A7C', low: '#FF9A5A', key: '#FFD09A', rim: '#FF7AA8', grass: '#4A9E3C', grass2: '#3D8A32', stand: '#5A3A5E', glow: 0.45, power: 2.4, lamps: 0.55, crowd: 0.75, falls: null, fog: '#E08A6A' },
  snow: { top: '#5E7FA8', low: '#DCEBF7', key: '#F4F9FF', rim: '#BFD8FF', grass: '#DCE9F2', grass2: '#C9DAE8', stand: '#6E8299', glow: 0.55, power: 2.1, lamps: 0.5, crowd: 0.85, falls: '#FFFFFF', fog: '#DCEBF7' },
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
