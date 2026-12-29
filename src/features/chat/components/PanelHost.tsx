import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useKeyboardOpen } from '@/shared/components';

const createStyles = (t: Theme) => ({
  panel: { marginHorizontal: -10, marginTop: 4, overflow: 'hidden' as const, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: t.colors.surface },
  grabber: { alignSelf: 'center' as const, width: 40, height: 5, borderRadius: 3, marginTop: 8, marginBottom: 10, backgroundColor: t.colors.border },
});

/** A panel of another module in the place of the keyboard: as high as what stands in it, up to a little over half the screen; pulled down it goes away. */
export function PanelHost({ label, instant, onClose, children }: { label: string; /** It takes the keyboard's place and does not grow. */ instant: boolean; onClose(): void; children: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const [content, setContent] = useState(0);
  const typing = useKeyboardOpen();
  // A panel may have a line to write in (always its last part): beside the keyboard it is lower and shows its end.
  const most = Math.round(window.height * (typing ? 0.34 : 0.62));
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!typing) return;
    const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 260);
    return () => clearTimeout(id);
  }, [typing]);
  const full = Math.min(most, content);
  const height = useSharedValue(0);
  const go = useCallback((to: number, fast = false) => {
    const done = (finished?: boolean) => {
      'worklet';
      if (finished && to === 0) scheduleOnRN(onClose);
    };
    height.set(withTiming(to, { duration: still || fast ? 0 : 220, easing: Easing.out(Easing.cubic) }, done));
  }, [height, onClose, still]);
  useEffect(() => {
    if (full > 0) go(full, instant && height.get() === 0);
  }, [full, go, height, instant]);
  // Android: back puts the panel away before it leaves the conversation.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      go(0);
      return true;
    });
    return () => back.remove();
  }, [go]);
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    onUpdate: (e) => height.set(Math.min(full, Math.max(0, full - e.translationY))),
    onDeactivate: (e) => go(e.velocityY > 600 || height.get() < full * 0.7 ? 0 : full),
  });
  const box = useAnimatedStyle(() => ({ height: height.value }));
  return (
    <GestureHandlerRootView style={{ flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }}>
      <Animated.View style={[styles.panel, box]} accessibilityLabel={label}>
        <View style={{ height: most }}>
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={content > most} style={{ height: full || undefined, flexGrow: 0 }}>
            <View onLayout={(e) => setContent(Math.ceil(e.nativeEvent.layout.height))} style={{ paddingHorizontal: 14, paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
              <GestureDetector gesture={pan}>
                <View collapsable={false} style={{ marginHorizontal: -14 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.close')} onPress={() => go(0)} hitSlop={{ left: 100, right: 100, bottom: 6 }} style={{ alignSelf: 'center' }}>
                    <View style={styles.grabber} />
                  </Pressable>
                </View>
              </GestureDetector>
              {children}
            </View>
          </ScrollView>
        </View>
      </Animated.View>
    </GestureHandlerRootView>
  );
}
