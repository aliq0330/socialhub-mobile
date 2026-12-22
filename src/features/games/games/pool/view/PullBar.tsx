import { useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  root: { width: 46, flex: 1, maxHeight: 340, borderRadius: 23, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.22), backgroundColor: withAlpha(t.colors.background, 0.72), overflow: 'hidden' as const, alignItems: 'center' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, height: '100%' as const },
  stick: { position: 'absolute' as const, top: 8, width: 9, borderRadius: 5, height: '92%' as const, overflow: 'hidden' as const },
  value: { position: 'absolute' as const, bottom: 8 },
});

const STEP = 8;

/** The cue at the edge of the picture: pull it down for strength, let go to play. Going back up to the top puts it down again. */
export function PullBar({ on, onPull, onLet }: { on: boolean; onPull: (power: number) => void; onLet: (power: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [size, setSize] = useState(1);
  const [shown, setShown] = useState(0);
  const pull = useSharedValue(0);
  const now = useRef(0);
  const set = (p: number) => { now.current = p; pull.value = p; setShown(Math.round(p)); onPull(p); };
  const let1 = (p: number) => { now.current = 0; pull.value = withSpring(0, { damping: 16, stiffness: 320 }); setShown(0); onLet(p); };
  const pan = usePanGesture({
    runOnJS: true,
    enabled: on,
    minDistance: 2,
    onUpdate: (e) => set(Math.min(100, Math.max(0, (e.translationY / (size * 0.72)) * 100))),
    onDeactivate: () => let1(now.current < 4 ? 0 : Math.round(now.current)),
  });
  const stick = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value * 0.0072 * size }] }));
  const fill = useAnimatedStyle(() => ({ transform: [{ translateY: (pull.value / 100 - 1) * size }] }));
  return (
    <GestureHandlerRootView style={{ flex: 1, justifyContent: 'center' }}>
      <GestureDetector gesture={pan}>
        <View
          style={[styles.root, { opacity: on ? 1 : 0.35 }]} onLayout={(e: LayoutChangeEvent) => setSize(e.nativeEvent.layout.height)}
          accessible accessibilityRole="adjustable" accessibilityLabel={t('arcade.pool.power')} accessibilityValue={{ min: 0, max: 100, now: shown }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={(e) => { if (!on) return; const a = e.nativeEvent.actionName; if (a === 'activate') let1(Math.round(now.current)); else set(Math.min(100, Math.max(0, now.current + (a === 'increment' ? STEP : -STEP)))); }}
        >
          <Animated.View style={[styles.fill, { backgroundColor: withAlpha(shown > 80 ? colors.danger : shown > 45 ? colors.warning : colors.primary, 0.55) }, fill]} />
          <Animated.View style={[styles.stick, stick]}>
            <View style={{ height: 5, backgroundColor: colors.primary }} />
            <View style={{ height: 8, backgroundColor: colors.text }} />
            <View style={{ flex: 1, backgroundColor: colors.warning }} />
            <View style={{ flex: 0.7, backgroundColor: colors.surfaceRaised, borderTopWidth: 3, borderColor: colors.danger }} />
          </Animated.View>
          {shown > 0 ? <Text variant="captionStrong" style={[styles.value, { color: colors.text, fontVariant: ['tabular-nums'] }]}>{shown}</Text> : null}
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
