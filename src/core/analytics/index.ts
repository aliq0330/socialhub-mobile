import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { newId } from '@/shared/utils';
import { useSettingsStore } from '@/store/settingsStore';

import { createAnalytics, type AnalyticsTransport } from './client';
import { screenName, type AnalyticsEventName, type AnalyticsProps } from './schema';

const INSTALL_KEY = 'socialhub.analytics.install.v1';
const TICK_MS = 10_000;
let cachedInstall: string | null = null;

async function installId(): Promise<string> {
  if (cachedInstall) return cachedInstall;
  const stored = await AsyncStorage.getItem(INSTALL_KEY).catch(() => null);
  cachedInstall = stored && /^[0-9a-f-]{36}$/i.test(stored) ? stored : newId();
  if (cachedInstall !== stored) await AsyncStorage.setItem(INSTALL_KEY, cachedInstall).catch(() => {});
  return cachedInstall;
}

async function rotateInstallId(): Promise<string> {
  const old = await installId();
  cachedInstall = newId();
  await AsyncStorage.setItem(INSTALL_KEY, cachedInstall).catch(() => {});
  return old;
}

const analytics = createAnalytics({
  now: () => Date.now(),
  isEnabled: () => useSettingsStore.getState().analyticsEnabled,
  installId,
  rotateInstallId,
});

/** Records one product event (no personal data: see schema.ts). Never throws. */
export function track<N extends AnalyticsEventName>(name: N, props?: AnalyticsProps<N>): void {
  try {
    analytics.track(name, props);
  } catch {
    // analytics must never break the app
  }
}

/** Sends what still waits, now: for a page that shows the numbers. */
export const flushAnalytics = (): Promise<number> => analytics.tick(true).catch(() => 0);

/** Installed once by the telemetry service (`src/services/telemetry.ts`); null = keep events queued on the device. */
export function setAnalyticsTransport(transport: AnalyticsTransport | null): void {
  analytics.setTransport(transport);
}

/** The install id that analytics and error reports share (random, never the account id). */
export function getInstallId(): Promise<string> {
  return installId();
}

let started = false;

/** Starts the flush timer, flushes when the app goes to the background and reacts to the opt-out switch. Idempotent. */
export function startAnalytics(): void {
  if (started) return;
  started = true;
  setInterval(() => void analytics.tick(), TICK_MS);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') track('app_open', { cold: false });
    else void analytics.tick(true);
  });
  useSettingsStore.subscribe((state, prev) => {
    if (prev.analyticsEnabled && !state.analyticsEnabled) void analytics.optOut();
  });
  track('app_open', { cold: true });
}

/** Records a `screen_view` with the route PATTERN (`/chat/[id]`), never the ids in it. */
export function useScreenTracking(): void {
  const segments = useSegments();
  const name = screenName(segments);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current === name) return;
    last.current = name;
    track('screen_view', { screen: name });
  }, [name]);
}

export { EVENT_SCHEMA, screenName, type AnalyticsEvent, type AnalyticsEventName, type AnalyticsProps } from './schema';
export type { AnalyticsTransport } from './client';
export { createBatchQueue, type BatchQueue } from './queue';
