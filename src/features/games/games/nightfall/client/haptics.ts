import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Taps in the hand for shots, hits, damage and explosions. Phones only, switched off in the settings; a phone without a motor simply
 * ignores it. Automatic fire is thinned out so the motor never lags behind the picture.
 */
export type Tap = 'shot' | 'heavyShot' | 'hit' | 'kill' | 'hurt' | 'blast' | 'land';

const GAP: Record<Tap, number> = { shot: 90, heavyShot: 120, hit: 70, kill: 200, hurt: 90, blast: 250, land: 150 };
let last = 0;
let lastGap = 0;

export function tap(kind: Tap, on: boolean): void {
  if (!on || Platform.OS === 'web') return;
  const now = Date.now();
  // A stronger tap may cut in front of the small ones of automatic fire.
  if (now - last < (kind === 'shot' || kind === 'hit' ? lastGap : 25)) return;
  last = now;
  lastGap = GAP[kind];
  const S = Haptics.ImpactFeedbackStyle;
  const go =
    kind === 'kill'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(kind === 'shot' ? S.Light : kind === 'hit' ? S.Rigid : kind === 'land' ? S.Soft : kind === 'hurt' || kind === 'blast' ? S.Heavy : S.Medium);
  go.catch(() => undefined);
}
