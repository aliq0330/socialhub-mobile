import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { NativeUiBoundary } from '@/core/navigation/NativeUiBoundary';
import { disableNativeUi, useNativeUiActive } from '@/core/navigation/nativeUi';
import { useTheme } from '@/core/theme';

import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { NativeSheet } from './NativeSheet';
import { Text } from './Text';

/** iOS gives a Modal only portrait by default, which turns a landscape screen (the 3D games) while a sheet is open. */
const SUPPORTED_ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'] as const;
/** Over a screen that lies on its side the window has to stay so too: a phone held upright would turn the locked screen under it. */
const SIDEWAYS = ['landscape', 'landscape-left', 'landscape-right'] as const;

interface SheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
  /** Dim the content behind (default). The 3D room passes false so the world stays visible. */
  dim?: boolean;
  /** Content that is higher than the sheet scrolls inside it (a small phone, large text, a phone held sideways). Leave it off when the content brings its own list. */
  scroll?: boolean;
  /** The drawn sheet is at least this high (the fixed sheet heights of the design). */
  minHeight?: number;
}

/**
 * The one bottom sheet. Menus, pickers, confirmations and forms all open in it:
 * radius 32 top, grabber, scrim, round close button. Replaces every ad-hoc Modal.
 * With the native iOS look on (Settings), it is a real UIKit form sheet instead (`NativeSheet`); if that fails it falls back to the drawn one.
 * A sheet that must leave the world visible (`dim={false}`, the 3D room) always stays the drawn one.
 */
export function Sheet({ scroll, children, ...rest }: SheetProps) {
  const native = useNativeUiActive();
  const props = {
    ...rest,
    children:
      scroll ? (
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        children
      ),
  };
  if (!native || props.dim === false) return <DrawnSheet {...props} />;
  return (
    <NativeUiBoundary fallback={<DrawnSheet {...props} />} onError={disableNativeUi}>
      <NativeSheet visible={props.visible} title={props.title} onClose={props.onClose}>
        {props.children}
      </NativeSheet>
    </NativeUiBoundary>
  );
}

/** A phone held sideways: low and wide. */
function useLowScreen(): boolean {
  const { width, height } = useWindowDimensions();
  return width > height && height < 600;
}

function DrawnSheet({ visible, title, onClose, children, dim = true, minHeight }: SheetProps) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // a landscape screen is low and wide: the sheet uses more of its height and stays a readable column in the middle
  const wide = useLowScreen();
  // The window itself never slides: that would drag the scrim up from the bottom with it. The scrim fades where it is and only the sheet moves.
  const reduce = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
  const shown = useSharedValue(0);
  /** How far down "closed" is: the sheet's own height once it is measured. */
  const distance = useSharedValue(windowHeight);
  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, { duration: visible ? 260 : 220, easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic) });
  }, [shown, visible]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: reduce ? 0 : (1 - shown.value) * distance.value }] }));
  return (
    <Modal
      visible={visible}
      transparent
      // Closing: the window fades out at once (what follows a menu choice, such as the photo picker, keeps its timing) while the sheet slides down.
      animationType={visible ? 'none' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
      supportedOrientations={wide ? SIDEWAYS : SUPPORTED_ORIENTATIONS}
    >
      {dim ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, fade]} /> : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel={t('common.shared.close')}>
          <Animated.View
            onLayout={(e) => {
              distance.value = e.nativeEvent.layout.height;
            }}
            style={[wide ? { maxHeight: '94%', width: '100%', maxWidth: 560, alignSelf: 'center' } : { maxHeight: '82%' }, slide]}
          >
            <Pressable onPress={() => undefined} style={{ flexShrink: 1 }}>
              <View
                style={{ flexShrink: 1, minHeight: wide ? undefined : minHeight, backgroundColor: colors.background, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 12 }}
              >
                <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
                {title ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text variant="heading" style={{ flex: 1, fontSize: 20, letterSpacing: -0.8 }} accessibilityRole="header">
                      {title}
                    </Text>
                    <IconButton icon="close" label={t('common.shared.close')} onPress={onClose} />
                  </View>
                ) : null}
                {children}
              </View>
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface MenuAction {
  key: string;
  label: string;
  icon?: Parameters<typeof Icon>[0]['name'];
  onPress: () => void;
  danger?: boolean;
  selected?: boolean;
}

/** The rows of an action menu (a card, hairline dividers, a tick on the selected row). Used by `ActionMenu` and by sheets that add their own content above it. */
export function ActionList({ actions, onClose }: { actions: ReadonlyArray<MenuAction>; onClose: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ borderRadius: radius.xl, backgroundColor: colors.surface, overflow: 'hidden' }}>
      {actions.map((a, i) => (
        <Pressable
          key={a.key}
          accessibilityRole="button"
          accessibilityState={{ selected: !!a.selected }}
          onPress={() => {
            onClose();
            a.onPress();
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            minHeight: 52,
            paddingHorizontal: 16,
            borderTopWidth: i === 0 ? 0 : 1,
            borderTopColor: colors.border,
            backgroundColor: pressed ? colors.surfaceSecondary : 'transparent',
          })}
        >
          {a.icon ? <Icon name={a.icon} size={20} color={a.danger ? colors.danger : colors.text} /> : null}
          <Text variant="bodyStrong" style={{ flex: 1, color: a.danger ? colors.danger : colors.text }}>
            {a.label}
          </Text>
          {a.selected ? <Icon name="check" size={20} color={colors.primaryInk} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Action menu (conversation menu, message actions, sort/filter pickers) inside the shared Sheet. */
export function ActionMenu({ visible, title, actions, onClose }: { visible: boolean; title?: string; actions: ReadonlyArray<MenuAction>; onClose: () => void }) {
  return (
    <Sheet scroll visible={visible} title={title} onClose={onClose}>
      <ActionList actions={actions} onClose={onClose} />
    </Sheet>
  );
}
