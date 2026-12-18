/**
 * Is the backend reachable? A small state machine fed by what the app actually sees (requests that worked or failed with a network
 * error, the browser's online/offline events, probe results), because Expo Go has no native network-state module without adding one.
 *
 *   unknown --success--> online
 *   online  --network failure x2 (or the OS says offline)--> offline    (one hiccup does not flash the banner)
 *   offline --probe/request succeeds--> online
 * While offline, the next probe is scheduled with exponential backoff (2 s, 4 s, 8 s ... 30 s); coming to the foreground probes at once.
 *
 * Pure: no React Native imports, so `node --test` can load it.
 */

export type NetStatus = 'unknown' | 'online' | 'offline';

export interface ConnectivityState {
  status: NetStatus;
  /** When the current status began (ms). */
  since: number;
  /** Network failures in a row. */
  failures: number;
  /** When to probe next while offline (ms), else null. */
  nextProbeAt: number | null;
}

export const FAILURES_TO_OFFLINE = 2;
export const PROBE_MIN_MS = 2_000;
export const PROBE_MAX_MS = 30_000;

export function initialConnectivity(now: number): ConnectivityState {
  return { status: 'unknown', since: now, failures: 0, nextProbeAt: null };
}

/** Delay before probe number `attempt` (1-based). `jitter` in [0, 1) spreads many phones out after an outage. */
export function probeDelay(attempt: number, jitter = 0): number {
  const base = Math.min(PROBE_MAX_MS, PROBE_MIN_MS * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (1 + 0.25 * Math.min(Math.max(jitter, 0), 0.999)));
}

export function onSuccess(s: ConnectivityState, now: number): ConnectivityState {
  if (s.status === 'online' && s.failures === 0) return s;
  return { status: 'online', since: s.status === 'online' ? s.since : now, failures: 0, nextProbeAt: null };
}

export function onNetworkFailure(s: ConnectivityState, now: number, jitter = 0): ConnectivityState {
  const failures = s.failures + 1;
  const offline = s.status === 'offline' || failures >= FAILURES_TO_OFFLINE;
  return {
    status: offline ? 'offline' : s.status,
    since: offline && s.status !== 'offline' ? now : s.since,
    failures,
    nextProbeAt: offline ? now + probeDelay(Math.max(1, failures - FAILURES_TO_OFFLINE + 1), jitter) : null,
  };
}

/** The operating system / browser says there is no network: no need to wait for two failures. */
export function onSystemOffline(s: ConnectivityState, now: number): ConnectivityState {
  if (s.status === 'offline') return s;
  return { status: 'offline', since: now, failures: Math.max(s.failures, FAILURES_TO_OFFLINE), nextProbeAt: now + PROBE_MIN_MS };
}

/** Back in the foreground (or the OS reports a network again): probe now if offline. */
export function onWake(s: ConnectivityState, now: number): ConnectivityState {
  return s.status === 'offline' ? { ...s, nextProbeAt: now } : s;
}

/** Seconds spent offline, for the `offline` analytics event when the connection returns. */
export function offlineSeconds(before: ConnectivityState, after: ConnectivityState, now: number): number | null {
  if (before.status !== 'offline' || after.status !== 'online') return null;
  return Math.max(0, Math.round((now - before.since) / 1000));
}
