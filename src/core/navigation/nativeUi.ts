import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Appearance, Platform } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

/**
 * "Native iOS look": the tab bar and the bottom sheets are real UIKit components (the system draws their Liquid Glass).
 * The choice is made ONCE per app start (a snapshot taken after the saved settings are loaded): switching the navigator type
 * while the app runs is not safe, so the Settings toggle takes effect on the next start. Off by default, iOS only.
 *
 * Two safety nets, because this code could not be run on a phone while it was written:
 *  - a failing native component is caught by `NativeUiBoundary`, which calls `disableNativeUi()` (regular UI for the rest of the run);
 *  - a launch marker: if the app died before the marker was cleared (a native crash JS cannot catch), the next start switches
 *    the setting off by itself, so a bad native build can never trap the owner in a crash loop.
 */
let snapshot: boolean | null = null;
let started = false;
const listeners = new Set<() => void>();

const BOOT_MARKER = 'socialhub.nativeUi.booting';
/** The marker is cleared after the native UI has been up this long without the app dying. */
const MARKER_CLEAR_MS = 8000;

function publish(value: boolean): void {
  snapshot = value;
  listeners.forEach((fn) => fn());
}

async function decide(): Promise<void> {
  if (!useSettingsStore.getState().nativeUi) return publish(false);
  try {
    if ((await AsyncStorage.getItem(BOOT_MARKER)) !== null) {
      // The previous start with the native look never reached the all-clear: assume it crashed and turn the look off.
      useSettingsStore.getState().setNativeUi(false);
      await AsyncStorage.removeItem(BOOT_MARKER);
      return publish(false);
    }
    await AsyncStorage.setItem(BOOT_MARKER, String(Date.now()));
  } catch {
    // Storage trouble: the safe choice is the regular UI.
    return publish(false);
  }
  setTimeout(() => void AsyncStorage.removeItem(BOOT_MARKER).catch(() => undefined), MARKER_CLEAR_MS);
  publish(true);
}

function start(): void {
  if (started) return;
  started = true;
  if (Platform.OS !== 'ios') return publish(false);
  const run = () => void decide();
  if (useSettingsStore.persist.hasHydrated()) run();
  else useSettingsStore.persist.onFinishHydration(run);
}

/** `null` while the saved settings (and the launch marker) are still being read. */
export function readNativeUiSnapshot(): boolean | null {
  start();
  return snapshot;
}

/** Safety valve: a native component failed, so for the rest of this run everything uses the regular (JS) components. */
export function disableNativeUi(): void {
  publish(false);
  useSettingsStore.getState().setNativeUi(false);
  void AsyncStorage.removeItem(BOOT_MARKER).catch(() => undefined);
}

/** The tabs layout waits for `null` to turn into a value before it picks a navigator. */
export function useNativeUiResolved(): boolean | null {
  const [value, setValue] = useState<boolean | null>(() => readNativeUiSnapshot());
  useEffect(() => {
    const sync = () => setValue(snapshot);
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return value;
}

/** Sheets: `true` only when the app started in native mode and nothing has failed since. */
export function useNativeUiActive(): boolean {
  return useNativeUiResolved() === true;
}

/**
 * UIKit draws the tab bar and sheets in the phone's appearance, not ours: with the native look on, tell iOS which scheme the app uses
 * (our default theme is dark even on a light phone), otherwise light glass would sit under white text.
 */
export function useNativeUiAppearance(isDark: boolean): void {
  const active = useNativeUiActive();
  useEffect(() => {
    if (!active) return undefined;
    Appearance.setColorScheme(isDark ? 'dark' : 'light');
    return () => Appearance.setColorScheme('unspecified');
  }, [active, isDark]);
}
