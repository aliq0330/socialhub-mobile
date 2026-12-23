import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import type { Strength } from './device';
import type { Ease } from './governor';

/** The 3D views that choose their level by the phone and remember it. */
export type GraphicsView = 'map' | 'home';
export interface Remembered {
  level: Strength;
  ease: Ease;
  /** It had to go down here once: it is not tried higher again. */
  hurt?: boolean;
}
type Kept = { gpu: string } & Partial<Record<GraphicsView, Remembered>>;
/** Raise the number when the views got so much lighter or heavier that what phones remember is no longer true. */
const KEY = 'socialhub.graphics.v1';

let kept: Promise<Kept | null> | null = null;
const read = (): Promise<Kept | null> =>
  (kept ??= AsyncStorage.getItem(KEY)
    .then((s) => (s ? (JSON.parse(s) as Kept) : null))
    .catch(() => null));

const level = (v: unknown): v is Strength => v === 'low' || v === 'medium' || v === 'high';
/** What this phone (the same graphics chip) could carry the last time. */
export async function recall(view: GraphicsView, gpu: string): Promise<Remembered | null> {
  const k = await read();
  const r = k?.gpu === gpu ? k[view] : undefined;
  if (!r || !level(r.level) || typeof r.ease?.picture !== 'number') return null;
  return { level: r.level, ease: { picture: Math.max(0, Math.min(3, Math.round(r.ease.picture))), half: r.ease.half === true, work: r.ease.work ? 1 : 0 }, hurt: r.hurt === true };
}
export async function remember(view: GraphicsView, gpu: string, r: Remembered): Promise<void> {
  const k = await read();
  const next: Kept = { ...(k?.gpu === gpu ? k : {}), gpu, [view]: r };
  kept = Promise.resolve(next);
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

/** The level each view runs at now, for the settings to show what "automatic" has chosen. */
export const useGraphicsNow = create<Partial<Record<GraphicsView, Strength>>>(() => ({}));
void read().then((k) => k && useGraphicsNow.setState((s) => ({ map: k.map?.level, home: k.home?.level, ...s })));
