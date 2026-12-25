import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { VOICE_URL } from '@/core/relay/addresses';
import { supabase } from '@/services/supabase/client';

import { VoiceCall, type VoiceState } from './call';
import { openRtc } from './rtc';

/** One question per start of the app: is the voice server set up? Until it is, no phone keeps knocking and there is no button. */
let ready: Promise<boolean> | null = null;
function voiceReady(): Promise<boolean> {
  ready ??= fetch(`${VOICE_URL.replace(/^ws/, 'http')}/status`).then(async (r) => r.ok && ((await r.json()) as { ready?: boolean }).ready === true).catch(() => { ready = null; return false; });
  return ready;
}

const DEAF_KEY = 'socialhub.voice.deaf';
const instance = (): string => Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join('');

export interface Voice {
  /** Null: there is no voice chat here (Expo Go, not set up, not a member, nobody else in the room). */
  state: VoiceState | null;
  setMic(on: boolean): void;
  setDeaf(on: boolean): void;
  mute(user: string, on: boolean): void;
}

/**
 * The voice chat of one room for as long as this is on the screen. The microphone starts closed in every room, and closes when the app goes to the
 * background. `stamp` changes with everything the voice server should ask the database about (a match begins, somebody leaves).
 */
export function useVoice(roomId: string, on: boolean, stamp: string): Voice {
  const [state, setState] = useState<VoiceState | null>(null);
  const call = useRef<VoiceCall | null>(null);
  useEffect(() => {
    const rtc = on ? openRtc() : null;
    if (!rtc || !supabase) return;
    const db = supabase;
    let gone = false;
    let opened = false;
    void (async () => {
      const [ok, deaf] = await Promise.all([voiceReady(), AsyncStorage.getItem(DEAF_KEY).catch(() => null)]);
      if (!ok || gone) return;
      call.current = new VoiceCall({
        url: VOICE_URL, room: roomId, instance: instance(), rtc, deaf: deaf === '1',
        getAccessToken: async () => (await db.auth.getSession()).data.session?.access_token ?? null,
        // Until the line stood once there is nothing to show.
        onState: (s) => { opened ||= s.line === 'open'; if (opened && !gone) setState(s); },
      });
    })();
    const quiet = () => void call.current?.setMic(false);
    const app = AppState.addEventListener('change', (s) => { if (s === 'background') quiet(); });
    const hidden = () => { if (document.visibilityState === 'hidden') quiet(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hidden);
    return () => {
      gone = true;
      app.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hidden);
      call.current?.close();
      call.current = null;
      setState(null);
    };
  }, [roomId, on]);
  useEffect(() => { call.current?.look(); }, [stamp]);
  return {
    state,
    setMic: useCallback((v: boolean) => void call.current?.setMic(v), []),
    setDeaf: useCallback((v: boolean) => { call.current?.setDeaf(v); void AsyncStorage.setItem(DEAF_KEY, v ? '1' : '0').catch(() => undefined); }, []),
    mute: useCallback((u: string, v: boolean) => call.current?.mute(u, v), []),
  };
}
