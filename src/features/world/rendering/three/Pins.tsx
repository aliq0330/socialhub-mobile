import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/** Where things over the 3D picture are now, by name: x and y in points of the view. Told by the scene with every picture, without React. */
export type PinSpots = Record<string, readonly [x: number, y: number]>;

interface PinProps extends Pick<ViewProps, 'accessibilityRole' | 'accessibilityLabel' | 'accessibilityLiveRegion'> {
  name: string;
  spots: SharedValue<PinSpots>;
  /** From the spot to the corner of the view (points). */
  dx: number;
  dy: number;
  /** Never left of / right of / above these places (points). `hangs`: the spot is the lower edge, not the upper one. */
  within?: { left: number; right: number; top: number };
  hangs?: { height: number };
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * A name, a sign or a word that goes with somebody in the 3D picture. Until 2027-01-02 they were placed by React eight times a second and hopped after the people;
 * now only what they say is React's, the place is told to the phone's own thread with each picture.
 */
export function Pin({ name, spots, dx, dy, within, hangs, style, children, ...rest }: PinProps) {
  const { left, right, top } = within ?? { left: -Infinity, right: Infinity, top: -Infinity };
  const base = hangs ? -hangs.height : 0;
  const at = useAnimatedStyle(() => {
    const p = spots.value[name];
    return p
      ? { opacity: 1, transform: [{ translateX: Math.max(left, Math.min(right, p[0] + dx)) }, { translateY: base + Math.max(top, p[1] + dy) }] }
      : { opacity: 0, transform: [{ translateX: -1000 }, { translateY: -1000 }] };
  });
  return (
    <Animated.View {...rest} pointerEvents="none" style={[styles.pin, hangs ? styles.hangs : styles.stands, style, at]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute', left: 0 },
  stands: { top: 0 },
  hangs: { bottom: 0 },
});
