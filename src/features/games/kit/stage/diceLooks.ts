/** Colours of the dice (`dice`): body, pips, the single pip of the one. Pure data (docs/GAME-STORE.md). */
export const DICE: Readonly<Record<string, { body: string; pip: string; one: string }>> = {
  classic: { body: '#FFF8EA', pip: '#23160F', one: '#D2362B' },
  ruby: { body: '#C2173C', pip: '#FFF3E6', one: '#FFD76A' },
  midnight: { body: '#1B2A5C', pip: '#E6F1FF', one: '#5CD6FF' },
  gold: { body: '#E8B62C', pip: '#4A2A08', one: '#8E1230' },
};
