import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { ReactionPicture } from './ReactionPicture';

/** The reaction I just gave, big over the message for one round of its loop. Mount it with a new `key` for each reaction. */
export function ReactionBurst({ emoji }: { emoji: string }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(reduce ? 1 : 0.3);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduce) scale.value = withSpring(1, { damping: 9, stiffness: 170 });
    opacity.value = withDelay(reduce ? 500 : 1250, withTiming(0, { duration: 220 }));
  }, [reduce, scale, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -60, right: -60, top: -60, bottom: -60, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={style}>
        <ReactionPicture emoji={emoji} size={112} loops={1} />
      </Animated.View>
    </View>
  );
}
