import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { NativeUiBoundary } from '@/core/navigation/NativeUiBoundary';
import { disableNativeUi, useNativeUiActive } from '@/core/navigation/nativeUi';
import { useTheme } from '@/core/theme';

import { GlassSurface } from './GlassSurface';
import { Icon } from './Icon';
import { NativeSheet } from './NativeSheet';
import { Text } from './Text';

/** iOS gives a Modal only portrait by default, which turns a landscape screen (the 3D games) while a sheet is open. */
const SUPPORTED_ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'] as const;

interface SheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
  /** Dim the content behind (default). The 3D room passes false so the world stays visible. */
  dim?: boolean;
  /** On a low landscape screen the content scrolls inside the sheet. Leave it off when the content is itself a list. */
  scroll?: boolean;
}

/**
 * The one bottom sheet. Menus, pickers, confirmations and forms all open in it:
 * radius 28 top, grabber, scrim, close button. Replaces every ad-hoc Modal.
 * With the native iOS look on (Settings), it is a real UIKit form sheet instead (`NativeSheet`); if that fails it falls back to the drawn one.
 * A sheet that must leave the world visible (`dim={false}`, the 3D room) always stays the drawn one.
 */
export function Sheet({ scroll, children, ...rest }: SheetProps) {
  const native = useNativeUiActive();
  const low = useLowScreen();
  const props = {
    ...rest,
    children:
      scroll && low ? (
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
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

function DrawnSheet({ visible, title, onClose, children, dim = true }: SheetProps) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // a landscape screen is low and wide: the sheet uses more of its height and stays a readable column in the middle
  const wide = useLowScreen();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      supportedOrientations={SUPPORTED_ORIENTATIONS}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: dim ? colors.overlay : 'transparent' }}
          onPress={onClose}
          accessibilityLabel={t('common.shared.close')}
        >
          <Pressable onPress={() => undefined} style={wide ? { maxHeight: '94%', width: '100%', maxWidth: 560, alignSelf: 'center' } : { maxHeight: '82%' }}>
            <GlassSurface
              radius={28}
              topOnly
              role="sheet"
              floating
              flatColor={colors.surface}
              style={{ flexShrink: 1 }}
              contentStyle={{ flexShrink: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 14 }}
            >
            <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
            {title ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="heading" style={{ flex: 1 }} accessibilityRole="header">
                  {title}
                </Text>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.shared.close')}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}
                >
                  <Icon name="close" size={22} tone="secondary" />
                </Pressable>
              </View>
            ) : null}
            {children}
            </GlassSurface>
          </Pressable>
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

/** The rows of an action menu (rounded well, hairline dividers, brass check on the selected row). Used by `ActionMenu` and by sheets that add their own content above it. */
export function ActionList({ actions, onClose }: { actions: ReadonlyArray<MenuAction>; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderRadius: 16, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}>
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
            backgroundColor: pressed ? colors.surfaceRaised : 'transparent',
          })}
        >
          {a.icon ? <Icon name={a.icon} size={20} color={a.danger ? colors.danger : colors.textSecondary} /> : null}
          <Text variant="body" style={{ flex: 1, color: a.danger ? colors.danger : colors.text }}>
            {a.label}
          </Text>
          {a.selected ? <Icon name="check" size={20} color={colors.primary} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Action menu (conversation menu, message actions, sort/filter pickers) inside the shared Sheet. */
export function ActionMenu({ visible, title, actions, onClose }: { visible: boolean; title?: string; actions: ReadonlyArray<MenuAction>; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <ActionList actions={actions} onClose={onClose} />
    </Sheet>
  );
}
