/** Tables, colours and mallets of air hockey. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Mood { ice: string; ice2: string; lines: string; hole: string; body: string; rail: string; tube: string; far: string; top: string; low: string; carpet: readonly [string, string, string]; glow: number; power: number; key: string; rim: string; shine: number; stars: boolean; puck: string; gloss: number }
export const MOODS: Readonly<Record<string, Mood>> = {
  neon: { ice: '#101B47', ice2: '#0B1236', lines: '#33F0FF', hole: '#27397F', body: '#151A33', rail: '#20284F', tube: '#1FE4FF', far: '#FF3D9A', top: '#02030C', low: '#1B1147', carpet: ['#120E30', '#FF3D9A', '#1FE4FF'], glow: 0.32, power: 1.7, key: '#C9D8FF', rim: '#FF5AC8', shine: 0.9, stars: false, puck: '#FF3D9A', gloss: 0.22 },
  ice: { ice: '#EAF4FF', ice2: '#DCEBFB', lines: '#E0364C', hole: '#B9CDE2', body: '#1D3F8F', rail: '#F4F7FB', tube: '#4AA8FF', far: '#E0364C', top: '#0B1A3A', low: '#3C5FA8', carpet: ['#20386E', '#F4C542', '#E0364C'], glow: 0.42, power: 2, key: '#FFF6E6', rim: '#9CC7FF', shine: 0.35, stars: false, puck: '#D21F3C', gloss: 0.16 },
  space: { ice: '#1A1036', ice2: '#120A2A', lines: '#B99BFF', hole: '#38246E', body: '#241545', rail: '#3A2370', tube: '#9A6BFF', far: '#FFB03A', top: '#010108', low: '#2A0F4F', carpet: ['#0C0820', '#9A6BFF', '#FFB03A'], glow: 0.34, power: 1.7, key: '#E3D6FF', rim: '#6BD6FF', shine: 0.8, stars: true, puck: '#FFB03A', gloss: 0.2 },
  retro: { ice: '#F6E7C8', ice2: '#EFD9AE', lines: '#C8402B', hole: '#CDB183', body: '#7A3B1D', rail: '#A65A2C', tube: '#FFB84A', far: '#2FA89A', top: '#1D0F0A', low: '#7A3A22', carpet: ['#4A2318', '#F0A53A', '#2FA89A'], glow: 0.4, power: 1.9, key: '#FFE3B8', rim: '#FF9A5C', shine: 0.35, stars: false, puck: '#1E6E66', gloss: 0.24 },
  // The tables of the other three places (engine/places.ts).
  lake: { ice: '#D3EAF8', ice2: '#B4D8EE', lines: '#2F7FC4', hole: '#9FC4DD', body: '#4A2E1C', rail: '#7A4E2E', tube: '#FFC46B', far: '#FF8A4A', top: '#050C1F', low: '#1B2E55', carpet: ['#22365E', '#FFC46B', '#4AA8FF'], glow: 0.36, power: 1.55, key: '#DCE8FF', rim: '#FFB56B', shine: 0.4, stars: false, puck: '#E0364C', gloss: 0.1 },
  orbit: { ice: '#0A1230', ice2: '#060B20', lines: '#6FB8FF', hole: '#1C2C5E', body: '#232838', rail: '#AEB8CC', tube: '#6AD0FF', far: '#A070FF', top: '#010106', low: '#101A3A', carpet: ['#0A1026', '#6AD0FF', '#A070FF'], glow: 0.36, power: 2.1, key: '#FFF3E0', rim: '#5AA8FF', shine: 0.85, stars: true, puck: '#FF9A3A', gloss: 0.14 },
  deep: { ice: '#0B4A66', ice2: '#07364E', lines: '#8FF5E8', hole: '#0E6080', body: '#14505C', rail: '#E0B070', tube: '#5CF0E0', far: '#FF7AB8', top: '#02121C', low: '#0C4A60', carpet: ['#0A3A4C', '#5CF0E0', '#FF7AB8'], glow: 0.4, power: 1.75, key: '#CFF6FF', rim: '#5CE8FF', shine: 0.6, stars: false, puck: '#FF8A5C', gloss: 0.12 },
  // From the store (docs/GAME-STORE.md).
  candy: { ice: '#FFE3F1', ice2: '#FFD0E6', lines: '#FF4F9A', hole: '#F0A8CB', body: '#7A2F8C', rail: '#FFF4FA', tube: '#FF7AC0', far: '#5AD1FF', top: '#3A1250', low: '#C9629E', carpet: ['#6A2A66', '#FFD166', '#5AD1FF'], glow: 0.42, power: 1.95, key: '#FFF0F6', rim: '#FFB3E0', shine: 0.4, stars: false, puck: '#FF2E88', gloss: 0.18 },
  lava: { ice: '#2A0D0A', ice2: '#1C0705', lines: '#FF6A1E', hole: '#5A1D10', body: '#2B1210', rail: '#4A1E16', tube: '#FF7A1F', far: '#FFD23F', top: '#0C0302', low: '#5A160A', carpet: ['#1C0A08', '#FF6A1E', '#FFD23F'], glow: 0.34, power: 1.75, key: '#FFD9B0', rim: '#FF6A3C', shine: 0.85, stars: false, puck: '#FFC22E', gloss: 0.2 },
  toxic: { ice: '#0B2417', ice2: '#07180F', lines: '#7BFF4D', hole: '#1C5232', body: '#132A1E', rail: '#1E4630', tube: '#5CFF7A', far: '#D24DFF', top: '#020805', low: '#0F4A2A', carpet: ['#0A1C12', '#5CFF7A', '#D24DFF'], glow: 0.33, power: 1.7, key: '#DFFFE0', rim: '#A6FF5C', shine: 0.88, stars: false, puck: '#C8FF2E', gloss: 0.2 },
  royal: { ice: '#3A1B66', ice2: '#2B1250', lines: '#FFD667', hole: '#5E3496', body: '#1E0D38', rail: '#C99A3C', tube: '#FFD667', far: '#FF5C8A', top: '#07020F', low: '#4A1F7A', carpet: ['#1C0C36', '#FFD667', '#B07CFF'], glow: 0.38, power: 1.85, key: '#FFEBC2', rim: '#C79BFF', shine: 0.8, stars: true, puck: '#FFD23F', gloss: 0.15 },
};
export const PAINT: Readonly<Record<string, string>> = { red: '#FF3B4E', orange: '#FF8A1E', green: '#2EE07A', pink: '#FF4FC3', gold: '#FFCE2E', blue: '#2E8BFF', cyan: '#27E3F5', violet: '#A45CFF', coral: '#FF7F6A', white: '#F4F7FF', lime: '#B9FF3C' };

export type PuckLook = readonly [base: string, ring: string, kind: 0 | 1 | 2 | 3 | 4];
/** Pucks. `table` takes the colour of the table. 1 a record, 2 a doughnut, 3 a coin, 4 a melon. */
export const PUCKS: Readonly<Record<string, PuckLook>> = { table: ['', '#FFFFFF', 0], record: ['#15151C', '#FF5A3C', 1], donut: ['#FF8FC4', '#D99A55', 2], coin: ['#FFC42E', '#FFF1B0', 3], melon: ['#FF4A55', '#2FA84A', 4] };
/** What the puck draws behind it: the colours from its edge to the end. */
export const TAILS: Readonly<Record<string, readonly string[]>> = { plain: [], mint: ['#9CFFE0', '#2EE0A8'], fire: ['#FFF0A0', '#FF8A1E', '#E0261A'], rainbow: ['#FF4F6A', '#FFC42E', '#4DF0A0', '#4AA8FF', '#B06BFF'], stars: ['#FFFFFF', '#FFE27A', '#FFFFFF', '#8DB4FF'] };
/** The light of a goal. */
export const FLASHES: Readonly<Record<string, readonly string[]>> = { side: [], ice: ['#DFF6FF', '#7FD0FF'], sun: ['#FFF0A0', '#FF9A2E'], disco: ['#FF4FC3', '#27E3F5', '#FFD23F'], aurora: ['#4DF0A0', '#27B8F5', '#A45CFF'] };

