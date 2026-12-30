import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { setZoom } from './arena/zoom';
import { feel, type Feel } from './feel';
import { speedFactor, type GameOption, type GameOptions } from './options';
import { OptionsSheet, type CommonOption, type SheetAction } from './OptionsSheet';
import { useGameAudio, type GameAudio, type GameSounds } from './useGameAudio';
import { useGameOptions } from './useGameOptions';

/** What a game declares once (`games/<id>/kit.ts`): its own settings, its music and its effects. */
export interface KitSpec<K extends string> {
  id: string;
  options: readonly GameOption[];
  sounds: GameSounds<K>;
  is3d: boolean;
  /** The settings have a slider for the distance of the camera (`arena/zoom.ts`). */
  zoom?: boolean;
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
  openSettings(): void;
  /** Put this once into the view. */
  sheet: ReactNode;
}

/** Everything the shared layer gives a game's screen: settings, music, effects, vibration, animation speed. */
/** `inline`: the settings open as a view over the match, not as a window of their own (a phone locked on its side). `action`: one more thing to do, on top of the settings. */
export function useMatchKit<K extends string>(spec: KitSpec<K>, { inline = false, action }: { inline?: boolean; action?: SheetAction } = {}): MatchKit<K> {
  const handle = useGameOptions(spec.id, spec.options);
  const [open, setOpen] = useState(false);
  const { options } = handle;
  const audio = useGameAudio(spec.sounds, options);
  useLayoutEffect(() => setZoom(spec.zoom ? options.zoom : 0.5), [spec.zoom, options.zoom]);
  const reduced = useReducedMotion();
  const factor = speedFactor(options.speed);
  return useMemo(
    () => ({
      options,
      audio,
      feel: (kind) => feel(kind, options.haptics),
      motion: !reduced && !options.calmMotion,
      ms: (normal) => normal * factor,
      openSettings: () => setOpen(true),
      sheet: <OptionsSheet gameId={spec.id} own={spec.options} is3d={spec.is3d} zoom={spec.zoom} without={spec.without} handle={handle} visible={open} onClose={() => setOpen(false)} inline={inline} action={action} />,
    }),
    [options, audio, reduced, factor, spec, handle, open, inline, action],
  );
}
