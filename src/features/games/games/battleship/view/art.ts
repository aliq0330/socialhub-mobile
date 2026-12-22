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
};

export const FIRE = { core: '#FFF3C4', hot: '#FFB52E', flame: '#FF6A1F', ember: '#C8321A', smoke: '#2B2F35', foam: '#EAF9FF' } as const;
