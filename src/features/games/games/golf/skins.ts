/** Skies, walls and balls of mini golf. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Sky { top: string; low: string; lawn: string; light: string; dark: string; key: string; rim: string; sky: string; ground: string; power: number; glow: number; leaf: readonly [string, string]; water: string }
export const TIMES: Readonly<Record<string, Sky>> = {
  day: { top: '#4FA9F2', low: '#CDEBFF', lawn: '#4E9A34', light: '#67CB3D', dark: '#51B52F', key: '#FFF1CF', rim: '#BFE2FF', sky: '#EAF7FF', ground: '#4F7A38', power: 1.75, glow: 0.3, leaf: ['#4FA64A', '#7CC352'], water: '#1593DB' },
  sunset: { top: '#5B3F8F', low: '#FFB27A', lawn: '#5D7E38', light: '#86BF45', dark: '#6FA83A', key: '#FFC38A', rim: '#C58CFF', sky: '#FFD9C2', ground: '#6A4A5E', power: 1.8, glow: 0.28, leaf: ['#6B8A34', '#D07A2E'], water: '#6A5BD8' },
  night: { top: '#0B1236', low: '#2C3F86', lawn: '#1F4A3C', light: '#3BA86B', dark: '#2F935C', key: '#C9DAFF', rim: '#7BE8FF', sky: '#9FB8FF', ground: '#14233A', power: 1.6, glow: 0.35, leaf: ['#1F6A55', '#2C5B7A'], water: '#2E7BE0' },
  // From the store (docs/GAME-STORE.md).
  dawn: { top: '#7FA8E8', low: '#FFD9E0', lawn: '#6BA85A', light: '#93D66A', dark: '#7BC458', key: '#FFE2D0', rim: '#D9C2FF', sky: '#FFEFF2', ground: '#7A6A78', power: 1.7, glow: 0.3, leaf: ['#7FB86A', '#F2A0C0'], water: '#6AB8E8' },
  aurora: { top: '#041428', low: '#1F6A6E', lawn: '#1C4F4A', light: '#46C79A', dark: '#37AD85', key: '#D0FFE9', rim: '#B07CFF', sky: '#8CFFD0', ground: '#132F3A', power: 1.6, glow: 0.36, leaf: ['#2A8C7A', '#7A5AC8'], water: '#35C8D8' },
  desert: { top: '#E8873C', low: '#FFE0A0', lawn: '#D9A860', light: '#E2C46A', dark: '#D2B055', key: '#FFE6B8', rim: '#FFB07A', sky: '#FFF0CE', ground: '#9A6238', power: 1.85, glow: 0.3, leaf: ['#7A9A3C', '#B8B04A'], water: '#22B0B8' },
  candyland: { top: '#FF9AD0', low: '#FFF0C8', lawn: '#8AD8C0', light: '#A8F0D2', dark: '#8CE0C0', key: '#FFF4E8', rim: '#FFC2EC', sky: '#FFF0F8', ground: '#C07AA8', power: 1.75, glow: 0.33, leaf: ['#FF8AB8', '#B890FF'], water: '#FF9AC8' },
};
export const BOARDS: Readonly<Record<string, readonly string[]>> = { wood: ['#C98B52', '#BE8049', '#D2965E'], white: ['#FBFAF5', '#EFEDE5'], candy: ['#F0484F', '#FFFFFF'],
  neon: ['#1FE0F0', '#B44CFF'], marble: ['#EDEAF2', '#CFCBDA', '#E2DFEA'], gold: ['#F5C542', '#E0A92C'],
};
/** My own ball (the store's `ball`); null keeps the colour of my seat. */
export const BALLS: Readonly<Record<string, { color: string; metal: number; glow: string }>> = {
  lime: { color: '#B9FF3C', metal: 0, glow: '#2A4A00' }, pink: { color: '#FF6AB8', metal: 0, glow: '#4A0A2E' }, sky: { color: '#5CC8FF', metal: 0, glow: '#06304A' },
  lava: { color: '#FF5A1E', metal: 0, glow: '#7A1E00' }, gold: { color: '#FFC93A', metal: 1, glow: '#3A2600' }, galaxy: { color: '#7A4CFF', metal: 0.6, glow: '#2E0F7A' },
};

export const BALL_INKS = ['#FFFFFF', '#F0484F', '#3B8BEB', '#FFC928', '#B45CF0', '#FF8A3D', '#2FBF8F', '#FF7FB5'] as const; // i18n-ignore: colours
