export interface VoiceRoom {
  id: string;
  title: string;
  topic: string;
  hostName: string;
  speakerNames: string[];
  listenerCount: number;
  isLive: boolean;
  language: string;
  tags: string[];
  /** Index into the theme's accent palette. */
  accent: number;
}

/**
 * Contract for the future real-time audio layer (e.g. LiveKit / WebRTC).
 * Intentionally has NO implementation in Phase 1: the initial app must run in
 * Expo Go, and real-time audio requires native modules. The UI depends only on
 * this interface, so the transport can be added later without touching screens.
 */
export interface VoiceTransport {
  connect(roomId: string): Promise<void>;
  disconnect(): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
}
