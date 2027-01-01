import { onlineManager } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { track } from '@/core/analytics';
import { supabaseConfig } from '@/core/config';
import { noteStep } from '@/core/diagnostics/trail';

import {
  initialConnectivity,
  offlineSeconds,
  onNetworkFailure,
  onSuccess,
  onSystemOffline,
  onWake,
  type ConnectivityState,
} from './connectivity';

/**
 * The app's view of the connection: fed by request outcomes (QueryCache/MutationCache in src/services/queryClient.ts), the browser's
 * online/offline events on the web, the app coming to the foreground and a health probe while offline. TanStack Query's
 * `onlineManager` follows it, so queries pause while offline and refetch when the connection returns.
 */
export const useNetworkStore = create<{ state: ConnectivityState }>(() => ({ state: initialConnectivity(Date.now()) }));

const PROBE_TIMEOUT_MS = 8_000;
let timer: ReturnType<typeof setTimeout> | null = null;

function update(next: ConnectivityState): void {
  const before = useNetworkStore.getState().state;
  if (next === before) return;
  useNetworkStore.setState({ state: next });
  if (next.status !== before.status && (next.status === 'offline' || before.status === 'offline')) noteStep(next.status === 'offline' ? 'offline' : 'online');
  const seconds = offlineSeconds(before, next, Date.now());
  if (seconds !== null) track('offline', { duration_s: seconds });
  schedule(next);
}

async function probe(): Promise<void> {
  timer = null;
  // Without a backend (demo mode) only the system's online/offline events matter: being woken means the network is back.
  if (!supabaseConfig.configured) {
    reportNetworkSuccess();
    return;
  }
  const controller = new AbortController();
  const stop = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    // Any HTTP answer means the server is reachable; only a network failure keeps us offline.
    await fetch(`${supabaseConfig.url}/auth/v1/health`, { headers: { apikey: supabaseConfig.anonKey }, signal: controller.signal });
    reportNetworkSuccess();
  } catch {
    reportNetworkFailure();
  } finally {
    clearTimeout(stop);
  }
}

function schedule(state: ConnectivityState): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (state.status !== 'offline' || state.nextProbeAt === null) return;
  timer = setTimeout(() => void probe(), Math.max(0, state.nextProbeAt - Date.now()));
}

/** A request reached the server (whatever it answered). */
export function reportNetworkSuccess(): void {
  update(onSuccess(useNetworkStore.getState().state, Date.now()));
}

/** A request failed because the server could not be reached. */
export function reportNetworkFailure(): void {
  update(onNetworkFailure(useNetworkStore.getState().state, Date.now(), Math.random()));
}

let started = false;

/** Wires the store to the app state, the browser and TanStack Query. Idempotent; call once at start-up. */
export function startNetworkMonitor(): void {
  if (started) return;
  started = true;
  onlineManager.setEventListener((setOnline) => {
    setOnline(useNetworkStore.getState().state.status !== 'offline');
    return useNetworkStore.subscribe((s) => setOnline(s.state.status !== 'offline'));
  });
  AppState.addEventListener('change', (app) => {
    if (app === 'active') update(onWake(useNetworkStore.getState().state, Date.now()));
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('offline', () => update(onSystemOffline(useNetworkStore.getState().state, Date.now())));
    window.addEventListener('online', () => update(onWake(useNetworkStore.getState().state, Date.now())));
  }
}

export function useIsOffline(): boolean {
  return useNetworkStore((s) => s.state.status === 'offline');
}

