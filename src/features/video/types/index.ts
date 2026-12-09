export interface VideoCallSession {
  id: string;
  participantIds: string[];
  startedAt: string;
}

/**
 * Contract for the future real-time video layer. Intentionally unimplemented in
 * Phase 1 so the initial app stays compatible with Expo Go.
 */
export interface VideoTransport {
  join(sessionId: string): Promise<void>;
  leave(): Promise<void>;
  setCameraEnabled(enabled: boolean): Promise<void>;
  setMicrophoneEnabled(enabled: boolean): Promise<void>;
}
