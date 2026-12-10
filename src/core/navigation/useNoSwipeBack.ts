import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';

interface Navigator {
  setOptions(options: { gestureEnabled: boolean }): void;
  getParent(): Navigator | undefined;
}

/**
 * Screens that close only with their own X button (the 3D rooms and the avatar creator): a sideways swipe drags the character or
 * the camera there, so the iOS "swipe from the left to go back" gesture is turned off while the screen is in front. The gesture
 * is also turned off on the parent stacks (a nested stack's first screen is otherwise swiped away with its whole stack) and given
 * back to them when the screen leaves.
 */
export function useNoSwipeBack(): void {
  const navigation = useNavigation() as unknown as Navigator;
  useFocusEffect(
    useCallback(() => {
      const parents: Navigator[] = [];
      for (let n = navigation.getParent(); n; n = n.getParent()) parents.push(n);
      navigation.setOptions({ gestureEnabled: false });
      for (const p of parents) p.setOptions({ gestureEnabled: false });
      return () => {
        for (const p of parents) p.setOptions({ gestureEnabled: true });
      };
    }, [navigation]),
  );
}
