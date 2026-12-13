import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { reportError } from './errorReporter';
import { STABLE_AFTER_MS, addStage, diedDuringLaunch, newTrail, parseTrail, serializeTrail, withError, type BootTrail } from './bootTrail';

const KEY = 'boot-trail';

interface BootState {
  /** The trail of the previous launch, once read (null: none or unreadable). */
  previous: BootTrail | null;
  /** True once the previous trail was read (or reading failed). */
  loaded: boolean;
}

export const useBootStore = create<BootState>(() => ({ previous: null, loaded: false }));

// Only native apps: a web page reload is not a crash and would be reported as one.
const enabled = Platform.OS !== 'web';

let current: BootTrail | null = null;
let writes: Promise<unknown> = Promise.resolve();

/** Storage failures never matter to the app: the diagnostics then simply record nothing. */
function persist(): void {
  if (!current) return;
  const snapshot = serializeTrail(current);
  writes = writes.then(() => AsyncStorage.setItem(KEY, snapshot)).catch(() => {});
}

/** Records that the launch reached `stage` (e.g. `auth:signedIn`, `route:/profile`, `creator:rig:files`). */
export function markBoot(stage: string): void {
  if (!current) return;
  const next = addStage(current, stage);
  if (next === current) return;
  current = next;
  persist();
}

function markStable(): void {
  if (!current || current.stable) return;
  current = { ...current, stable: true };
  persist();
}

interface ErrorUtilsLike {
  getGlobalHandler(): (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler(handler: (error: unknown, isFatal?: boolean) => void): void;
}

function installErrorHandler(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!errorUtils) return;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    try {
      if (current) {
        current = withError(current, error, isFatal === true);
        persist();
      }
      // Off-device reporting, if a sink is installed (src/core/diagnostics/errorReporter.ts); a no-op until then.
      reportError(error, { source: 'global', fatal: isFatal === true });
    } catch {
      // Never let the diagnostics hide the original error.
    }
    if (!isFatal) {
      previous(error, isFatal);
      return;
    }
    // Give the write a moment before the default handler may end the app.
    const wait = new Promise((resolve) => setTimeout(resolve, 400));
    void Promise.race([writes, wait]).then(() => previous(error, isFatal));
  });
}

let started = false;

/**
 * Starts this launch's trail: reads the previous launch's trail first (so it can be shown), then replaces it. Idempotent; call
 * once at module load of the root layout, before the first render.
 */
export function startBootDiagnostics(): void {
  if (started) return;
  started = true;
  if (!enabled) {
    useBootStore.setState({ loaded: true });
    return;
  }
  current = addStage(newTrail(Platform.OS, Date.now()), 'js');
  const first = serializeTrail(current);
  writes = AsyncStorage.getItem(KEY)
    .then((raw) => useBootStore.setState({ previous: parseTrail(raw), loaded: true }))
    .catch(() => useBootStore.setState({ loaded: true }))
    .then(() => AsyncStorage.setItem(KEY, first))
    .catch(() => {});
  installErrorHandler();
  setTimeout(markStable, STABLE_AFTER_MS);
  AppState.addEventListener('change', (state) => {
    if (state === 'background') markStable();
  });
}

/**
 * Safe mode: true when the previous launch died during start-up, so optional heavy work (the automatic 3D creator) is skipped
 * for this launch. Null while the previous trail is still being read.
 */
export function useSafeBoot(): boolean | null {
  return useBootStore((s) => (s.loaded ? diedDuringLaunch(s.previous) : null));
}
