import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { VOICE_URL } from '@/core/relay/addresses';
import { supabase } from '@/services/supabase/client';

import { VoiceCall, type VoiceState } from './call';
import type { VoiceKind } from '../talk/wire';
import { openRtc } from './rtc';
import { claimVoice, onVoiceTurn, voiceTurn } from './turn';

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

export interface VoicePlace {
  kind: VoiceKind;
  id: string;
  /** I am in this place: its voice is the one I hear, even while I am alone in it. */
  here: boolean;
  /** Somebody else is here too: without them there is nothing to connect to. */
  others: boolean;
  /** Changes with everything the voice server should ask the database about (a match begins, somebody leaves). */
  stamp: string;
  /** The sound of the place is off: no voice is sent to this phone. */
  quiet?: boolean;
}

/**
 * The voice chat of one room for as long as this is on the screen. The microphone starts closed in every room, and closes when the app goes to the
 * background. One voice at a time: a game inside a venue, a venue inside the app (`turn.ts`).
 */
export function useVoice({ kind, id: roomId, here, others, stamp, quiet = false }: VoicePlace): Voice {
  useEffect(() => (here ? claimVoice(kind) : undefined), [here, kind]);
  const turn = useSyncExternalStore(onVoiceTurn, voiceTurn, voiceTurn);
  const on = here && others && turn === kind;
  const [state, setState] = useState<VoiceState | null>(null);
  const call = useRef<VoiceCall | null>(null);
  const away = useRef({ quiet, hidden: false });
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
        url: VOICE_URL, kind, room: roomId, ...(kind === 'crew' ? { idleMs: null } : {}), instance: instance(), rtc, deaf: deaf === '1',
        getAccessToken: async () => (await db.auth.getSession()).data.session?.access_token ?? null,
        // Until the line stood once there is nothing to show.
        onState: (s) => { opened ||= s.line === 'open'; if (opened && !gone) setState(s); },
      });
      call.current.setAway(away.current.quiet || away.current.hidden);
    })();
    const shut = () => void call.current?.setMic(false);
    const app = AppState.addEventListener('change', (s) => {
      if (Platform.OS === 'web' || s === 'inactive') return;
      // nobody listens to an app in the background: no voice is sent to it
      away.current.hidden = s === 'background';
      call.current?.setAway(away.current.quiet || away.current.hidden);
      if (s === 'background') shut();
    });
    const hidden = () => { if (document.visibilityState === 'hidden') shut(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hidden);
    return () => {
      gone = true;
      app.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hidden);
      call.current?.close();
      call.current = null;
      setState(null);
    };
  }, [kind, roomId, on]);
  useEffect(() => { away.current.quiet = quiet; call.current?.setAway(quiet || away.current.hidden); }, [quiet]);
  useEffect(() => { call.current?.look(); }, [stamp]);
  return {
    state,
    setMic: useCallback((v: boolean) => void call.current?.setMic(v), []),
    setDeaf: useCallback((v: boolean) => { call.current?.setDeaf(v); void AsyncStorage.setItem(DEAF_KEY, v ? '1' : '0').catch(() => undefined); }, []),
    mute: useCallback((u: string, v: boolean) => call.current?.mute(u, v), []),
  };
}
