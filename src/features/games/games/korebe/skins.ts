/** Blindfold, floor ring and lantern light of körebe (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
export const BANDS: Readonly<Record<string, { color: string; glow: string }>> = {
  red: { color: '#B3122B', glow: '#3A0410' },
  teal: { color: '#0E8C8C', glow: '#04302F' }, violet: { color: '#7A2FD0', glow: '#260A48' }, night: { color: '#20242F', glow: '#0A1830' },
  rose: { color: '#FF7AA8', glow: '#4A1428' }, gold: { color: '#F0B62C', glow: '#5A3A06' },
};
/** The ring under my own figure; null = the colour of my seat. */
export const RINGS: Readonly<Record<string, string | null>> = { seat: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', pink: '#FF5FD0', gold: '#FFD23F' };
/** Light of the lanterns under the vault; null = the warm light of the hour. */
export const LANTERNS: Readonly<Record<string, string | null>> = { amber: null, rose: '#FF6A9A', turquoise: '#35D8D0', violet: '#9A6CFF', emerald: '#4CE088', ruby: '#FF3A3A' };

/** Each seat's colour: its clothes, its ring on the floor, its name. Seven that stay apart from each other, also in the evening light. */
export const SEAT_COLORS = ['#D8344A', '#3F7BFF', '#12B5A6', '#F08A1D', '#A45BE8', '#63B53A', '#F26FB2'] as const; // i18n-ignore: colours
