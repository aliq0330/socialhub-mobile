import { translate } from '../../../core/i18n/translate.ts';
/**
 * Voice and video: ARCHITECTURE ONLY. Nothing here carries audio or video.
 *
 * The design keeps media completely separate from movement sync: movement goes through Supabase Broadcast on
 * `room:<id>`; media would go through a dedicated SFU session (LiveKit-style WebRTC) whose token is minted by a
 * backend function after checking room membership. A native WebRTC module is needed, so it requires a
 * development build (not Expo Go), and has never been run. `unavailableMedia` is the only implementation and
 * says so; the UI shows mic/camera buttons disabled.
 */

export type MediaKind = 'audio' | 'video';

export type MediaPermission = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export interface MediaCapabilities {
  audio: boolean;
  video: boolean;
  /** Why it is off, in words a user can read. */
  reason: string | null;
}

export interface SpeakingState {
  userId: string;
  speaking: boolean;
  /** 0..1, for the speaking indicator ring. */
  level: number;
}

export interface MediaHandlers {
  onSpeaking(state: SpeakingState): void;
  onError(message: string): void;
}

/** Port a real WebRTC/LiveKit adapter would implement. The world engine never imports it. */
export interface RoomMediaService {
  readonly capabilities: MediaCapabilities;
  join(roomId: string, handlers: MediaHandlers): Promise<{ ok: true } | { ok: false; message: string }>;
  leave(): Promise<void>;
  setMicEnabled(enabled: boolean): Promise<MediaPermission>;
  setCameraEnabled(enabled: boolean): Promise<MediaPermission>;
  /** Moderators can silence someone in the media room (separate from chat mute). */
  muteRemote(userId: string): Promise<void>;
}

export const unavailableMedia: RoomMediaService = {
  capabilities: { audio: false, video: false, get reason() { return translate('multiplayer.media.voiceVideoAvailableYetThey'); } },
  async join() {
    return { ok: false, message: unavailableMedia.capabilities.reason ?? translate('multiplayer.media.available') };
  },
  async leave() {},
  async setMicEnabled() {
    return 'unavailable';
  },
  async setCameraEnabled() {
    return 'unavailable';
  },
  async muteRemote() {},
};
