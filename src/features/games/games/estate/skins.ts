/** Boards, seas, pawns and trails of Şehrin Sahibi. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

/** Colours of the players, by seat. */
export const SEAT_INKS = ['#E2343B', '#2B7BF3', '#F4B400', '#1FA65A', '#9147E8', '#0FB5B0'] as const;

export const BOARDS: Readonly<Record<string, { paper: string; frame: string; edge: string; metal: number }>> = {
  cream: { paper: '#F7ECD6', frame: '#B97F4E', edge: '#E0B04A', metal: 0.95 },
  night: { paper: '#33415F', frame: '#3E3A48', edge: '#8FB8FF', metal: 0.8 },
  mint: { paper: '#DDF4E8', frame: '#8FB09C', edge: '#2FA57C', metal: 0.4 },
  // From the store (docs/GAME-STORE.md).
  marble: { paper: '#FAFAFC', frame: '#CFD3DB', edge: '#C79A3B', metal: 1 },
  rose: { paper: '#FCE1E6', frame: '#C98292', edge: '#E85D80', metal: 0.5 },
  carpet: { paper: '#F0D7B0', frame: '#8E2434', edge: '#E9B949', metal: 0.95 },
  neon: { paper: '#1A2036', frame: '#20263C', edge: '#27E0F0', metal: 0.2 },
};

/** The water around the map: deep, shallow, and the light on the waves. */
export const SEAS: Readonly<Record<string, { deep: string; shallow: string; light: string }>> = {
  turquoise: { deep: '#0B8FB3', shallow: '#54D6DC', light: '#E6FFFB' },
  deep: { deep: '#123F86', shallow: '#2F86D8', light: '#CFE8FF' },
  // From the store.
  sunset: { deep: '#C2410C', shallow: '#FFB067', light: '#FFF1C9' },
  lavender: { deep: '#5B3FA8', shallow: '#C2A2F2', light: '#FBEFFF' },
  moon: { deep: '#14264F', shallow: '#33589A', light: '#D9E6FF' },
  gold: { deep: '#9A6410', shallow: '#F2C24C', light: '#FFFBE0' },
};

/** The figures. `way`: it looks where it goes; the others look at the player. */
export const PAWNS: Readonly<Record<string, { way: boolean }>> = {
  car: { way: true }, ferry: { way: true }, simit: { way: false },
  // From the store.
  teapot: { way: false }, nazar: { way: false }, cat: { way: false }, balloon: { way: false }, tram: { way: true }, crown: { way: false },
};
/** What the other seats walk with: everybody at the table has a figure of their own. */
export const OTHER_PAWNS = ['car', 'ferry', 'simit', 'tram', 'cat', 'teapot'] as const;

/** What stays in the air behind the own figure. */
export const TRAILS: Readonly<Record<string, { colors: readonly string[]; shape: 'puff' | 'star' | 'petal' | 'coin' }>> = {
  dust: { colors: ['#FFFFFF', '#F1E6D2'], shape: 'puff' },
  // From the store.
  stars: { colors: ['#FFD84D', '#FFF6C9', '#FFB43B'], shape: 'star' },
  petals: { colors: ['#FF8FB3', '#FFC4D6', '#F0588A'], shape: 'petal' },
  coins: { colors: ['#F6C445', '#FFE08A', '#D99A1C'], shape: 'coin' },
};
