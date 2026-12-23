import type { Finish } from '../../kit/stage/finish.ts';

/** Boards and stones of Mangala. Pure data (docs/GAME-STORE.md). */
export interface BoardLook { body: Finish; bowl: string; rim: string; base: 'wood' | 'marble' }
export const BOARDS: Readonly<Record<string, BoardLook>> = {
  walnut: { body: { color: '#A66A40', rough: 0.34, grain: true }, bowl: '#7A4526', rim: '#E2B04A', base: 'wood' },
  olive: { body: { color: '#E0B878', rough: 0.4, grain: true }, bowl: '#B98548', rim: '#6B3F1C', base: 'wood' },
  marble: { body: { color: '#F3EFE6', rough: 0.14, grain: true }, bowl: '#DAD5CA', rim: '#C9973C', base: 'marble' },
  // From the store (docs/GAME-STORE.md).
  iznik: { body: { color: '#F5F8FB', rough: 0.1, grain: true }, bowl: '#1F5FA8', rim: '#C5283A', base: 'marble' },
  emerald: { body: { color: '#1C6B4E', rough: 0.14, grain: true }, bowl: '#0F4030', rim: '#EBC765', base: 'marble' },
  ebony: { body: { color: '#3A2E2C', rough: 0.24, grain: true }, bowl: '#1E1615', rim: '#D7DCE4', base: 'wood' },
  copper: { body: { color: '#C77448', rough: 0.26, metal: 1 }, bowl: '#8A4526', rim: '#FFE0B0', base: 'wood' },
  night: { body: { color: '#262A55', rough: 0.14, grain: true }, bowl: '#12142E', rim: '#9FD8FF', base: 'marble' },
};
export type StoneShape = 'pebble' | 'gem' | 'bead';
export interface StoneLook { shape: StoneShape; finish: Omit<Finish, 'color'>; colors: readonly string[] }
export const STONES: Readonly<Record<string, StoneLook>> = {
  glass: { shape: 'pebble', finish: { rough: 0.06, glass: 0.85 }, colors: ['#18A7C8', '#F0A81E', '#D8324A', '#38B66A', '#F2F6FA'] },
  river: { shape: 'pebble', finish: { rough: 0.42 }, colors: ['#D9D2C4', '#8F8A84', '#B79C80', '#5E6066', '#C9B7A0'] },
  amber: { shape: 'pebble', finish: { rough: 0.05, glass: 0.95 }, colors: ['#F29A12', '#D96E08', '#FFC24A', '#B84A06'] },
  // From the store.
  rubies: { shape: 'gem', finish: { rough: 0.03, glass: 0.95 }, colors: ['#E0103C', '#B8082C', '#F0405E'] },
  jewels: { shape: 'gem', finish: { rough: 0.03, glass: 0.95 }, colors: ['#E0103C', '#1448E0', '#0CA860', '#F2A81A', '#9A3CE0', '#EAF4FF'] },
  pearls: { shape: 'bead', finish: { rough: 0.16, metal: 0.25 }, colors: ['#FFF6EC', '#F6E2E6', '#E9EEF8'] },
  gold: { shape: 'bead', finish: { rough: 0.18, metal: 1 }, colors: ['#FFC84A', '#FFD982', '#E8A828'] },
  ice: { shape: 'gem', finish: { rough: 0.03, glass: 0.9 }, colors: ['#CDEFFF', '#8FD8FF', '#EFFFFF'] },
  galaxy: { shape: 'bead', finish: { rough: 0.12, glass: 0.75 }, colors: ['#5B2BD8', '#1D3FE0', '#D82BA8', '#18C8E0'] },
};
