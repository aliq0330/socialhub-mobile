import { useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { setAppAudioMode } from '@/core/audio/mode';

/** A voice message is heard with the phone on silent too, as somebody pressed play on it; afterwards the phone decides again. */
const aloud = () => setAppAudioMode({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'doNotMix' }).catch(() => undefined);
const quiet = () => setAppAudioMode({ playsInSilentMode: false, allowsRecording: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);

/** One sound at a time: starting another stops this one. */
let heard: AudioPlayer | null = null;

function hear(player: AudioPlayer): void {
  try {
    if (heard !== player) heard?.pause();
  } catch {
    // Its message has left the screen.
  }
  heard = player;
}

/** Plays one sound of a chat from its signed address. It is downloaded when play is pressed the first time, not when the chat is opened. */
export function useVoicePlayer(url: string | undefined, durationMs: number | null) {
  const [source, setSource] = useState<string | null>(null);
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const loud = useRef(false);
  const start = async () => {
    hear(player);
    loud.current = true;
    await aloud();
    player.play();
  };
  useEffect(() => {
    if (source) void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, player]);
  const calm = () => {
    if (loud.current) void quiet();
    loud.current = false;
  };
  useEffect(() => {
    if (status.didJustFinish) calm();
  }, [status.didJustFinish]);
  useEffect(() => () => {
    if (heard === player) heard = null;
  }, [player]);
  useEffect(() => calm, []);

  const total = status.duration > 0 ? status.duration : (durationMs ?? 0) / 1000;
  const ended = total > 0 && status.currentTime >= total - 0.1;
  const toggle = () => {
    if (!source) {
      if (url) setSource(url);
    } else if (status.playing) player.pause();
    else {
      if (ended) void player.seekTo(0);
      void start();
    }
  };
  return {
    playing: status.playing,
    /** Pressed, and the sound is still on its way. */
    waiting: source !== null && !status.isLoaded,
    started: source !== null && status.isLoaded,
    at: status.currentTime,
    total,
    toggle,
    seek: (seconds: number) => void player.seekTo(Math.max(0, Math.min(total, seconds))),
    setRate: (rate: number) => {
      player.setPlaybackRate(rate, 'high');
    },
  };
}
