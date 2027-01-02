import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { knownPhoneClass } from '@/core/gl';

import { setZoom } from './arena/zoom';
import { feel, type Feel } from './feel';
import { speedFactor, type GameOption, type GameOptions } from './options';
import { fineOf, setFine } from './fine';
import { KitSheet, type Open } from './settings/KitSheet';
import type { SettingTabs } from './settings/tabs';
import type { CommonOption } from './settings/useKitTabs';
import type { KeyPlan } from './arena/keys';
import { useGameAudio, type GameAudio, type GameSounds } from './useGameAudio';
import { useGameOptions } from './useGameOptions';

/** What a game declares once (`games/<id>/kit.ts`): its own settings, its music and its effects. */
export interface KitSpec<K extends string> {
  id: string;
  options: readonly GameOption[];
  sounds: GameSounds<K>;
  is3d: boolean;
  /** A game drawn with views that has a 3D picture as well: its own switch for it. While it is on, the settings of the 3D picture are there too. */
  deep?: { key: string; value: string };
  /** The game moves its camera by the distance in the settings itself (`arena/zoom.ts`); for every other 3D game the stage changes the lens. */
  zoom?: boolean;
  /** The stick and the keys of a real-time game: the settings get a page for them, and they can be arranged (`arena/keys.ts`). */
  keys?: KeyPlan;
  /** Its picture is drawn only when something changes: pictures a second are counted from the screen's beat. */
  meter?: boolean;
  /** A game without a 3D picture: its own switches for decorations that never stand still. The quality leaves them out (`fine.ts`). */
  decor?: readonly string[];
  /** Shared settings that mean nothing in this game: not shown (`specs.test.ts` checks both ways). */
  without?: readonly CommonOption[];
}

export interface MatchKit<K extends string> {
  options: GameOptions;
  audio: GameAudio<K>;
  feel(kind: Feel): void;
  /** Decorative movement is allowed. */
  motion: boolean;
  /** Length of an animation (ms) at the player's speed. */
  ms(normal: number): number;
  /** Keeps a setting the player changed on the match's own screen. */
  set(patch: Record<string, string | number | boolean>): void;
  openSettings(): void;
  /** The player is moving the keys just now. */
  arranging: boolean;
  arrange(): void;
  /** Put this once into the view, over everything else. */
  sheet: ReactNode;
}

/**
 * Everything the shared layer gives a game's screen: settings, music, effects, vibration, animation speed. `inline`: the settings open as a view over the match,
 * not as a window of their own (a phone locked on its side).
 */
export function useMatchKit<K extends string>(spec: KitSpec<K>, { inline = false, extra }: { inline?: boolean; /** Rows the game keeps somewhere else; the same object while nothing changes. */ extra?: SettingTabs } = {}): MatchKit<K> {
  const handle = useGameOptions(spec.id, spec.options);
  const [open, setOpen] = useState<Open>(null);
  const { is3d, decor, zoom: walks, deep } = spec;
  const deepOn = deep !== undefined && handle.options[deep.key] === deep.value;
  const shown = useMemo(() => (deepOn ? { ...spec, is3d: true } : spec), [spec, deepOn]);
  const fine = is3d ? 2 : fineOf(handle.options.quality, knownPhoneClass());
  // decorations that never stand still are left out by the quality, whatever their own switch says
  const options = useMemo(() => (fine === 2 || !decor ? handle.options : { ...handle.options, ...Object.fromEntries(decor.map((k) => [k, false])) }) as GameOptions, [handle.options, fine, decor]);
  const audio = useGameAudio(spec.sounds, options);
  useLayoutEffect(() => setZoom(is3d ? options.zoom : 0.5, walks === true), [is3d, walks, options.zoom]);
  useLayoutEffect(() => setFine(fine), [fine]);
  const reduced = useReducedMotion();
  const factor = speedFactor(options.speed);
  return useMemo(
    () => ({
      options,
      audio,
      feel: (kind) => feel(kind, options.haptics),
      motion: !reduced && !options.calmMotion && fine > 0,
      ms: (normal) => normal * factor,
      set: handle.set,
      openSettings: () => setOpen('settings'),
      arranging: open === 'keys',
      arrange: () => setOpen('keys'),
      sheet: <KitSheet spec={shown} handle={handle} open={open} inline={inline} extra={extra} onOpen={setOpen} />,
    }),
    [options, audio, reduced, factor, fine, shown, handle, open, inline, extra],
  );
}
