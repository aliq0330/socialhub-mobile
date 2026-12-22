import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useTheme } from '@/core/theme';

/** A grey ring with a lime quarter that turns: something is loading in place. */
export function Spinner({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [turn]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 3,
        borderColor: colors.surfaceSecondary,
        borderTopColor: colors.primary,
        transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
      }}
    />
  );
}
