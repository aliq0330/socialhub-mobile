import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

/**
 * The phone says that its memory runs short. What nobody uses at the moment is let go (`onShortMemory`: files kept only to be quick the next
 * time), and for two weeks the 3D games take their large pictures in half size (`halve.ts`), as on a weak phone: a game that is closed by the
 * phone is worse than a softer wall. Nothing of a running game is touched.
 */
const KEY = 'gl-short-memory.v1';
const FORGET_MS = 14 * 24 * 3600 * 1000;

let short = false;
let warnings = 0;
const letGo = new Set<() => void>();
const watchers = new Set<() => void>();

void AsyncStorage.getItem(KEY)
  .then((v) => {
    const age = Date.now() - Number(v ?? NaN);
    if (age >= 0 && age < FORGET_MS) short = true;
  })
  .catch(() => {});

/** The phone ran short of memory in the last two weeks. */
export const memoryWasShort = (): boolean => short;

/** How often the phone said so since the app started: a running view that sees it grow becomes lighter at once. */
export const memoryWarnings = (): number => warnings;

/** `free` drops what is only kept to be quick; it must be safe at any time. Called once per module, never taken back. */
export function onShortMemory(free: () => void): void {
  letGo.add(free);
}

/** Tells each warning to a view that is open; answers how to stop. */
export function onMemoryWarning(tell: () => void): () => void {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}

if (Platform.OS !== 'web') {
  AppState.addEventListener('memoryWarning', () => {
    short = true;
    warnings += 1;
    void AsyncStorage.setItem(KEY, String(Date.now())).catch(() => {});
    for (const free of [...letGo, ...watchers]) {
      try {
        free();
      } catch {
        // the others still get their turn
      }
    }
  });
}
