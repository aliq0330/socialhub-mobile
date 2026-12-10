import type { Connection } from './connection.ts';
import type { MediaGrant } from './grants.ts';

/**
 * The seam between the app and a real-time media provider (LiveKit-style SFU). Nothing outside the adapter knows the provider's SDK.
 * The only implementation shipped is `unavailableProvider`: it never connects and says why. A real adapter needs a provider account,
 * a token function deployed on the backend and a development build, and none of that exists yet (docs/PHASE-6-AUDIT.md).
 */

export interface SessionCredentials {
  /** Signed by the token function; never created or edited by the app. */
  token: string;
  url: string;
  expiresAt: string;
}

export interface MediaProviderHandlers {
  onConnection(next: Connection): void;
  onSpeaking(userId: string, speaking: boolean): void;
  onError(code: 'permission_denied' | 'device_unavailable' | 'network' | 'unknown'): void;
}

export interface MediaProvider {
  readonly id: string;
  /** `false` when this build cannot carry media at all (Expo Go, no adapter, no account). */
  readonly available: boolean;
  connect(credentials: SessionCredentials, grant: MediaGrant, handlers: MediaProviderHandlers): Promise<void>;
  disconnect(): Promise<void>;
  setMicEnabled(enabled: boolean): Promise<void>;
  setCameraEnabled(enabled: boolean): Promise<void>;
}

/** The honest default: it connects to nothing and reports a failure instead of pretending. */
export const unavailableProvider: MediaProvider = {
  id: 'unavailable',
  available: false,
  async connect(_credentials, _grant, handlers) {
    handlers.onConnection({ state: 'failed', attempts: 0, reason: 'network' });
    handlers.onError('device_unavailable');
  },
  async disconnect() {},
  async setMicEnabled() {},
  async setCameraEnabled() {},
};

/** The one place that chooses the media provider. Swap this when a real adapter exists; until then nothing can claim to be connected. */
export const mediaProvider: MediaProvider = unavailableProvider;
