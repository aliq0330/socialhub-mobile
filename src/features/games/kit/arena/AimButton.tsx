import { useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useStyles, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  halo: { position: 'absolute' as const, borderWidth: 2, borderColor: withAlpha(t.colors.text, 0.4), backgroundColor: withAlpha(t.colors.background, 0.35) },
  key: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 3, borderColor: withAlpha(t.colors.text, 0.75), overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, backgroundColor: withAlpha(t.colors.text, 0.3) },
  label: { fontSize: 14, lineHeight: 18 },
});

/** How far the thumb has to go before it aims, as a share of the way. */
const DEAD = 0.28;

/**
 * One thumb for a throw: press, pull towards somebody, let go. A press without a pull leaves the aim to the game (`x` and `y` stay 0). `onChange(down, x, y)`, -1..1, y down,
 * comes with every movement; the last one, with `down` false, still carries the aim.
 */
export function AimButton({ icon, label, name, size, aims, color, ink, fill, dim, onChange }: { icon: IconName; label: string; name: string; size: number; /** Without it this is an ordinary held button. */ aims: boolean; color: string; ink: string; /** 0..1 fills up from below. */ fill?: number; dim?: boolean; onChange(down: boolean, x: number, y: number): void }) {
  const styles = useStyles(createStyles);
  const [down, setDown] = useState(false);
  const [kx, ky, on] = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const cb = useRef({ onChange, aims });
  cb.current = { onChange, aims };
  const from = useRef({ x: 0, y: 0 });
  const aim = useRef<[number, number]>([0, 0]);
  const reach = size * 0.62;
  const pan = usePanGesture({
    runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false,
    onBegin: (e) => { from.current = { x: e.x, y: e.y }; aim.current = [0, 0]; setDown(true); on.value = withTiming(1, { duration: 90 }); cb.current.onChange(true, 0, 0); },
    onUpdate: (e) => {
      if (!cb.current.aims) return;
      let [x, y] = [(e.x - from.current.x) / reach, (e.y - from.current.y) / reach];
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      kx.value = x * reach * 0.6; ky.value = y * reach * 0.6;
      aim.current = l < DEAD ? [0, 0] : [x, y];
      cb.current.onChange(true, aim.current[0], aim.current[1]);
    },
    onFinalize: () => { setDown(false); kx.value = withTiming(0, { duration: 120 }); ky.value = withTiming(0, { duration: 120 }); on.value = withTiming(0, { duration: 160 }); cb.current.onChange(false, aim.current[0], aim.current[1]); },
  });
  const halo = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.8 + on.value * 0.2 }] }));
  const key = useAnimatedStyle(() => ({ transform: [{ translateX: kx.value }, { translateY: ky.value }, { scale: 1 - on.value * 0.06 }] }));
  const h = size * 1.62;
  return (
    <GestureDetector gesture={pan}>
      <View style={{ width: size, height: size }} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: down }} collapsable={false}>
        {aims ? <Animated.View pointerEvents="none" style={[styles.halo, { width: h, height: h, borderRadius: h / 2, left: (size - h) / 2, top: (size - h) / 2 }, halo]} /> : null}
        <Animated.View pointerEvents="none" style={[styles.key, { width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: dim ? 0.8 : 1 }, key]}>
          {fill !== undefined ? <View style={[styles.fill, { height: `${Math.round(fill * 100)}%` }]} /> : null}
          <Icon name={icon} size={Math.round(size * 0.4)} color={ink} />
          <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color: ink, maxWidth: size * 0.84 }]}>{label}</Text>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
