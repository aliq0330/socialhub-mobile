import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resolvePlaces, type HudLayout, type Places, type ScreenFrame } from '../client/layout.ts';
import { useNightfallSettings } from '../client/settingsStore.ts';

/** This screen as the layout sees it. */
export function useScreenFrame(): ScreenFrame {
  const { width, height } = useWindowDimensions();
  const { top, left, right, bottom } = useSafeAreaInsets();
  const buttonScale = useNightfallSettings((s) => s.settings.controls.buttonScale);
  const leftHanded = useNightfallSettings((s) => s.settings.controls.leftHanded);
  return useMemo(() => ({ width, height, insets: { top, left, right, bottom }, buttonScale, leftHanded }), [width, height, top, left, right, bottom, buttonScale, leftHanded]);
}

/** Where everything is drawn: the arrangement in use, or the one given (the editor's draft). */
export function useHudPlaces(draft?: HudLayout): Places {
  const frame = useScreenFrame();
  const map = useNightfallSettings((s) => s.settings.gameplay.showMinimap);
  const own = useNightfallSettings((s) => s.settings.controls.layouts[s.settings.controls.layout]);
  const layout = draft ?? own;
  return useMemo(() => resolvePlaces(layout ?? {}, frame, { map }), [layout, frame, map]);
}
