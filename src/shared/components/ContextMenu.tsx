import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { ReadingSide, useGlass, useSide, useTheme, withAlpha } from '@/core/theme';
import { BlurViewNative } from '@/core/theme/glassModules';

import { placeContextMenu } from '../utils/overlayLayout';
import { Icon } from './Icon';
import type { MenuAction } from './Sheet';
import { Text } from './Text';

/** Where the pressed thing is in the window (`measureInWindow`). */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ROW = 46;
const HEADER = 30;
const PAD = 6;
const GAP = 8;
const WIDTH = 232;
const SIDE = 12;
/** Strong enough that nothing behind the menu can be read. */
const BLUR = 45;

const AnimatedBlur = BlurViewNative ? Animated.createAnimatedComponent(BlurViewNative) : null;

interface ContextMenuProps {
  anchor: MenuAnchor;
  /** Which edge of the pressed thing the bar and the menu line up with. */
  align: 'left' | 'right';
  /** A copy of the pressed thing; it stays in its place, sharp, over the blurred screen. */
  children: ReactNode;
  /** Shown above it (the reactions), `barHeight` high. */
  bar?: ReactNode;
  barHeight?: number;
  /** A quiet first line of the menu (the time of a message). */
  header?: string;
  actions: readonly MenuAction[];
  onClose: () => void;
}

/**
 * The press-and-hold menu: the pressed thing stays where it is, the screen behind it goes soft (never black), the bar opens above it and
 * the actions below it. For things in a list that are pressed in place (a message); an ordinary menu is `ActionMenu`.
 */
export function ContextMenu({ anchor, align: edge, children, bar, barHeight = 0, header, actions, onClose }: ContextMenuProps) {
  const t = useT();
  // own messages stand on the other side of an Arabic page
  const align = useSide() === 'rtl' ? (edge === 'right' ? 'left' : 'right') : edge;
  const { colors, isDark, shadow } = useTheme();
  const { blurBehind } = useGlass();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  const grown = useSharedValue(reduce ? 1 : 0.6);

  useEffect(() => {
    shown.value = withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) });
    if (!reduce) grown.value = withSpring(1, { damping: 18, stiffness: 320, mass: 0.7 });
  }, [shown, grown, reduce]);

  const menuHeight = actions.length ? actions.length * ROW + PAD * 2 + (header ? HEADER : 0) : 0;
  const place = placeContextMenu({ anchor, windowHeight: window.height, insets, barHeight: bar ? barHeight : 0, menuHeight, gap: GAP });
  const right = Math.max(SIDE, window.width - anchor.x - anchor.width);
  const left = Math.max(SIDE, Math.min(anchor.x, window.width - WIDTH - SIDE));
  const side = align === 'right' ? { right } : { left };
  /** Bar and menu grow out of the pressed thing. */
  const from = align === 'right' ? '100%' : 0;

  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  const barStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: grown.value }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.value) * (anchor.y - place.top) }] }));
  // The blur grows by its own strength: inside a view that fades in, neither iOS nor a browser draws it.
  const blur = useAnimatedProps(() => ({ intensity: shown.value * BLUR }));
  const Blur = blurBehind ? AnimatedBlur : null;

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <ReadingSide>
      <View style={{ flex: 1 }} accessibilityViewIsModal>
        {Blur ? <Blur animatedProps={blur} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
        <Animated.View style={[StyleSheet.absoluteFill, fade]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.close')} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.background, Blur ? 0.25 : 0.6) }]} />
        </Animated.View>

        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: anchor.x, top: place.top, width: anchor.width, height: place.height, overflow: place.height < anchor.height ? 'hidden' : 'visible' }, lift]}>
          {children}
        </Animated.View>

        {bar ? <Animated.View style={[{ position: 'absolute', top: place.barTop, height: barHeight, transformOrigin: [from, '100%', 0] }, align === 'right' ? { right: SIDE } : { left: SIDE }, barStyle]}>{bar}</Animated.View> : null}

        {actions.length ? (
          <Animated.View
            accessibilityRole="menu"
            style={[{ position: 'absolute', top: place.menuTop, width: WIDTH, paddingVertical: PAD, borderRadius: 22, backgroundColor: colors.surface, transformOrigin: [from, 0, 0] }, shadow.floating, side, barStyle]}
          >
            {header ? <Text variant="caption" tone="secondary" style={{ height: HEADER, lineHeight: HEADER, paddingHorizontal: 18 }}>{header}</Text> : null}
            {actions.map((a) => (
              <Pressable
                key={a.key}
                accessibilityRole="menuitem"
                accessibilityLabel={a.label}
                onPress={() => {
                  onClose();
                  // The next thing may be a sheet or the keyboard: iOS opens neither while this window is still closing.
                  setTimeout(a.onPress, 80);
                }}
                style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, backgroundColor: pressed ? colors.surfaceSecondary : 'transparent' })}
              >
                {a.icon ? <Icon name={a.icon} size={21} color={a.danger ? colors.danger : colors.text} /> : null}
                <Text variant="body" numberOfLines={1} style={{ flex: 1, color: a.danger ? colors.danger : colors.text }}>{a.label}</Text>
              </Pressable>
            ))}
          </Animated.View>
        ) : null}
      </View>
      </ReadingSide>
    </Modal>
  );
}
