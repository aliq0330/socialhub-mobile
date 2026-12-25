/** Cloud, wave, mark and night of Hangisi Sahte (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
/** The cloud in which somebody becomes a thing. */
export const PUFFS: Readonly<Record<string, readonly [string, string]>> = {
  white: ['#FFFFFF', '#DCEBFF'], candy: ['#FF9AD2', '#FFE27A'], mint: ['#7FF0C2', '#D8FFF0'], magic: ['#A884FF', '#FF8AE2'], fire: ['#FF8A2B', '#FFD84A'], gold: ['#FFD23F', '#FFF3B8'],
};
/** The wave of the counter-attack. */
export const WAVES: Readonly<Record<string, string>> = { sun: '#FFC93C', ice: '#6FE0FF', rose: '#FF6FA8', lime: '#B9FF3C', violet: '#B07CFF', ruby: '#FF4D4D' };
/** The mark under my own figure; null = the colour of my side. */
export const MARKS: Readonly<Record<string, string | null>> = { side: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', pink: '#FF5FD0', gold: '#FFD23F' };
/** The night over the school: what it does to the light in the rooms, the colour of the sky behind the windows. */
export const SKIES: Readonly<Record<string, { light: string; sky: string }>> = {
  noon: { light: '#FFFFFF', sky: '#3D66B4' }, morning: { light: '#FFE9CC', sky: '#7E7FA8' }, sunset: { light: '#FFC3A2', sky: '#B0503C' }, lilac: { light: '#E2CCFF', sky: '#6A4BB4' }, moon: { light: '#B4CCFF', sky: '#2F7FC4' }, cherry: { light: '#FFCFE0', sky: '#A8507E' },
};
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key]! : Object.values(table)[0]!);
