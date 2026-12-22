/** Faces and backs of the playing cards (pişti, batak). Pure data: the cards, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface FaceLook {
  paper: string;
  edge: string;
  /** Panel behind a king, queen or jack. */
  panel: string;
  /** Ink of spades and clubs, hearts and diamonds, and (with four colours) diamonds and clubs. */
  black: string;
  red: string;
  diamond: string;
  club: string;
  /** Clothes of the court cards. */
  robe: string;
  robeRed: string;
  gold: string;
}
const CLASSIC: FaceLook = { paper: '#FFFDF6', edge: '#CFC6B4', panel: '#FBF1DA', black: '#1A1B22', red: '#C9203A', diamond: '#1662C4', club: '#14794A', robe: '#22355F', robeRed: '#C9203A', gold: '#D9A02B' };
export const FACES: Readonly<Record<string, FaceLook>> = {
  classic: CLASSIC,
  big: CLASSIC,
  night: { paper: '#172033', edge: '#4C6190', panel: '#1E2A44', black: '#EAF1FF', red: '#FF6F8E', diamond: '#6FD0FF', club: '#7EE8A8', robe: '#33425E', robeRed: '#5B7098', gold: '#E8C265' },
  // From the store.
  rose: { paper: '#FFF1F4', edge: '#E7A6B8', panel: '#FFDCE4', black: '#4A1730', red: '#C4174F', diamond: '#7A2FB0', club: '#1E6E5A', robe: '#5A2A5E', robeRed: '#C4174F', gold: '#C98A3C' },
  mint: { paper: '#EFFBF4', edge: '#94CDB2', panel: '#D5F1E2', black: '#0F3A2E', red: '#C22A3A', diamond: '#1258A8', club: '#10693F', robe: '#14584A', robeRed: '#C22A3A', gold: '#B98A1E' },
  sepia: { paper: '#F3E2BE', edge: '#A98450', panel: '#E9D09C', black: '#2E1C0E', red: '#8C1F16', diamond: '#1F4A7A', club: '#2C5A2A', robe: '#3E3A2A', robeRed: '#8C1F16', gold: '#A8701A' },
  velvet: { paper: '#2A1038', edge: '#D9A93C', panel: '#3D1A50', black: '#F6E3B0', red: '#FF7A9A', diamond: '#7ADCF0', club: '#9BE8A8', robe: '#6A3A9A', robeRed: '#B02A5C', gold: '#F2C94C' },
};

export type BackPattern = 'royal' | 'wave' | 'star' | 'tulip' | 'anchor' | 'peacock' | 'flame' | 'lattice' | 'laurel' | 'spades' | 'deco' | 'crown';
/** `a` ground, `b` drawing, `c` inner field, `d` second colour of the drawing. */
export const BACKS: Readonly<Record<string, { a: string; b: string; c: string; d: string; art: BackPattern }>> = {
  royal: { a: '#8E1B33', b: '#F2D18A', c: '#6B1126', d: '#F2D18A', art: 'royal' },
  wave: { a: '#1F4E8C', b: '#BFE6FF', c: '#173B6B', d: '#BFE6FF', art: 'wave' },
  star: { a: '#3B2A78', b: '#FFD84D', c: '#2A1D59', d: '#FFD84D', art: 'star' },
  // From the store.
  tulip: { a: '#0E6A78', b: '#FFF4E0', c: '#0A4D5A', d: '#FF5A4A', art: 'tulip' },
  anchor: { a: '#F2F6FA', b: '#1B3F78', c: '#1B3F78', d: '#F5C24A', art: 'anchor' },
  peacock: { a: '#0C4A3E', b: '#E8C24A', c: '#08352E', d: '#2BB8C8', art: 'peacock' },
  flame: { a: '#2A0A10', b: '#FF7A1E', c: '#1A060A', d: '#FFD23F', art: 'flame' },
  crown: { a: '#C9962E', b: '#FFE9A8', c: '#3A1560', d: '#FF5C8A', art: 'crown' },
  lattice: { a: '#1E5C4A', b: '#F0E2BC', c: '#123F33', d: '#D9A93C', art: 'lattice' },
  laurel: { a: '#6A1530', b: '#E8C98A', c: '#4A0C20', d: '#FFF2D0', art: 'laurel' },
  spades: { a: '#17181F', b: '#C9CED8', c: '#23252F', d: '#E0384A', art: 'spades' },
  deco: { a: '#0D1B2A', b: '#E3B34C', c: '#12283E', d: '#7AD0C8', art: 'deco' },
  gold: { a: '#A8741A', b: '#FFF0B8', c: '#E0AC3C', d: '#8C1F3A', art: 'crown' },
};