/** Turned outlines of the mallets: share of its radius, height over the ice. The physics never look at them. */
export const MALLETS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  classic: [[0, 0.004], [0.94, 0.004], [1, 0.012], [1, 0.03], [0.95, 0.038], [0.8, 0.04], [0.5, 0.036], [0.4, 0.045], [0.36, 0.072], [0.42, 0.09], [0.44, 0.1], [0.38, 0.112], [0.2, 0.118], [0, 0.119]],
  flat: [[0, 0.004], [0.94, 0.004], [1, 0.012], [1, 0.036], [0.94, 0.046], [0.72, 0.046], [0.66, 0.036], [0.46, 0.036], [0.42, 0.05], [0.3, 0.056], [0, 0.057]],
  crown: [[0, 0.004], [0.94, 0.004], [1, 0.012], [1, 0.028], [0.92, 0.036], [0.4, 0.04], [0.3, 0.062], [0.34, 0.082], [0.5, 0.104], [0.52, 0.112], [0.44, 0.112], [0.3, 0.09], [0, 0.088]],
  // From the store (docs/GAME-STORE.md).
  dome: [[0, 0.004], [0.94, 0.004], [1, 0.012], [1, 0.026], [0.96, 0.044], [0.86, 0.064], [0.68, 0.084], [0.44, 0.099], [0.2, 0.106], [0, 0.107]],
  star: [[0, 0.004], [0.94, 0.004], [1, 0.012], [1, 0.028], [0.92, 0.038], [0.5, 0.04], [0.3, 0.05], [0.2, 0.07], [0.22, 0.082], [0.36, 0.094], [0.4, 0.106], [0.34, 0.118], [0.2, 0.126], [0, 0.128]],
  gear: [[0, 0.004], [0.9, 0.004], [0.94, 0.012], [0.94, 0.034], [0.86, 0.042], [0.5, 0.042], [0.46, 0.054], [0.3, 0.056], [0.27, 0.088], [0.36, 0.094], [0.36, 0.106], [0.24, 0.112], [0, 0.112]],
  ufo: [[0, 0.004], [0.66, 0.004], [0.94, 0.016], [1, 0.026], [0.95, 0.036], [0.6, 0.05], [0.42, 0.054], [0.42, 0.064], [0.36, 0.088], [0.22, 0.104], [0, 0.11]],
  crystal: [[0, 0.004], [0.92, 0.004], [1, 0.014], [0.98, 0.03], [0.6, 0.046], [0.34, 0.06], [0.44, 0.084], [0.4, 0.1], [0, 0.132]],
};
