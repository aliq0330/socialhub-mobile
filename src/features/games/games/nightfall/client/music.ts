import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { releasePlayer } from '../../../kit/releasePlayer.ts';
import { GAME_PLAYER } from '../../../kit/voices.ts';
import { useNightfallSettings } from './settingsStore.ts';

/**
 * The game's own music (made by tools/nightfall/build_sound_design.py): a slow theme in the menus and forty seconds of rising tension
 * while the bomb ticks. One track at a time; a change fades over about a second. Volume = music × master of the sound settings.
 */
export type Track = 'menu' | 'tension';

const FILES: Record<Track, number> = {
  menu: require('../../../../../../assets/nightfall/audio/music_menu.m4a') as number,
  tension: require('../../../../../../assets/nightfall/audio/music_tension.m4a') as number,
};
const LEVEL: Record<Track, number> = { menu: 0.75, tension: 0.6 };
const FADE_MS = 60;

const guard = (fn: () => void) => {
  try {
    fn();
  } catch {
    // music is a bonus
  }
};

function createMusic() {
  let want: Track | null = null;
  let volume = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const live = new Map<Track, { p: AudioPlayer; v: number }>();

  const tick = () => {
    let busy = false;
    if (want && !live.has(want)) {
      const t = want;
      guard(() => {
        const p = createAudioPlayer(FILES[t], GAME_PLAYER);
        p.loop = t === 'menu';
        p.volume = 0;
        p.play();
        live.set(t, { p, v: 0 });
      });
    }
    for (const [t, e] of live) {
      const goal = t === want ? volume * LEVEL[t] : 0;
      const step = t === want ? 0.035 : 0.06;
      e.v = Math.abs(goal - e.v) <= step ? goal : e.v + Math.sign(goal - e.v) * step;
      guard(() => {
        e.p.volume = e.v;
      });
      if (e.v !== goal) busy = true;
      else if (t !== want) {
        releasePlayer(e.p);
        live.delete(t);
      }
    }
    if (!busy && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  const run = () => {
    timer ??= setInterval(tick, FADE_MS);
  };
  return {
    set(track: Track | null, v: number) {
      want = v > 0 ? track : null;
      volume = v;
      run();
    },
    /** The phone was locked or the app was left: carry on with the theme. */
    resume() {
      const e = want === 'menu' ? live.get('menu') : undefined;
      if (e) guard(() => !e.p.playing && e.p.play());
    },
    stop() {
      want = null;
      if (timer) clearInterval(timer);
      timer = null;
      for (const e of live.values()) releasePlayer(e.p);
      live.clear();
    },
  };
}

/** Plays `track` while the screen is open; null = silence. */
export function useNightfallMusic(track: Track | null): void {
  const loaded = useNightfallSettings((s) => s.loaded);
  const volume = useNightfallSettings((s) => s.settings.audio.music * s.settings.audio.master);
  useEffect(() => {
    if (loaded) music().set(track, volume);
  }, [loaded, track, volume]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') music().resume();
    });
    return () => {
      sub.remove();
      shared?.stop();
      shared = null;
    };
  }, []);
}

let shared: ReturnType<typeof createMusic> | null = null;
function music() {
  shared ??= createMusic();
  return shared;
}
