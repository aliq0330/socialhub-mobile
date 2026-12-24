/** Cloud, wave, mark and daylight of Hangisi Sahte (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
/** The cloud in which somebody becomes a thing. */
export const PUFFS: Readonly<Record<string, readonly [string, string]>> = {
  white: ['#FFFFFF', '#DCEBFF'], candy: ['#FF9AD2', '#FFE27A'], mint: ['#7FF0C2', '#D8FFF0'], magic: ['#A884FF', '#FF8AE2'], fire: ['#FF8A2B', '#FFD84A'], gold: ['#FFD23F', '#FFF3B8'],
};
/** The wave of the counter-attack. */
export const WAVES: Readonly<Record<string, string>> = { sun: '#FFC93C', ice: '#6FE0FF', rose: '#FF6FA8', lime: '#B9FF3C', violet: '#B07CFF', ruby: '#FF4D4D' };
/** The mark under my own figure; null = the colour of my side. */
export const MARKS: Readonly<Record<string, string | null>> = { side: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', pink: '#FF5FD0', gold: '#FFD23F' };
/** The light over the villa; multiplies the daylight. */
export const SKIES: Readonly<Record<string, { light: string; sky: string }>> = {
  noon: { light: '#FFFFFF', sky: '#8FD6F2' }, morning: { light: '#FFF0D6', sky: '#BFE4EE' }, sunset: { light: '#FFC79E', sky: '#F2A07A' }, lilac: { light: '#E6CCFF', sky: '#A894E0' }, moon: { light: '#8FA8E8', sky: '#22305E' }, cherry: { light: '#FFD0DC', sky: '#F2B0C4' },
};
