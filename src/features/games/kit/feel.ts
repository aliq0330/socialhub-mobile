import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type Feel = 'tap' | 'pick' | 'hit' | 'heavy' | 'good' | 'bad';

/** A short vibration; nothing on the web or when the player switched it off. Never throws. */
export function feel(kind: Feel, on: boolean): void {
  if (!on || Platform.OS === 'web') return;
  const run =
    kind === 'pick' ? Haptics.selectionAsync()
    : kind === 'good' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : kind === 'bad' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    : Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : kind === 'hit' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  void run.catch(() => {});
}
