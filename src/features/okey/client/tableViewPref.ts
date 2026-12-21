import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Which table the player sees: the 3D table (default) or the flat 2D one. Kept on this phone; changed from the table menu. */
export type TableMode = '3d' | '2d';
const KEY = 'okey:tableView:v1';

interface State {
  mode: TableMode;
  setMode(mode: TableMode): void;
  load(): Promise<void>;
}

export const useTableView = create<State>((set) => ({
  mode: '3d',
  setMode: (mode) => {
    set({ mode });
    void AsyncStorage.setItem(KEY, mode).catch(() => {});
  },
  load: async () => {
    try {
      const v = await AsyncStorage.getItem(KEY);
      if (v === '2d' || v === '3d') set({ mode: v });
    } catch { /* storage not available: the default stays */ }
  },
}));
