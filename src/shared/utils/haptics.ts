import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A light tap under the finger: something was picked up or a like was given. Nothing on the web; never throws. */
export function tapFeedback(strength: 'light' | 'medium' = 'light'): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(strength === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
