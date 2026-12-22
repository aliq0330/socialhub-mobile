/** Board, frame and chalk of the word chain (docs/GAME-STORE.md). Pure data. Every board is dark: all chalks stay readable on it. */

/** One chalk per seat (at most eight players). */
export const CHALKS = ['#F6F4EA', '#F7D774', '#FFB3C1', '#A9D6F5', '#B9E8A8', '#FFC08A', '#D9C2FF', '#9FE5DA'] as const;
/** My own chalk; null = the one of my seat. */
export const MY_CHALKS: Readonly<Record<string, string | null>> = { seat: null, mint: '#8CFFC8', coral: '#FF9E8C', sky: '#8CD8FF', neon: '#E4FF4A', gold: '#FFD23F' };
export const WOODS: Readonly<Record<string, { face: string; light: string; dark: string }>> = {
  oak: { face: '#8A5A33', light: '#B07B4A', dark: '#5C3A1E' },
  cherry: { face: '#7E2F2A', light: '#B0564A', dark: '#4E1814' },
  navy: { face: '#23406E', light: '#4A72AE', dark: '#132648' },
  forest: { face: '#2C5E44', light: '#548C6C', dark: '#163626' },
  ebony: { face: '#3A322E', light: '#6A5C52', dark: '#1C1714' },
  gold: { face: '#8A6414', light: '#F0C850', dark: '#4E370A' },
};
/** The slate; null = the green of the game's own look. */
export const SLATES: Readonly<Record<string, string | null>> = { green: null, black: '#17191C', navy: '#122243', plum: '#331636', wine: '#3C1220', space: '#0C0A2A' };
