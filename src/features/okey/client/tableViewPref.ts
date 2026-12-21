import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Which table the player sees: the 3D table (default) or the flat 2D one. Kept on this phone; changed from the table menu. */
export type TableMode = '3d' | '2d';
const KEY = 'okey:tableView:v1';

interface State {
  mode: TableMode;
  /** Non-zero while the 2D -> 3D switch animation should play (a new number for each switch from the menu); 0 otherwise. Opening a table in 3D does not animate. */
  intro: number;
  setMode(mode: TableMode): void;
  /** The animation finished, or the 3D table could not be drawn. */
  endIntro(): void;
  load(): Promise<void>;
}

let introSeq = 0;

export const useTableView = create<State>((set, get) => ({
  mode: '3d',
  intro: 0,
  setMode: (mode) => {
    const switching = get().mode === '2d' && mode === '3d';
    set({ mode, intro: switching ? ++introSeq : 0 });
    void AsyncStorage.setItem(KEY, mode).catch(() => {});
  },
  endIntro: () => set({ intro: 0 }),
  load: async () => {
    try {
      const v = await AsyncStorage.getItem(KEY);
      if (v === '2d' || v === '3d') set({ mode: v });
    } catch { /* storage not available: the default stays */ }
  },
}));
