import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useStyles, withAlpha, type Theme } from '@/core/theme';

const createStyles = (t: Theme) => ({
  base: { position: 'absolute' as const, left: 0, top: 0, borderWidth: 2, borderColor: withAlpha(t.colors.text, 0.35), backgroundColor: withAlpha(t.colors.background, 0.42) },
  ring: { position: 'absolute' as const, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: withAlpha(t.colors.text, 0.28) },
  knob: { position: 'absolute' as const, backgroundColor: withAlpha(t.colors.primary, 0.92), borderWidth: 3, borderColor: withAlpha(t.colors.text, 0.75) },
});

/**
 * One stick under the thumb. It stands where the finger lands (or stays put with `fixed`), and how far it is pushed counts: `onChange(x, y)`, -1..1, y down.
 * The dashed circle is the half way mark (`half`), for games in which a small push means something else.
 */
export function Joystick({ size, area, rest, fixed, half, label, onChange }: { size: number; area: { w: number; h: number }; /** Where it waits for the thumb, inside its area. */ rest: { x: number; y: number }; fixed: boolean; half?: boolean; label: string; onChange(x: number, y: number): void }) {
  const styles = useStyles(createStyles);
  const [cx, cy, kx, ky, on] = [useSharedValue(rest.x), useSharedValue(rest.y), useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const cb = useRef(onChange);
  cb.current = onChange;
  const from = useRef(rest);
  const reach = size * 0.36;
  // It was arranged somewhere else, or the phone was turned.
  useEffect(() => { from.current = { x: rest.x, y: rest.y }; cx.value = rest.x; cy.value = rest.y; }, [rest.x, rest.y, cx, cy]);
  const move = (x: number, y: number) => {
    let [dx, dy] = [(x - from.current.x) / reach, (y - from.current.y) / reach];
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    kx.value = dx * reach; ky.value = dy * reach;
    cb.current(dx, dy);
  };
  const pan = usePanGesture({
    runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false,
    onBegin: (e) => {
      from.current = fixed ? rest : { x: Math.max(size * 0.5, Math.min(area.w - size * 0.5, e.x)), y: Math.max(size * 0.5, Math.min(area.h - size * 0.5, e.y)) };
      cx.value = from.current.x; cy.value = from.current.y; on.value = 1;
      move(e.x, e.y);
    },
    onUpdate: (e) => move(e.x, e.y),
    onFinalize: () => {
      kx.value = withTiming(0, { duration: 90 }); ky.value = withTiming(0, { duration: 90 });
      cx.value = withTiming(rest.x, { duration: 160 }); cy.value = withTiming(rest.y, { duration: 160 }); on.value = withTiming(0, { duration: 200 });
      cb.current(0, 0);
    },
  });
  const base = useAnimatedStyle(() => ({ opacity: 0.6 + on.value * 0.4, transform: [{ translateX: cx.value - size / 2 }, { translateY: cy.value - size / 2 }] }));
  const k = size * 0.42;
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: kx.value }, { translateY: ky.value }] }));
  const h = reach + k;
  return (
    <GestureDetector gesture={pan}>
      <View style={{ width: area.w, height: area.h }} accessibilityRole="adjustable" accessibilityLabel={label} collapsable={false}>
        <Animated.View style={[styles.base, { width: size, height: size, borderRadius: size / 2 }, base]} pointerEvents="none">
          {half ? <View style={[styles.ring, { width: h, height: h, borderRadius: h / 2, left: (size - h) / 2 - 2, top: (size - h) / 2 - 2 }]} /> : null}
          <Animated.View style={[styles.knob, { width: k, height: k, borderRadius: k / 2, left: (size - k) / 2 - 2, top: (size - k) / 2 - 2 }, knob]} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
