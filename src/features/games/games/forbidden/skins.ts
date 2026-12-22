/** Posters, stamps and stages of "Yasak Kelime". Pure data: the screen, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */
export interface Poster { /** The card. */ paper: string; ink: string; /** Head of the card with the word on it. */ band: string; onBand: string; /** The line through a forbidden word. */ strike: string; rim: string; art: 'stripes' | 'halftone' | 'brick' | 'neon' | 'stars' | 'waves' | 'crown' }
export const POSTERS: Readonly<Record<string, Poster>> = {
  street: { paper: '#FFFDF4', ink: '#1A1510', band: '#D3202A', onBand: '#FFFFFF', strike: '#D3202A', rim: '#1A1510', art: 'stripes' },
  comic: { paper: '#FFFFFF', ink: '#14203A', band: '#1C5FD8', onBand: '#FFFFFF', strike: '#E0381E', rim: '#14203A', art: 'halftone' },
  kraft: { paper: '#EBD3A8', ink: '#2E1C0C', band: '#3E2814', onBand: '#FFE9C4', strike: '#B3260E', rim: '#2E1C0C', art: 'brick' },
  // From the store (docs/GAME-STORE.md).
  mint: { paper: '#F0FFF8', ink: '#08382C', band: '#0E8A68', onBand: '#FFFFFF', strike: '#E0405E', rim: '#08382C', art: 'waves' },
  neon: { paper: '#140C2C', ink: '#F6EEFF', band: '#2A145C', onBand: '#4DF5E0', strike: '#FF4FA8', rim: '#4DF5E0', art: 'neon' },
  space: { paper: '#101A44', ink: '#F0F4FF', band: '#4A2CB0', onBand: '#FFFFFF', strike: '#FF8A5C', rim: '#8A9CFF', art: 'stars' },
  gold: { paper: '#FFF8E2', ink: '#33230A', band: '#7C1024', onBand: '#FFDC7A', strike: '#B3122E', rim: '#C8982A', art: 'crown' },
};
export interface Stamp { ink: string; shape: 'box' | 'round' | 'star' | 'burst' | 'shield' }
export const STAMPS: Readonly<Record<string, Stamp>> = {
  red: { ink: '#D3202A', shape: 'box' },
  blue: { ink: '#1C4FC0', shape: 'round' },
  black: { ink: '#1A1510', shape: 'box' },
  boom: { ink: '#F0560E', shape: 'burst' },
  sheriff: { ink: '#A86A08', shape: 'star' },
  royal: { ink: '#7A1FA8', shape: 'shield' },
};
export interface Stage { top: string; low: string; floor: string; line: string; light: string; art: 'bricks' | 'studio' | 'roofs' | 'theatre' | 'beach' | 'moon' }
export const STAGES: Readonly<Record<string, Stage>> = {
  wall: { top: '#E8A81C', low: '#F6C83A', floor: '#8A5A10', line: '#C98A0E', light: '#FFF2B8', art: 'bricks' },
  studio: { top: '#2B3A7C', low: '#5C74D8', floor: '#1A2450', line: '#8EA2F2', light: '#FFFFFF', art: 'studio' },
  roofs: { top: '#F2865A', low: '#FFD08A', floor: '#5A2C38', line: '#A84E4A', light: '#FFF0D0', art: 'roofs' },
  theatre: { top: '#4E0C1C', low: '#A81E34', floor: '#2E0810', line: '#7A1426', light: '#FFE2A0', art: 'theatre' },
  beach: { top: '#4CC4E8', low: '#CFF4F4', floor: '#F0D090', line: '#2A9CC4', light: '#FFFFFF', art: 'beach' },
  moon: { top: '#0A0C24', low: '#2A2E66', floor: '#B8BCD0', line: '#8A90B0', light: '#E8ECFF', art: 'moon' },
};
/** The two teams. */
export const TEAMS = ['#C9202B', '#1B57C4'] as const;
