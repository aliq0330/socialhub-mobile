import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { Icon } from './Icon';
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
}

/**
 * The one bottom sheet. Menus, pickers, confirmations and forms all open in it:
 * radius 28 top, grabber, scrim, close button. Replaces every ad-hoc Modal.
 */
export function Sheet({ visible, title, onClose, children, dim = true }: SheetProps) {
  const t = useT();
  const { colors, shadow } = useTheme();
  const insets = useSafeAreaInsets();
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
          <Pressable
            onPress={() => undefined}
            style={{
              maxHeight: '82%',
              backgroundColor: colors.surface,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: colors.border,
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 12) + 8,
              gap: 14,
              ...shadow.floating,
            }}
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
