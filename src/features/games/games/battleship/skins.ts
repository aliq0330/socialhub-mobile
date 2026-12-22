/** Seas and fleets of battleship. Pure data: the picture of the sea, the store and the tests read the same tables (docs/GAME-STORE.md). */

/** Colours of the painted sea and ships (picture content, not interface colours): one set per `sea` option. */
export interface SeaPaint {
  deep: string;
  mid: string;
  light: string;
  crest: string;
  grid: string;
  label: string;
  hull: string;
  deck: string;
  steel: string;
  dark: string;
  trim: string;
  /** Only lines, as on a radar screen. */
  lines: boolean;
}

export const SEAS: Readonly<Record<string, SeaPaint>> = {
  night: { deep: '#052238', mid: '#0A3D5E', light: '#13608A', crest: '#8FD3F2', grid: '#6FB7DA', label: '#A9CBE2', hull: '#5F7382', deck: '#8FA3B0', steel: '#C4D2DB', dark: '#22313C', trim: '#FF9D3C', lines: false },
  dawn: { deep: '#0E5C78', mid: '#1B87A0', light: '#4FB9C4', crest: '#FFF0D0', grid: '#E9FBFF', label: '#D7F1F6', hull: '#6E6A66', deck: '#B9A88C', steel: '#E9DFCB', dark: '#3B3733', trim: '#E4572E', lines: false },
  sonar: { deep: '#031409', mid: '#05210F', light: '#0A3218', crest: '#57F08A', grid: '#2F9C56', label: '#7DE8A0', hull: '#0A3A1C', deck: '#0F5228', steel: '#57F08A', dark: '#04180B', trim: '#B8FFCF', lines: true },
  // From the store (docs/GAME-STORE.md).
  tropic: { deep: '#0A6E8C', mid: '#17A3B0', light: '#6EDCC8', crest: '#FFFFFF', grid: '#E8FFFA', label: '#E8FFFA', hull: '#6C7480', deck: '#B9C2CB', steel: '#EEF3F6', dark: '#2C3440', trim: '#FF7A4C', lines: false },
  aurora: { deep: '#07142E', mid: '#12405A', light: '#2A9C86', crest: '#A8FFE0', grid: '#7FD8C8', label: '#C4F5E8', hull: '#5A6A80', deck: '#8C9DB4', steel: '#CBD8E8', dark: '#1C2638', trim: '#C28CFF', lines: false },
  lava: { deep: '#2A0A08', mid: '#6A1A0E', light: '#D9521C', crest: '#FFD27A', grid: '#FFAA6E', label: '#FFD0A8', hull: '#4A4650', deck: '#77717E', steel: '#B8B2BE', dark: '#1C1A20', trim: '#FFD23F', lines: false },
  treasure: { deep: '#2A1850', mid: '#5A2F96', light: '#A86AE0', crest: '#FFE08A', grid: '#E8C97A', label: '#FFE9B8', hull: '#6A4A2C', deck: '#A87C46', steel: '#F2CF7A', dark: '#33220F', trim: '#FFD23F', lines: false },
};
/** The colours of a bought fleet take the place of the sea's own ships; `plain` keeps them. */
export type FleetPaint = Pick<SeaPaint, 'hull' | 'deck' | 'steel' | 'dark' | 'trim'>;
export const FLEETS: Readonly<Record<string, FleetPaint | null>> = {
  plain: null,
  crimson: { hull: '#8C2432', deck: '#C4505A', steel: '#F2C4C0', dark: '#3E0E18', trim: '#FFD76A' },
  desert: { hull: '#A8824C', deck: '#D2B27A', steel: '#F2E2BC', dark: '#4E3A1C', trim: '#5C7A3C' },
  stealth: { hull: '#23262F', deck: '#3A3F4C', steel: '#6C7486', dark: '#0C0E13', trim: '#35E0F0' },
  pirate: { hull: '#5A351C', deck: '#8E5A30', steel: '#D8B27A', dark: '#26140A', trim: '#E0384A' },
  gold: { hull: '#B8871F', deck: '#E8BC4A', steel: '#FFEDB0', dark: '#5C3F08', trim: '#E0184A' },
};
export const seaPaint = (sea: string, fleet: string): SeaPaint => { const base = SEAS[sea] ?? SEAS.night!; const own = FLEETS[fleet]; return own ? { ...base, ...own } : base; };
