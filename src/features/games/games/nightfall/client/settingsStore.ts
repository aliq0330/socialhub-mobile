import AsyncStorage from '@react-native-async-storage/async-storage';
import { Dimensions, Platform } from 'react-native';
import { create } from 'zustand';

import type { BuyItem } from '../engine/weapons.ts';
import type { CareerStats, NightfallSettings } from './settingsModel.ts';
import { EMPTY_STATS, addStats, defaultSettings, sanitizeSettings, sanitizeStats } from './settingsModel.ts';

/**
 * Settings, preferred buy loadouts and career stats of NIGHTFALL, kept on this phone (AsyncStorage). Read once at start; every change
 * is written straight away.
 */
const SETTINGS_KEY = 'nightfall:settings:v1';
const STATS_KEY = 'nightfall:stats:v1';
const LOADOUT_KEY = 'nightfall:loadout:v1';

export interface Loadouts {
  attackers: BuyItem[];
  defenders: BuyItem[];
}

export const DEFAULT_LOADOUTS: Loadouts = {
  attackers: ['volk', 'kevlar_helmet', 'he', 'smoke'],
  defenders: ['talon', 'kevlar_helmet', 'kit', 'smoke'],
};

function screenPixels(): number {
  const d = Dimensions.get('screen');
  return d.width * d.height * d.scale * d.scale;
}

interface State {
  loaded: boolean;
  settings: NightfallSettings;
  stats: CareerStats;
  loadouts: Loadouts;
  load(): Promise<void>;
  update(fn: (s: NightfallSettings) => NightfallSettings): void;
  reset(): void;
  addMatch(delta: Partial<CareerStats>): void;
  resetStats(): void;
  setLoadout(team: 'attackers' | 'defenders', items: BuyItem[]): void;
}

const save = (key: string, value: unknown) => {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
};

export const useNightfallSettings = create<State>((set, get) => ({
  loaded: false,
  settings: defaultSettings(Platform.OS, screenPixels()),
  stats: EMPTY_STATS,
  loadouts: DEFAULT_LOADOUTS,
  async load() {
    if (get().loaded) return;
    const base = defaultSettings(Platform.OS, screenPixels());
    try {
      const [s, st, lo] = await Promise.all([AsyncStorage.getItem(SETTINGS_KEY), AsyncStorage.getItem(STATS_KEY), AsyncStorage.getItem(LOADOUT_KEY)]);
      const loadouts = lo ? sanitizeLoadouts(JSON.parse(lo)) : DEFAULT_LOADOUTS;
      set({ loaded: true, settings: s ? sanitizeSettings(JSON.parse(s), base) : base, stats: st ? sanitizeStats(JSON.parse(st)) : EMPTY_STATS, loadouts });
    } catch {
      set({ loaded: true, settings: base });
    }
  },
  update(fn) {
    const next = sanitizeSettings(fn(get().settings), get().settings);
    set({ settings: next });
    save(SETTINGS_KEY, next);
  },
  reset() {
    const keepName = get().settings.name;
    const keepUrl = get().settings.serverUrl;
    const next = { ...defaultSettings(Platform.OS, screenPixels()), name: keepName, serverUrl: keepUrl };
    set({ settings: next });
    save(SETTINGS_KEY, next);
  },
  addMatch(delta) {
    const next = addStats(get().stats, delta);
    set({ stats: next });
    save(STATS_KEY, next);
  },
  resetStats() {
    set({ stats: EMPTY_STATS });
    save(STATS_KEY, EMPTY_STATS);
  },
  setLoadout(team, items) {
    const next = { ...get().loadouts, [team]: items };
    set({ loadouts: next });
    save(LOADOUT_KEY, next);
  },
}));

const ITEMS: BuyItem[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'kevlar', 'kevlar_helmet', 'he', 'smoke', 'kit'];

function sanitizeLoadouts(raw: unknown): Loadouts {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown, d: BuyItem[]) => (Array.isArray(v) ? (v.filter((x) => ITEMS.includes(x as BuyItem)).slice(0, 6) as BuyItem[]) : d);
  return { attackers: list(r.attackers, DEFAULT_LOADOUTS.attackers), defenders: list(r.defenders, DEFAULT_LOADOUTS.defenders) };
}
