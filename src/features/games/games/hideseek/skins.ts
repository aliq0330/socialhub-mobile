/** Cloud, wave, mark and night of Hangisi Sahte (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
/** The cloud in which somebody becomes a thing. */
export const PUFFS: Readonly<Record<string, readonly [string, string]>> = {
  white: ['#FFFFFF', '#DCEBFF'], candy: ['#FF9AD2', '#FFE27A'], mint: ['#7FF0C2', '#D8FFF0'], magic: ['#A884FF', '#FF8AE2'], fire: ['#FF8A2B', '#FFD84A'], gold: ['#FFD23F', '#FFF3B8'],
};
/** The wave of the counter-attack. */
export const WAVES: Readonly<Record<string, string>> = { sun: '#FFC93C', ice: '#6FE0FF', rose: '#FF6FA8', lime: '#B9FF3C', violet: '#B07CFF', ruby: '#FF4D4D' };
/** The night over the school: what it does to the light in the rooms, the colour of the sky behind the windows. */
export const SKIES: Readonly<Record<string, { light: string; sky: string }>> = {
  noon: { light: '#FFFFFF', sky: '#3D66B4' }, morning: { light: '#FFE9CC', sky: '#7E7FA8' }, sunset: { light: '#FFC3A2', sky: '#B0503C' }, lilac: { light: '#E2CCFF', sky: '#6A4BB4' }, moon: { light: '#B4CCFF', sky: '#2F7FC4' }, cherry: { light: '#FFCFE0', sky: '#A8507E' },
};
/** The light of my torch. Only its colour changes, never how far or how brightly it shines. */
export const LAMPS: Readonly<Record<string, string>> = { white: '#FFEFC8', mint: '#BFFFE2', rose: '#FFC9DC', violet: '#DDCBFF', gold: '#FFD88A' };
/** The radar: its rings, the pillars over the people and the arrows that point to them. */
export const RADARS: Readonly<Record<string, string>> = { red: '#FF4B4B', aqua: '#3FE0FF', lime: '#A8FF3C', violet: '#B98CFF', gold: '#FFC93C' };
/** What rises where I caught somebody: a drawn mark in two colours. */
export const STAMPS: Readonly<Record<string, readonly [string, string]>> = { star: ['#FFD23F', '#FFF6C8'], heart: ['#FF5C8A', '#FFD3E0'], bolt: ['#4FE0FF', '#E2FBFF'], crown: ['#FFB81F', '#FFF1B0'] };
/** Each mark as corners in a field of 2 x 2, y up (the picture in the store draws the same ones). */
export const MARKS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.44 : 1; return [Math.sin((i * Math.PI) / 5) * r, Math.cos((i * Math.PI) / 5) * r] as const; }),
  heart: Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16] as const; }),
  bolt: [[0.25, 1], [-0.62, -0.12], [-0.1, -0.12], [-0.3, -1], [0.62, 0.22], [0.08, 0.22]],
  crown: [[-0.8, -0.62], [-1, 0.5], [-0.46, 0.06], [0, 0.82], [0.46, 0.06], [1, 0.5], [0.8, -0.62]],
};
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key]! : Object.values(table)[0]!);
