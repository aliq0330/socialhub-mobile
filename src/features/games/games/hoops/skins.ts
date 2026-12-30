/** Courts, balls and nets of the basketball game. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Court { top: string; low: string; floor: string; wood: boolean; key: string; line: string; glow: number; power: number; light: string; rim: string; frame: string; place: 'hall' | 'street' | 'neon' }
export const COURTS: Readonly<Record<string, Court>> = {
  arena: { top: '#07080F', low: '#1E1B33', floor: '#E3A86A', wood: true, key: '#8E1F12', line: '#FFFFFF', glow: 0.42, power: 2.1, light: '#FFF3DD', rim: '#FF8A4C', frame: '#1C2030', place: 'hall' },
  street: { top: '#3A4C9A', low: '#FF9E6B', floor: '#5C6C7C', wood: false, key: '#2D6A8E', line: '#F5F1E4', glow: 0.35, power: 2.1, light: '#FFC58F', rim: '#8FB4FF', frame: '#3D454F', place: 'street' },
  neon: { top: '#05030F', low: '#2A0F4F', floor: '#181332', wood: false, key: '#23104A', line: '#33F0FF', glow: 0.3, power: 1.5, light: '#C9B8FF', rim: '#FF3DD0', frame: '#120C28', place: 'neon' },
  // From the store (docs/GAME-STORE.md).
  beach: { top: '#1C8FD0', low: '#FFE3B0', floor: '#E9C27E', wood: false, key: '#1FA6A0', line: '#FFFFFF', glow: 0.42, power: 2.3, light: '#FFF1D0', rim: '#8FE6FF', frame: '#2E6F8C', place: 'street' },
  galaxy: { top: '#03010C', low: '#3A1670', floor: '#1C1240', wood: false, key: '#5A2AA8', line: '#FFB8F0', glow: 0.32, power: 1.6, light: '#E0D0FF', rim: '#7A8CFF', frame: '#1A0F38', place: 'neon' },
  royal: { top: '#0C0614', low: '#4A1F6A', floor: '#8C5A34', wood: true, key: '#4A1F7A', line: '#FFD667', glow: 0.42, power: 2.1, light: '#FFEBC8', rim: '#FFC24D', frame: '#2A1540', place: 'hall' },
};
/** Colour of the leather and of the seams. */
export const SKINS: Readonly<Record<string, readonly [string, string]>> = { classic: ['#D9662B', '#1B120C'], tricolor: ['#F4F1EA', '#1B2A5A'], neon: ['#2BF0A8', '#0B2A44'],
  ice: ['#BFE9FF', '#2A6C9E'], watermelon: ['#3FA34D', '#C81D3A'], lava: ['#2A1410', '#FF6A1E'], gold: ['#F2BE3A', '#5A3A08'], galaxy: ['#4A2A9A', '#FF9BE8'],
};
/** These balls give a little light of their own. */
export const BALL_GLOW: Readonly<Record<string, string>> = { neon: '#0E7A58', lava: '#5A1604', galaxy: '#1E0A52' };
export const NETS: Readonly<Record<string, string>> = { white: '#FFFFFF', chain: '#C8D2DE', color: '#FF7A3D', fire: '#FF4A1E', ocean: '#38B6FF', neon: '#5CFFB0', gold: '#FFD23F' };
/** Nets of metal instead of cord. */
export const METAL_NETS: readonly string[] = ['chain', 'gold'];

export const JERSEYS = ['#FF7A2E', '#3FB8FF', '#5FE08C', '#FFC93A', '#FF6FB5', '#B48CFF', '#F4F1EA', '#FF6B6B'] as const; // i18n-ignore: colours
