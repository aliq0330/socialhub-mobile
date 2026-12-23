import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/core/theme';
import { Icon } from './Icon';

/** A big heart that pops over a post, a comment or a message each time `burst` goes up (double-tap like). With "reduce motion" on it only fades. */
export function HeartBurst({ burst, size = 92 }: { burst: number; size?: number }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (burst === 0) return;
    opacity.value = 1;
    if (reduce) {
      scale.value = 1;
      opacity.value = withDelay(450, withTiming(0, { duration: 250 }));
      return;
    }
    scale.value = 0.3;
    scale.value = withSequence(withSpring(1.15, { damping: 8, stiffness: 180 }), withSpring(1, { damping: 12 }));
    opacity.value = withDelay(520, withTiming(0, { duration: 260 }));
  }, [burst, reduce, scale, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={style}>
        <Icon name="heart" size={size} color={colors.primary} filled />
      </Animated.View>
    </View>
  );
}
