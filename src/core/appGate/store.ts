import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { supabase } from '@/services/supabase/client';

import { decideGate, gatePlatformOf, parseAppGate, type AppGateConfig, type GateDecision } from './engine';

const CACHE_KEY = 'app-gate-config';
const FETCH_TIMEOUT_MS = 5_000;
const REFRESH_MIN_GAP_MS = 60_000;

interface GateState {
  /** The last config the server gave (or the cached one). Null = none known, so the app runs normally. */
  config: AppGateConfig | null;
}

export const useAppGateStore = create<GateState>(() => ({ config: null }));

function remember(raw: unknown): void {
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(raw)).catch(() => {});
}

function forget(): void {
  AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
}

let inFlight: Promise<void> | null = null;
let lastFetchAt = 0;

/**
 * Asks the server for the gate. Never throws and never blocks the app: the app renders at once and the gate screen appears
 * only if the answer says so.
 *   - answer received: use it (and keep it for offline starts);
 *   - the server answered with an error (e.g. the migration is not applied): no gate, so fail open;
 *   - no network / too slow: keep whatever is known.
 */
export function refreshAppGate(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (inFlight) return inFlight;
  lastFetchAt = Date.now();
  const client = supabase;
  inFlight = (async () => {
    try {
      const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), FETCH_TIMEOUT_MS));
      const result = await Promise.race([Promise.resolve(client.rpc('app_gate')), timeout]);
      if (result === 'timeout') return;
      if (result.error) {
        // A PostgREST code means the server answered (function missing, permissions...): there is no usable gate.
        if (result.error.code) {
          useAppGateStore.setState({ config: null });
          forget();
        }
        return;
      }
      const config = parseAppGate(result.data);
      useAppGateStore.setState({ config });
      if (config) remember(result.data);
      else forget();
    } catch {
      // Keep whatever is known.
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

let started = false;

/** Call once at module load of the root layout: loads the cached gate, asks the server, and asks again whenever the app returns to the foreground. */
export function startAppGate(): void {
  if (started) return;
  started = true;
  AsyncStorage.getItem(CACHE_KEY)
    .then((raw) => {
      if (!raw || useAppGateStore.getState().config) return;
      const config = parseAppGate(JSON.parse(raw));
      if (config) useAppGateStore.setState({ config });
    })
    .catch(() => {})
    .then(() => refreshAppGate());
  // Who belongs to the staff sees the games that are being tried: another person on this phone, another answer.
  let person: string | null | undefined;
  supabase?.auth.onAuthStateChange((_event, session) => {
    const now = session?.user.id ?? null;
    const changed = person !== undefined && person !== now;
    person = now;
    // not inside the callback: the client waits for it before it asks anything
    if (changed) setTimeout(() => void refreshAppGate(), 0);
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && Date.now() - lastFetchAt > REFRESH_MIN_GAP_MS) void refreshAppGate();
  });
}

/** What the root layout must show right now. */
export function useAppGateDecision(): GateDecision {
  const config = useAppGateStore((s) => s.config);
  return decideGate(config, gatePlatformOf(Platform.OS), Constants.expoConfig?.version ?? null);
}
