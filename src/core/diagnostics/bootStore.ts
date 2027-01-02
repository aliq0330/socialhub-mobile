import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { liveView } from '../gl/liveViews';
import { memoryWarnings } from '../gl/shortMemory';

import { reportError } from './errorReporter';
import { BEAT_MS, closedByItself, parseLastRun, warnedOn } from './lastRun';
import { STABLE_AFTER_MS, addStage, diedDuringLaunch, newTrail, parseTrail, serializeTrail, withError, type BootTrail } from './bootTrail';
import { scriptMemory } from './scriptMemory';
import { lastSteps, whereNow } from './trail';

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

const RUN_KEY = 'last-run';

/**
 * Says what ended the last run, if it was not the person: an error that could not be sent any more, or the app closed while it was in front
 * (`lastRun.ts`). Then this run begins to write down where it is.
 */
async function watchRun(previous: BootTrail | null): Promise<void> {
  const last = parseLastRun(await AsyncStorage.getItem(RUN_KEY));
  const closed = closedByItself(last, Date.now());
  const broke = previous?.error?.fatal ? previous.error : null;
  if (closed || broke) {
    const error = new Error(broke ? broke.message : 'The app closed while it was in front'); // i18n-ignore: a technical report, never shown
    error.name = broke ? 'LastRunError' : 'ClosedByItself'; // i18n-ignore: technical names
    error.stack = broke?.stack || undefined;
    reportError(error, { source: 'last-run', fatal: true, tags: closed?.tags });
  }
  const startedAt = current?.startedAt ?? Date.now();
  let front = AppState.currentState === 'active';
  let firstWarning: number | null = null;
  const warned: string[] = [];
  const pageNow = () => [...lastSteps()].reverse().find((s) => s.kind === 'page')?.text ?? null;
  const write = () => {
    const view = liveView(Date.now(), true);
    const page = pageNow();
    const { heap, outside } = scriptMemory();
    if (firstWarning === null && memoryWarnings() > 0) firstWarning = Math.round((Date.now() - startedAt) / 1000);
    const run = { startedAt, at: Date.now(), front, page, place: whereNow()?.where.id ?? null, view: view?.area ?? null, level: view?.level ?? null, fps: view?.fps ?? null, warnings: memoryWarnings(), firstWarning, warned: warnedOn(warned), heap: heap ? Number(heap) : null, outside: outside ? Number(outside) : null };
    void AsyncStorage.setItem(RUN_KEY, JSON.stringify(run)).catch(() => {});
  };
  write();
  AppState.addEventListener('change', (state) => { front = state === 'active'; write(); });
  // a warning about memory may be the last thing that is heard
  AppState.addEventListener('memoryWarning', () => {
    if (warned.length < 200) warned.push(pageNow() ?? '?');
    setTimeout(write, 0);
  });
  setInterval(() => { if (front) write(); }, BEAT_MS);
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
    .then((raw) => {
      const previous = parseTrail(raw);
      useBootStore.setState({ previous, loaded: true });
      watchRun(previous).catch(() => {});
    })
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
